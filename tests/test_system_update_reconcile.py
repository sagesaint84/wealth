"""Synthetic offline adoption; no real Docker, IPC or production state."""
from unittest.mock import Mock

import pytest

from app.updater.host import Engine
from app.updater.protocol import UpdateError
from app.updater.reconcile import adopt
from tests.test_system_update_host import FakeDriver, NEW_ID, NEW_SHA, NEW_DIGEST


def fixture(tmp_path):
    driver=FakeDriver(); driver.current=NEW_ID; driver.pin=tmp_path/'pin.yml'
    driver.pin.write_bytes(b'old pin')
    engine=Engine(driver,Mock(),tmp_path,recover=False);engine.save()
    expected={'image_id':NEW_ID,'sha':NEW_SHA,'digest':NEW_DIGEST}
    return engine,driver,expected


def test_adoption_dry_run_preserves_state_and_pin(tmp_path):
    engine,driver,expected=fixture(tmp_path)
    before=engine.path.read_bytes()
    assert not adopt(engine,expected,stopped=lambda:None)['changed']
    assert engine.path.read_bytes()==before and driver.pin.read_bytes()==b'old pin'


def test_adoption_updates_only_pin_and_adoption_record(tmp_path):
    engine,driver,expected=fixture(tmp_path)
    result=adopt(engine,expected,apply=True,stopped=lambda:None)
    assert result['changed'] and engine.state['manual_adoption']['image_id']==NEW_ID
    assert NEW_DIGEST in driver.pin.read_text()
    assert not any(c[0] in {'pull','replace'} for c in driver.calls)
    assert driver.removed==[] and engine.state['jobs']==[]


def test_adoption_rejects_changed_running_image(tmp_path):
    engine,driver,expected=fixture(tmp_path);expected['sha']='e'*40
    with pytest.raises(UpdateError,match='ADOPTION_IMAGE_CHANGED'):
        adopt(engine,expected,apply=True,stopped=lambda:None)
    assert driver.pin.read_bytes()==b'old pin'


def test_adoption_failure_restores_state_and_pin(tmp_path):
    engine,driver,expected=fixture(tmp_path);before=engine.path.read_bytes()
    engine.save=Mock(side_effect=OSError('synthetic save failure'))
    with pytest.raises(OSError):adopt(engine,expected,apply=True,stopped=lambda:None)
    assert engine.path.read_bytes()==before and driver.pin.read_bytes()==b'old pin'
