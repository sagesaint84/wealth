"""Oracle-only executor. Fixed Docker argv, durable jobs, automatic rollback.

The FastAPI app imports protocol only. This module runs as a separately installed
systemd service; Docker access is intentionally restricted to this host boundary.
"""
from __future__ import annotations

import contextlib
import hashlib
import json
import os
import shutil
import socketserver
import subprocess
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

from .protocol import IMAGE, DIGEST, UpdateError, canonical, receive, seal, unseal, validate_request
from .releases import ReleaseVerifier, NoRedirect

ACTIVE = {'queued', 'checking', 'pulling', 'replacing', 'verifying', 'rolling_back', 'cleaning'}


def atomic(path, value):
    """State and pin file are root-owned; fsync before any Docker replacement."""
    path = Path(path)
    tmp = path.with_suffix(path.suffix + '.tmp')
    with open(tmp, 'wb') as stream:
        os.chmod(tmp, 0o600)
        stream.write(value)
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(tmp, path)
    if os.name != 'nt':
        fd = os.open(path.parent, os.O_DIRECTORY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)


@contextlib.contextmanager
def exclusive(path):
    """Cross-process single owner, including recovery after a host restart."""
    with open(path, 'a+b') as stream:
        try:
            if os.name == 'nt':
                import msvcrt
                stream.seek(0); stream.write(b'0'); stream.flush(); stream.seek(0)
                msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            raise UpdateError('WORKER_ALREADY_RUNNING') from None
        try:
            yield
        finally:
            if os.name == 'nt':
                stream.seek(0); msvcrt.locking(stream.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                fcntl.flock(stream, fcntl.LOCK_UN)


class DockerHost:
    """No shell, browser args, arbitrary container names or delete paths."""
    def __init__(self, root=Path('/docker/wealth'), state=Path('/var/lib/wealth-updater'), sleep=time.sleep):
        self.root, self.state, self.sleep = Path(root), Path(state), sleep
        self.files = [self.root / n for n in ('docker-compose.ghcr.yml', 'docker-compose.override.yml', 'docker-compose.updater.yml')]
        self.pin = self.state / 'pin.yml'

    def command(self, args, timeout=30):
        try:
            result = subprocess.run(['/usr/bin/docker', *args], cwd=self.root,
                                    stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                    stderr=subprocess.DEVNULL, timeout=timeout, check=True,
                                    env={'PATH': '/usr/bin:/bin', 'HOME': '/root', 'DOCKER_CONFIG': '/etc/wealth-updater/docker'})
            if len(result.stdout) > 8_000_000:
                raise UpdateError('DOCKER_OUTPUT_LIMIT')
            return result.stdout.decode()
        except (OSError, subprocess.SubprocessError, UnicodeError):
            raise UpdateError('DOCKER_COMMAND_FAILED') from None

    def snapshot(self):
        item = json.loads(self.command(['inspect', 'wealth']))[0]
        config, labels = item['Config'], item['Config'].get('Labels') or {}
        files = labels.get('com.docker.compose.project.config_files', '').split(',')
        expected = [str(p) for p in self.files]
        if files not in (expected, expected + [str(self.pin)]) or labels.get('com.docker.compose.service') != 'dashboard' or labels.get('com.docker.compose.project.working_dir') != str(self.root):
            raise UpdateError('COMPOSE_MISMATCH')
        project = labels.get('com.docker.compose.project', '')
        import re
        if not re.fullmatch(r'[a-z0-9][a-z0-9_-]{0,62}', project):
            raise UpdateError('COMPOSE_MISMATCH')
        mounts = sorted([{k: m[k] for k in ('Type', 'Source', 'Destination', 'RW')} for m in item['Mounts']], key=lambda m: m['Destination'])
        required = [('/app/data', self.root / 'data', True),
                    ('/opt/toss-wts/tossctl', self.root / 'toss-wts/bin/tossctl', False),
                    ('/opt/toss-wts/config', self.root / 'toss-wts/config', True),
                    ('/run/wealth-updater', Path('/run/wealth-updater'), False)]
        by_destination = {m['Destination']: m for m in mounts}
        for destination, source, rw in required:
            m = by_destination.get(destination)
            if not m or (m['Source'], m['RW'], m['Type']) != (str(source), rw, 'bind'):
                raise UpdateError('MOUNT_MISMATCH')
        if any(m['Destination'].endswith('docker.sock') for m in mounts):
            raise UpdateError('DOCKER_SOCKET_FORBIDDEN')
        image = self.inspect_image(item['Image'])
        refs = [r for r in image.get('RepoDigests', []) if r.startswith(IMAGE + '@')]
        revision = (image.get('Config', {}).get('Labels') or {}).get('org.opencontainers.image.revision')
        from .protocol import SHA
        if len(refs) != 1 or not DIGEST.fullmatch(refs[0].split('@')[1]) or not isinstance(revision, str) or not SHA.fullmatch(revision):
            raise UpdateError('CURRENT_IMAGE_UNCONFIRMED')
        if not item['State']['Running']:
            raise UpdateError('CURRENT_NOT_RUNNING')
        return {'image_id': item['Image'], 'digest': refs[0].split('@')[1], 'sha': revision,
                'project': project, 'mounts': mounts, 'restarts': item['RestartCount'],
                'files': {str(p): hashlib.sha256(p.read_bytes()).hexdigest() for p in self.files},
                'others': self.containers(exclude_wealth=True)}

    def inspect_image(self, ref):
        if not (DIGEST.fullmatch(ref) or ref.startswith(IMAGE + '@') and DIGEST.fullmatch(ref[len(IMAGE)+1:])):
            raise UpdateError('IMAGE_INVALID')
        return json.loads(self.command(['image', 'inspect', ref]))[0]

    def image_present(self, image_id):
        if not isinstance(image_id, str) or not DIGEST.fullmatch(image_id):
            raise UpdateError('IMAGE_INVALID')
        # Include untagged images. A Docker error must not be treated as absence.
        ids = self.command(['image', 'ls', '--all', '--no-trunc', '--quiet']).split()
        return image_id in ids

    def containers(self, exclude_wealth=False):
        rows = self.command(['ps', '-aq']).split()
        if not rows:
            return []
        items = json.loads(self.command(['inspect', *rows]))
        return sorted([{'id': c['Id'], 'image': c['Image']} for c in items if not exclude_wealth or c['Name'] != '/wealth'], key=lambda c: c['id'])

    def free_bytes(self):
        root = self.command(['info', '--format', '{{.DockerRootDir}}']).strip()
        return shutil.disk_usage(root).free

    def healthy(self):
        """Check app routing and each static asset according to actual gzip policy."""
        self.last_health_diagnostic = {'path': '/', 'reason': 'ROOT_RESPONSE_INVALID'}
        opener = urllib.request.build_opener(NoRedirect())
        try:
            opener.open('http://127.0.0.1:4829/', timeout=3).close()
            return False
        except urllib.error.HTTPError as exc:
            self.last_health_diagnostic['status'] = exc.code
            if exc.code != 307:
                return False
        except OSError:
            self.last_health_diagnostic['reason'] = 'ROOT_CONNECTION_ERROR'
            return False

        try:
            import re
            from urllib.parse import urljoin, urlsplit
            assets, seen = ['wealth.js', 'wealth-layout.css'], set()
            for asset in assets:
                if asset in seen:
                    continue
                seen.add(asset)
                if len(seen) > 128:
                    self.last_health_diagnostic = {'reason': 'CSS_IMPORT_LIMIT'}
                    return False
                self.last_health_diagnostic = {'path': '/static/' + asset, 'reason': 'ASSET_RESPONSE_INVALID'}
                request = urllib.request.Request(
                    'http://127.0.0.1:4829/static/' + asset,
                    headers={'Accept-Encoding': 'gzip'},
                )
                with opener.open(request, timeout=3) as response:
                    self.last_health_diagnostic.update(status=response.status,
                        encoding=response.headers.get('Content-Encoding', '')[:40])
                    if response.status != 200:
                        self.last_health_diagnostic['reason'] = 'ASSET_HTTP_ERROR'
                        return False
                    body = response.read(8_000_001)
                    self.last_health_diagnostic['wire_bytes'] = len(body)
                    if len(body) > 8_000_000:
                        self.last_health_diagnostic['reason'] = 'INVALID_TRANSFER_SIZE'
                        return False
                    encoding = response.headers.get('Content-Encoding', '').lower()
                    if encoding == 'gzip':
                        import gzip
                        try:
                            import io
                            with gzip.GzipFile(fileobj=io.BytesIO(body)) as stream:
                                body = stream.read(8_000_001)
                        except (OSError, EOFError):
                            self.last_health_diagnostic['reason'] = 'INVALID_GZIP'
                            return False
                    elif encoding not in ('', 'identity'):
                        self.last_health_diagnostic['reason'] = 'UNSUPPORTED_ENCODING'
                        return False
                    # Starlette GZipMiddleware only compresses responses at or
                    # above minimum_size. Validate decompressed bytes, not the
                    # transfer size, and allow a correctly uncompressed small file.
                    if len(body) == 0 or len(body) > 8_000_000:
                        self.last_health_diagnostic['reason'] = 'INVALID_DECODED_SIZE'
                        return False
                    self.last_health_diagnostic['decoded_bytes'] = len(body)
                    content_type = response.headers.get('Content-Type', '').split(';')[0].lower()
                    allowed_types = ('text/css',) if asset.split('?')[0].endswith('.css') else ('text/javascript', 'application/javascript')
                    if content_type and content_type not in allowed_types:
                        self.last_health_diagnostic['reason'] = 'ASSET_CONTENT_TYPE_INVALID'
                        return False
                    if body.lstrip().lower().startswith((b'<!doctype html', b'<html')):
                        self.last_health_diagnostic['reason'] = 'ASSET_HTML_RESPONSE'
                        return False
                    if len(body) >= 1024 and encoding != 'gzip':
                        self.last_health_diagnostic['reason'] = 'GZIP_REQUIRED'
                        return False
                    if asset.split('?')[0].endswith('.css'):
                        css = re.sub(r'/\*.*?\*/', '', body.decode('utf-8', errors='replace'), flags=re.S)
                        for match in re.finditer(r'@import\s+(?:url\(\s*(?:[\"\x27]([^\"\x27]+)[\"\x27]|([^\s)]+))\s*\)|[\"\x27]([^\"\x27]+)[\"\x27])', css, re.I):
                            reference = next(value for value in match.groups() if value is not None)
                            target = urlsplit(urljoin('http://127.0.0.1:4829/static/' + asset, reference))
                            if target.scheme != 'http' or target.netloc != '127.0.0.1:4829' or not target.path.startswith('/static/') or not target.path.endswith('.css'):
                                self.last_health_diagnostic['reason'] = 'CSS_IMPORT_PATH_INVALID'
                                return False
                            dependency = target.path[len('/static/'):] + ('?' + target.query if target.query else '')
                            if dependency not in assets:
                                assets.append(dependency)
            self.last_health_diagnostic = None
            return True
        except urllib.error.HTTPError as exc:
            self.last_health_diagnostic.update(status=exc.code, reason='ASSET_HTTP_ERROR')
            return False
        except (OSError, urllib.error.URLError):
            self.last_health_diagnostic['reason'] = 'ASSET_CONNECTION_ERROR'
            return False

    def pull(self, digest):
        if not DIGEST.fullmatch(digest):
            raise UpdateError('TARGET_INVALID')
        self.command(['pull', IMAGE + '@' + digest], timeout=600)
        image = self.inspect_image(IMAGE + '@' + digest)
        if IMAGE + '@' + digest not in image.get('RepoDigests', []):
            raise UpdateError('PULLED_DIGEST_MISMATCH')
        return image['Id']

    def replace(self, reference, baseline):
        if not (DIGEST.fullmatch(reference) or reference.startswith(IMAGE + '@') and DIGEST.fullmatch(reference[len(IMAGE)+1:])):
            raise UpdateError('TARGET_INVALID')
        atomic(self.pin, f'services:\n  dashboard:\n    image: {reference}\n'.encode())
        args = ['compose', '-p', baseline['project']]
        for p in [*self.files, self.pin]:
            args.extend(['-f', str(p)])
        self.command(args + ['up', '-d', '--no-deps', '--no-build', '--pull', 'never', '--force-recreate', 'dashboard'], timeout=120)

    @staticmethod
    def preserves_existing_containers(current, baseline):
        # Other workloads may start independently during an update. Every
        # previously observed container must still exist with the same image.
        observed = {item['id']: item['image'] for item in current}
        return all(observed.get(item['id']) == item['image'] for item in baseline)

    def verify(self, image_id, baseline):
        # Three consecutive checks ensure a restart loop is not accepted.
        self.last_verify_diagnostic = None
        stable = 0
        for attempt in range(30):
            try:
                current = self.snapshot()
                if (current['project'] != baseline['project'] or current['mounts'] != baseline['mounts'] or current['files'] != baseline['files']
                        or not self.preserves_existing_containers(current['others'], baseline['others'])):
                    raise UpdateError('PRESERVATION_FAILED')
                self.last_health_diagnostic = None
                okay = current['image_id'] == image_id and current['restarts'] == 0 and self.healthy()
                if not okay:
                    self.last_verify_diagnostic = {'attempt': attempt + 1,
                        'image_matches': current['image_id'] == image_id,
                        'restarts': current['restarts'],
                        'health': getattr(self, 'last_health_diagnostic', None)}
                stable = stable + 1 if okay else 0
                if stable >= 3:
                    return current
            except UpdateError as exc:
                self.last_verify_diagnostic = {'attempt': attempt + 1, 'reason': exc.code}
                if exc.code in {'PRESERVATION_FAILED', 'MOUNT_MISMATCH', 'COMPOSE_MISMATCH'}:
                    raise
                stable = 0
            self.sleep(2)
        raise UpdateError('HEALTH_CHECK_FAILED')

    def removable(self, image_id, protected):
        if image_id in protected or any(c['image'] == image_id for c in self.containers()):
            return False
        image = self.inspect_image(image_id)
        tags, refs = image.get('RepoTags') or [], image.get('RepoDigests') or []
        import re
        return bool(refs) and all(r.startswith(IMAGE + '@sha256:') for r in refs) and all(re.fullmatch(re.escape(IMAGE) + r':(?:[a-f0-9]{7,40}|latest)', t) for t in tags)

    def wealth_images(self):
        # Digest-pinned pulls may have no tag. Discover IDs without a tag filter;
        # ownership and container-reference guards still apply before deletion.
        rows = self.command(['image', 'ls', '--all', '--no-trunc', '--quiet']).split()
        owned = []
        for image_id in dict.fromkeys(i for i in rows if DIGEST.fullmatch(i)):
            try:
                refs = self.inspect_image(image_id).get('RepoDigests') or []
                if refs and all(ref.startswith(IMAGE + '@sha256:') for ref in refs):
                    owned.append(image_id)
            except UpdateError:
                continue
        return owned

    def remove(self, image_id, protected):
        if not self.removable(image_id, protected):
            raise UpdateError('IMAGE_PROTECTED')
        self.command(['image', 'rm', image_id])  # no force, prune or volume command


class Engine:
    def __init__(self, driver, verifier, directory, spawn=None, *, recover=True):
        self.driver, self.verifier = driver, verifier
        self.directory = Path(directory)
        self.directory.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.path = self.directory / 'state.json'
        self.mutex = threading.RLock()
        self.spawn = spawn or (lambda fn: threading.Thread(target=fn, daemon=False).start())
        try:
            self.state = json.loads(self.path.read_text()) if self.path.exists() else {'version': 1, 'jobs': [], 'managed': [], 'rollback': None, 'nonces': {}}
            if self.state['version'] != 1:
                raise ValueError()
        except (ValueError, KeyError, OSError):
            raise UpdateError('STATE_CORRUPT') from None
        if recover:
            self.recover()

    def save(self):
        atomic(self.path, canonical(self.state))

    def stage(self, job, name, **extra):
        with self.mutex:
            job.update(stage=name, updated_at=int(time.time()), **extra)
            self.save()

    def recover(self):
        self.recovering = True
        for job in self.state['jobs']:
            if job['stage'] in ACTIVE:
                if job['kind'] == 'auto_cleanup':
                    # Replay only deletion work, never the successful install.
                    # run() revalidates the current image and protection guards.
                    self.run(job)
                elif job.get('may_have_replaced'):
                    self.rollback(job)
                else:
                    self.stage(job, 'interrupted', error='WORKER_RESTARTED_BEFORE_REPLACEMENT')
        self.recovering = False

    def rollback(self, job):
        self.stage(job, 'rolling_back')
        try:
            baseline = job['baseline']
            self.driver.inspect_image(baseline['image_id'])
            self.driver.replace(baseline['image_id'], baseline)
            restored = self.driver.verify(baseline['image_id'], baseline)
            if restored['digest'] != baseline['digest']:
                raise UpdateError('ROLLBACK_DIGEST_MISMATCH')
            self.stage(job, 'rolled_back', rollback_result='verified')
        except Exception:
            self.stage(job, 'rollback_failed', rollback_result='operator_required')
            return
        # Cleanup is a separate durable job. Its failure must never downgrade a
        # verified rollback, and no cleanup is queued after rollback failure.
        cleanup = {'id': os.urandom(16).hex(), 'kind': 'auto_cleanup', 'stage': 'queued',
                   'actor': job['actor'], 'created_at': int(time.time()),
                   'updated_at': int(time.time()), 'current_image_id': restored['image_id'],
                   'images': [job['image_id']] if job.get('image_id') else []}
        try:
            with self.mutex:
                self.state['jobs'].append(cleanup)
                self.save()
            if not getattr(self, 'recovering', False):
                self.spawn(lambda: self.run(cleanup))
        except Exception:
            self.stage(cleanup, 'failed', error='IMAGE_CLEANUP_PARTIAL')

    @staticmethod
    def public_job(job):
        # Never expose filesystem baseline, credentials, Docker env or log text.
        return {k: job[k] for k in ('id', 'kind', 'stage', 'created_at', 'updated_at', 'error', 'sha', 'digest', 'confirmed', 'rollback_result', 'removed', 'skipped') if k in job}

    def status(self):
        with self.mutex:
            current = self.driver.snapshot()
            rollback = self.state['rollback']
            if rollback and not self.driver.image_present(rollback['image_id']):
                rollback = None  # A historical reference is not an available image.
            return {'current': {k: current[k] for k in ('sha', 'digest', 'image_id', 'restarts')},
                    'rollback': rollback, 'rollback_available': bool(rollback),
                    'jobs': [self.public_job(j) for j in self.state['jobs'][-20:]],
                    'busy': any(j['stage'] in ACTIVE for j in self.state['jobs'])}

    def protected(self):
        current = self.driver.snapshot()['image_id']
        rollback = (self.state['rollback'] or {}).get('image_id')
        return {current, rollback}

    def preview(self):
        installs = [j for j in self.state['jobs'] if j['kind'] == 'install' and j['stage'] == 'succeeded']
        if not installs or not installs[-1].get('confirmed'):
            raise UpdateError('USER_CONFIRMATION_REQUIRED')
        protected = self.protected()
        images = []
        candidates = list(dict.fromkeys([*self.state['managed'], *self.driver.wealth_images()]))
        for image_id in candidates:
            try:
                if image_id not in protected and self.driver.removable(image_id, protected):
                    images.append(image_id)
            except UpdateError:
                continue
        return {'images': images, 'preserved': sorted(i for i in protected if i)}

    def dispatch(self, request):
        validate_request(request)
        method, args = request['method'], request['args']
        with self.mutex:
            nonce = request['nonce']
            if nonce in self.state['nonces']:
                raise UpdateError('IPC_REPLAY')
            now = int(time.time())
            self.state['nonces'] = {n: t for n, t in self.state['nonces'].items() if now - t <= 120}
            self.state['nonces'][nonce] = now
            self.save()
            if method == 'status':
                return self.status()
            if method == 'check':
                current = self.driver.snapshot()
                release = self.verifier.latest(current['sha'])
                return {**release, 'available': (release['sha'], release['digest']) != (current['sha'], current['digest']),
                        'free_bytes': self.driver.free_bytes(), 'required_bytes': max(2_147_483_648, release['compressed_bytes'] * 3 + 524_288_000)}
            if any(j['stage'] in ACTIVE or j['stage'] == 'rollback_failed' for j in self.state['jobs']):
                raise UpdateError('UPDATE_LOCKED')
            if method == 'confirm':
                job = next((j for j in self.state['jobs'] if j['id'] == args['job_id'] and j['kind'] == 'install'), None)
                if not job or job['stage'] != 'succeeded' or self.driver.snapshot()['digest'] != job['digest']:
                    raise UpdateError('JOB_NOT_CURRENT_SUCCESS')
                self.driver.verify(job['image_id'], job['baseline'])
                self.stage(job, 'succeeded', confirmed=True)
                return self.public_job(job)
            if method == 'cleanup_preview':
                return self.preview()
            if method == 'cleanup' and sorted(args['images']) != sorted(self.preview()['images']):
                raise UpdateError('CLEANUP_PLAN_CHANGED')
            job = {'id': nonce, 'kind': method, 'stage': 'queued', 'actor': request['actor'],
                   'created_at': now, 'updated_at': now, 'confirmed': False, **args}
            self.state['jobs'].append(job)
            self.save()
            self.spawn(lambda: self.run(job))
            return self.public_job(job)

    def run(self, job):
        try:
            if job['kind'] == 'auto_cleanup':
                if any(j['stage']=='rollback_failed' for j in self.state['jobs']):
                    raise UpdateError('UPDATE_LOCKED')
                self.stage(job, 'cleaning')
                removed, skipped = list(job.get('removed', [])), []
                skip_reasons = {}
                current = self.driver.snapshot()['image_id']
                if current != job['current_image_id']:
                    raise UpdateError('CLEANUP_PLAN_CHANGED')
                images = list(dict.fromkeys([*job['images'], *self.driver.wealth_images()]))
                for image_id in (i for i in images if i != current):
                    try:
                        current = self.driver.snapshot()['image_id']
                        if current != job['current_image_id']:
                            raise UpdateError('CLEANUP_PLAN_CHANGED')
                        # Auto cleanup is queued only after successful server
                        # verification or verified rollback. Retain the running
                        # image; DockerHost additionally protects all references.
                        protected = {current}
                        if image_id in protected:
                            continue
                        if image_id in removed or not self.driver.image_present(image_id):
                            with self.mutex:
                                self.state['managed'] = [i for i in self.state['managed'] if i != image_id]
                                if (self.state.get('rollback') or {}).get('image_id') == image_id:
                                    self.state['rollback'] = None
                            continue
                        self.driver.remove(image_id, protected)
                        removed.append(image_id)
                        with self.mutex:
                            self.state['managed'] = [i for i in self.state['managed'] if i != image_id]
                            if (self.state.get('rollback') or {}).get('image_id') == image_id:
                                self.state['rollback'] = None
                    except UpdateError as exc:
                        skipped.append(image_id)
                        skip_reasons[image_id] = exc.code
                    self.stage(job, 'cleaning', removed=removed, skipped=skipped, skip_reasons=skip_reasons)
                self.stage(job, 'failed' if skipped else 'succeeded',
                           **({'error': 'IMAGE_CLEANUP_PARTIAL'} if skipped else {}))
                return
            if job['kind'] == 'cleanup':
                self.stage(job, 'cleaning')
                removed, skipped = [], []
                for image_id in job['images']:
                    try:
                        self.driver.remove(image_id, self.protected())
                        removed.append(image_id)
                    except UpdateError:
                        skipped.append(image_id)
                    self.stage(job, 'cleaning', removed=removed, skipped=skipped)
                self.stage(job, 'failed' if skipped else 'succeeded', **({'error': 'IMAGE_CLEANUP_PARTIAL'} if skipped else {}))
                return
            self.stage(job, 'checking')
            baseline = self.driver.snapshot()
            if not self.driver.healthy():
                raise UpdateError('CURRENT_HEALTH_FAILED')
            release = self.verifier.latest(baseline['sha'])
            if (release['sha'], release['digest']) != (job['sha'], job['digest']):
                raise UpdateError('RELEASE_CHANGED_RECHECK')
            if (baseline['sha'], baseline['digest']) == (job['sha'], job['digest']):
                raise UpdateError('ALREADY_CURRENT')
            required = max(2_147_483_648, release['compressed_bytes'] * 3 + 524_288_000)
            if self.driver.free_bytes() < required:
                raise UpdateError('INSUFFICIENT_SPACE')
            self.driver.inspect_image(baseline['image_id'])
            self.stage(job, 'pulling', baseline=baseline)
            image_id = self.driver.pull(job['digest'])
            image = self.driver.inspect_image(image_id)
            if (image.get('Config', {}).get('Labels') or {}).get('org.opencontainers.image.revision') != job['sha']:
                raise UpdateError('PULLED_REVISION_MISMATCH')
            # Ensure the operating configuration did not change while pulling.
            if self.driver.snapshot() != baseline:
                raise UpdateError('PREFLIGHT_CHANGED')
            self.stage(job, 'replacing', image_id=image_id, may_have_replaced=True)
            self.driver.replace(IMAGE + '@' + job['digest'], baseline)
            self.stage(job, 'verifying')
            current = self.driver.verify(image_id, baseline)
            if current['digest'] != job['digest'] or current['sha'] != job['sha']:
                raise UpdateError('RUNNING_IMAGE_MISMATCH')
            with self.mutex:
                self.state['rollback'] = {k: baseline[k] for k in ('sha', 'digest', 'image_id')}
                self.state['managed'] = list(dict.fromkeys([*self.state['managed'], baseline['image_id'], image_id]))
                # Persist the verified install and cleanup job together. Rollback
                # remains available throughout replacement and health checks.
                now = int(time.time())
                cleanup = {'id': os.urandom(16).hex(), 'kind': 'auto_cleanup', 'stage': 'queued',
                           'actor': job['actor'], 'created_at': now, 'updated_at': now,
                           'confirmed': False, 'current_image_id': image_id,
                           'images': [i for i in self.state['managed'] if i != image_id]}
                job.update(stage='succeeded', updated_at=now)
                self.state['jobs'].append(cleanup)
                self.save()
            if cleanup:
                try:
                    self.spawn(lambda: self.run(cleanup))
                except Exception:
                    self.stage(cleanup, 'failed', error='IMAGE_CLEANUP_PARTIAL')
        except Exception as exc:
            self.stage(job, job['stage'], error=exc.code if isinstance(exc, UpdateError) else 'UPDATE_INTERNAL_ERROR',
                       diagnostic=getattr(self.driver, 'last_verify_diagnostic', None)
                       or getattr(self.driver, 'last_health_diagnostic', None))
            if job.get('may_have_replaced'):
                self.rollback(job)
            else:
                self.stage(job, 'failed')


def make_server(engine, runtime, key):
    class Handler(socketserver.BaseRequestHandler):
        def handle(self):
            self.request.settimeout(55)
            nonce = None
            try:
                payload = validate_request(unseal(receive(self.request), key))
                nonce = payload['nonce']
                result = engine.dispatch(payload)
                reply = {'ok': True, 'result': result, 'nonce': nonce}
            except Exception as exc:
                reply = {'ok': False, 'error': exc.code if isinstance(exc, UpdateError) else 'WORKER_ERROR', 'nonce': nonce}
            self.request.sendall(canonical(seal(reply, key)) + b'\n')
    class Server(socketserver.ThreadingUnixStreamServer):
        daemon_threads = True
        request_queue_size = 8
        slots = threading.BoundedSemaphore(8)

        def process_request(self, request, client_address):
            if not self.slots.acquire(blocking=False):
                self.shutdown_request(request)
                return
            try:
                super().process_request(request, client_address)
            except Exception:
                self.slots.release()
                raise

        def process_request_thread(self, request, client_address):
            try:
                super().process_request_thread(request, client_address)
            finally:
                self.slots.release()
    path = Path(runtime) / 'worker.sock'
    if path.exists():
        if not path.is_socket():
            raise UpdateError('SOCKET_PATH_UNSAFE')
        path.unlink()
    server = Server(str(path), Handler)
    path.chmod(0o600)
    return server


def main():
    import argparse
    parser = argparse.ArgumentParser(description='Fixed-scope Wealth host worker')
    parser.add_argument('--recover-failed', action='store_true', help='operator only: retry recorded rollback while service is stopped')
    options = parser.parse_args()
    # Production paths cannot be selected by app/API input.
    directory = Path('/var/lib/wealth-updater')
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    with exclusive(directory / 'worker.lock'):
        key = Path('/etc/wealth-updater/client.key').read_bytes()
        if len(key) != 32:
            raise UpdateError('IPC_KEY_INVALID')
        runtime = Path('/run/wealth-updater')
        runtime.mkdir(mode=0o700, parents=True, exist_ok=True)
        atomic(runtime / 'client.key', key)
        token_path = Path('/etc/wealth-updater/github.token')
        token = token_path.read_text().strip() if token_path.exists() else ''
        engine = Engine(DockerHost(), ReleaseVerifier(token), directory)
        if options.recover_failed:
            for job in engine.state['jobs']:
                if job['stage'] == 'rollback_failed':
                    engine.rollback(job)
            if any(j['stage'] == 'rollback_failed' for j in engine.state['jobs']):
                raise UpdateError('ROLLBACK_OPERATOR_REQUIRED')
            print('RECOVERY_VERIFIED')
            return
        with make_server(engine, runtime, key) as server:
            server.serve_forever()


if __name__ == '__main__':
    main()
