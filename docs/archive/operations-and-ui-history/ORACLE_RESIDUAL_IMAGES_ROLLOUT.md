# 과거 기록 보존

작성 당시의 기록이며 현재 실행 지침은 [운영 문서](../../OPERATIONS.md)를 따른다.

# Digest-only 이미지 정리 수정 적용

PR #486 병합 작업 실행: `567dc978065d3ff57034323860d45cc8db3e3d72`.
PR #484 병합 작업 실행: `385e35a4b04965f3ebe6ba28fffa0bf77b675239`.
사용자가 병합·빌드 결과를 확인한다. 두 브랜치는 main 포함을 확인한 뒤 로컬·원격에서 정리했다. 화면 worktree는 detached로 보존했다. 과거 화면 전체 실패의 미검증 기록은 해결 완료로 바꾸지 않는다.

Oracle SSH에서 한 단계씩 실행한다. 이 절차는 앱 이미지를 교체하지 않고 Host updater만 갱신한다.

```bash
git clone --no-checkout https://github.com/sagesaint84/wealth.git /tmp/wealth-updater-567dc97
git -C /tmp/wealth-updater-567dc97 checkout --detach 567dc978065d3ff57034323860d45cc8db3e3d72
cd /tmp/wealth-updater-567dc97
bash -n ops/wealth-updater/upgrade-host.sh
sudo bash ops/wealth-updater/upgrade-host.sh
sudo cat /opt/wealth-updater/REVISION
sudo systemctl is-active wealth-updater
```

기존 폴더가 있으면 덮어쓰지 말고 커밋을 확인한다. 갱신 스크립트가 출력하는 백업 경로를 보관한다. 오류가 있으면 정리를 진행하지 않는다.

다음 정상 앱 업데이트 시 자동 정리에 `--all` 탐색이 적용된다. 앱 교체 없이 즉시 기존 정리 로직을 실행하려면 다음 명령을 사용한다. worker 중지, 독점 잠금, 전체 작업 상태, 현재 이미지 Health Check를 확인한 뒤 durable auto_cleanup 작업을 기록하고 실행한다. 현재/롤백/컨테이너 참조/다른 저장소 보호는 기존 Engine과 DockerHost가 적용한다.

```bash
sudo systemctl stop wealth-updater
cd /opt/wealth-updater
sudo python3 - <<'PY'
import os, time
from pathlib import Path
from app.updater.host import DockerHost, Engine, ACTIVE, exclusive
from app.updater.maintenance import service_stopped

directory = Path('/var/lib/wealth-updater')
service_stopped()
with exclusive(directory / 'worker.lock'):
    driver = DockerHost()
    engine = Engine(driver, None, directory, recover=False)
    if any(j['stage'] in ACTIVE or j['stage'] == 'rollback_failed' for j in engine.state['jobs']):
        raise RuntimeError('진행 중/복구 필요 작업이 있어 중단합니다')
    current = driver.snapshot()
    driver.verify(current['image_id'], current)
    now = int(time.time())
    job = {'id': os.urandom(16).hex(), 'kind': 'auto_cleanup', 'stage': 'queued',
           'actor': 'operator', 'created_at': now, 'updated_at': now,
           'current_image_id': current['image_id'], 'images': []}
    engine.state['jobs'].append(job)
    engine.save()
    engine.run(job)
    print('정리 결과:', {k: job.get(k) for k in ('id','stage','removed','skipped','skip_reasons','error')})
    print('롤백 보호:', engine.state['rollback'])
PY
sudo systemctl start wealth-updater
sudo systemctl is-active wealth-updater
sudo docker image ls --all --digests --no-trunc
```

Python 명령이 오류로 끝나도 `sudo systemctl start wealth-updater`로 서비스를 다시 시작하고 오류 출력을 공유한다. 오류를 우회해 강제 삭제하지 않는다. 정상 기대 결과는 정리 succeeded, 추가 2개 삭제, 현재 `3d1e01fe8986`·롤백 `59a963f00244` 보존이다. 중간에 앱을 업데이트했다면 보호할 ID도 달라지므로 실제 snapshot/state 기준으로 판단한다. 다른 저장소 이미지는 삭제하지 않는다.
