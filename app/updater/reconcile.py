"""Offline adoption of an operator-installed image. Never replaces containers."""
from __future__ import annotations

import argparse
import copy
import os
import time
from pathlib import Path

from .host import ACTIVE, DockerHost, Engine, atomic, exclusive
from .maintenance import service_stopped
from .protocol import DIGEST, IMAGE, SHA, UpdateError, canonical


def adopt(engine, expected, *, apply=False, stopped=service_stopped):
    if set(expected) != {'image_id', 'digest', 'sha'} or not DIGEST.fullmatch(expected['image_id']) or not DIGEST.fullmatch(expected['digest']) or not SHA.fullmatch(expected['sha']):
        raise UpdateError('ADOPTION_EXPECTATION_INVALID')
    stopped()
    if any(j['stage'] in ACTIVE or j['stage']=='rollback_failed' for j in engine.state['jobs']):
        raise UpdateError('UPDATE_LOCKED')
    before=engine.path.read_bytes()
    if canonical(engine.state)!=canonical(__import__('json').loads(before)):
        raise UpdateError('ADOPTION_STATE_CHANGED')
    current=engine.driver.snapshot()
    if any(current[k]!=v for k,v in expected.items()):
        raise UpdateError('ADOPTION_IMAGE_CHANGED')
    engine.driver.verify(current['image_id'],current)
    rollback=engine.state.get('rollback')
    if rollback and not engine.driver.image_present(rollback['image_id']):
        raise UpdateError('ADOPTION_ROLLBACK_MISSING')
    if not apply:
        return {'changed':False,'current':expected}
    pin=engine.driver.pin
    old_pin=pin.read_bytes() if pin.exists() else None
    backup=engine.directory/('adoption-'+os.urandom(12).hex())
    backup.mkdir(mode=0o700)
    atomic(backup/'state.json',before)
    if old_pin is not None: atomic(backup/'pin.yml',old_pin)
    stopped()
    if engine.path.read_bytes()!=before or engine.driver.snapshot()!=current:
        raise UpdateError('ADOPTION_PREFLIGHT_CHANGED')
    original=copy.deepcopy(engine.state)
    try:
        atomic(pin,('services:\n  dashboard:\n    image: '+IMAGE+'@'+expected['digest']+'\n').encode())
        engine.state['managed']=list(dict.fromkeys([*engine.state['managed'],current['image_id']]))
        engine.state['manual_adoption']={**expected,'verified_at':int(time.time())}
        engine.save()
        stopped()
        if engine.driver.snapshot()!=current:
            raise UpdateError('ADOPTION_POSTFLIGHT_CHANGED')
    except Exception:
        engine.state=original
        atomic(engine.path,before)
        if old_pin is None: pin.unlink(missing_ok=True)
        else: atomic(pin,old_pin)
        raise
    return {'changed':True,'backup':str(backup),'current':expected}


def main():
    parser=argparse.ArgumentParser()
    for name in ('image-id','digest','sha'): parser.add_argument('--expect-'+name,required=True)
    parser.add_argument('--apply',action='store_true')
    args=parser.parse_args()
    if os.name!='posix' or os.geteuid()!=0: raise UpdateError('MAINTENANCE_ROOT_REQUIRED')
    directory=Path('/var/lib/wealth-updater')
    service_stopped()
    with exclusive(directory/'worker.lock'):
        engine=Engine(DockerHost(),None,directory,recover=False)
        print(adopt(engine,{'image_id':args.expect_image_id,'digest':args.expect_digest,'sha':args.expect_sha},apply=args.apply))


if __name__=='__main__': main()
