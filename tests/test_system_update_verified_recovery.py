"""Synthetic preservation and offline recovery tests. No Docker calls."""
import copy
import json
from unittest.mock import Mock

import pytest

from app.updater.host import DockerHost, Engine, atomic
from app.updater.protocol import UpdateError
from app.updater.recover_verified import recover_verified
from tests.test_system_update_host import OLD_ID, OLD_DIGEST, OLD_SHA


@pytest.fixture
def recovery(tmp_path):
    baseline = {'project': 'wealth', 'image_id': OLD_ID, 'digest': OLD_DIGEST, 'sha': OLD_SHA,
                'mounts': ['data'], 'files': {'compose': 'hash'},
                'others': [{'id': 'original', 'image': 'original-image'}], 'restarts': 0}
    current = copy.deepcopy(baseline)
    current['others'].append({'id': 'new', 'image': 'new-image'})
    driver = DockerHost(sleep=lambda _: None)
    driver.snapshot = Mock(return_value=current)
    driver.healthy = Mock(return_value=True)
    driver.replace = Mock(side_effect=AssertionError('No replacement'))
    driver.remove = Mock(side_effect=AssertionError('No deletion'))
    state = {'version': 1, 'jobs': [{'id': '1'*32, 'kind': 'install', 'stage': 'rollback_failed',
                                     'baseline': baseline, 'error': 'PRESERVATION_FAILED'}],
             'managed': [OLD_ID], 'rollback': None, 'nonces': {}}
    atomic(tmp_path / 'state.json', json.dumps(state).encode())
    engine = Engine(driver, None, tmp_path, recover=False)
    expected = {'image_id': OLD_ID, 'digest': OLD_DIGEST, 'sha': OLD_SHA}
    return engine, driver, current, baseline, expected


def test_added_container_allowed_but_existing_containers_protected(recovery):
    _, driver, current, baseline, _ = recovery
    assert driver.verify(OLD_ID, baseline)['image_id'] == OLD_ID
    current['others'][0]['image'] = 'changed'
    with pytest.raises(UpdateError, match='PRESERVATION_FAILED'):
        driver.verify(OLD_ID, baseline)
    current['others'] = []
    with pytest.raises(UpdateError, match='PRESERVATION_FAILED'):
        driver.verify(OLD_ID, baseline)


def test_verified_recovery_dry_run_then_apply(recovery):
    engine, driver, _, _, expected = recovery
    raw = engine.path.read_bytes()
    assert recover_verified(engine, '1'*32, expected, stopped=lambda: None)['changed'] is False
    assert engine.path.read_bytes() == raw
    result = recover_verified(engine, '1'*32, expected, apply=True, stopped=lambda: None)
    assert result['changed'] is True
    assert __import__('pathlib').Path(result['backup']).read_bytes() == raw
    assert engine.state['jobs'][0]['stage'] == 'rolled_back'
    assert engine.state['jobs'][0]['rollback_result'] == 'verified'
    driver.replace.assert_not_called()
    driver.remove.assert_not_called()


@pytest.mark.parametrize('change', ['image_id', 'mounts', 'files', 'others', 'health', 'project'])
def test_recovery_rejects_unverified_state(recovery, change):
    engine, driver, current, _, expected = recovery
    raw = engine.path.read_bytes()
    if change == 'health':
        driver.healthy.return_value = False
        with pytest.raises(UpdateError):
            # Avoid the normal retry delay while exercising the failure path.
            recover_verified(engine, '1'*32, expected, apply=True, stopped=lambda: None)
    else:
        current[change] = [] if change in ('mounts', 'others') else 'changed'
        with pytest.raises(UpdateError):
            recover_verified(engine, '1'*32, expected, apply=True, stopped=lambda: None)
    assert engine.path.read_bytes() == raw
