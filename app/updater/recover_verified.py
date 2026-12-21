"""Offline acknowledgement of an already restored, verified Wealth image.

Never replaces containers or deletes images. Run only with the service stopped.
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import time
import uuid
from pathlib import Path

from .host import ACTIVE, DockerHost, Engine, atomic, exclusive
from .maintenance import service_stopped
from .protocol import DIGEST, SHA, UpdateError


def recover_verified(engine, job_id, expected, *, apply=False, stopped=service_stopped):
    if (not isinstance(job_id, str) or len(job_id) != 32
            or any(c not in '0123456789abcdef' for c in job_id)
            or set(expected) != {'image_id', 'digest', 'sha'}
            or not DIGEST.fullmatch(expected['image_id'])
            or not DIGEST.fullmatch(expected['digest']) or not SHA.fullmatch(expected['sha'])):
        raise UpdateError('RECOVERY_EXPECTATION_INVALID')
    with engine.mutex:
        stopped()
        raw = engine.path.read_bytes()
        if json.loads(raw) != engine.state:
            raise UpdateError('RECOVERY_STATE_CHANGED')
        jobs = engine.state['jobs']
        matches = [j for j in jobs if j.get('id') == job_id]
        if (len(matches) != 1 or matches[0].get('kind') != 'install'
                or matches[0].get('stage') != 'rollback_failed'
                or any(j.get('stage') in ACTIVE or (j.get('stage') == 'rollback_failed' and j is not matches[0])
                       for j in jobs)):
            raise UpdateError('RECOVERY_JOB_UNCONFIRMED')
        job = matches[0]
        baseline = job.get('baseline')
        if not isinstance(baseline, dict) or any(baseline.get(k) != v for k, v in expected.items()):
            raise UpdateError('RECOVERY_BASELINE_MISMATCH')
        current = engine.driver.snapshot()
        if any(current.get(k) != v for k, v in expected.items()):
            raise UpdateError('RECOVERY_IMAGE_MISMATCH')
        if current.get('project') != baseline.get('project'):
            raise UpdateError('COMPOSE_MISMATCH')
        engine.driver.verify(expected['image_id'], baseline)
        stopped()
        if engine.path.read_bytes() != raw or engine.driver.snapshot() != current:
            raise UpdateError('RECOVERY_PREFLIGHT_CHANGED')
        if not apply:
            return {'action': 'dry-run', 'verified': True, 'changed': False}
        backup = engine.directory / ('verified-recovery-' + uuid.uuid4().hex + '.json')
        atomic(backup, raw)
        if backup.read_bytes() != raw:
            raise UpdateError('RECOVERY_BACKUP_FAILED')
        original = copy.deepcopy(engine.state)
        try:
            stopped()
            if engine.path.read_bytes() != raw or engine.driver.snapshot() != current:
                raise UpdateError('RECOVERY_PREFLIGHT_CHANGED')
            job.update(stage='rolled_back', rollback_result='verified', updated_at=int(time.time()))
            engine.save()
            stopped()
            if engine.driver.snapshot() != current:
                raise UpdateError('RECOVERY_POSTFLIGHT_CHANGED')
        except Exception:
            engine.state = original
            atomic(engine.path, raw)
            raise
        return {'action': 'verified', 'changed': True, 'backup': str(backup)}


def main():
    parser = argparse.ArgumentParser()
    for name in ('job-id', 'image-id', 'digest', 'sha'):
        parser.add_argument('--expect-' + name, required=True)
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    if os.name != 'posix' or os.geteuid() != 0:
        raise UpdateError('RECOVERY_ROOT_REQUIRED')
    directory = Path('/var/lib/wealth-updater')
    service_stopped()
    with exclusive(directory / 'worker.lock'):
        engine = Engine(DockerHost(), None, directory, recover=False)
        print(recover_verified(engine, args.expect_job_id, {
            'image_id': args.expect_image_id, 'digest': args.expect_digest, 'sha': args.expect_sha,
        }, apply=args.apply))


if __name__ == '__main__':
    main()
