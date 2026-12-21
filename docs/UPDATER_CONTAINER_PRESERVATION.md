# 외부 컨테이너 추가와 업데이트 복구

## 확인된 운영 사례

사용자 점검에서 Wealth 이미지와 Git SHA, 마운트, Compose 파일이 업데이트 전과
일치했다. Health Check도 True였다. 다른 컨테이너 목록에는 Plex
`serene_bose`가 추가되어 기존 완전 일치 검사에서 실패했다.
Plex의 unhealthy 상태는 별도 점검 대상이다.

## 수정 이유

기존 컨테이너 ID와 이미지가 모두 유지되면 독립적으로 추가된 컨테이너를 허용한다.
기존 컨테이너 삭제·이미지 변경, Wealth 마운트·Compose 파일 변경은 계속 차단한다.
이미지 삭제 보호는 별도로 유지한다.

## 이미 복원된 이미지의 오프라인 복구

새 코드가 포함된 검토·병합된 커밋을 별도 체크아웃한 후 실행한다.
아래 값은 이번 사용자 점검 결과에 해당한다. 이후 이미지나 작업이 바뀌면
새 값을 확인해야 한다. 서비스 중지 상태에서만 실행할 수 있다.
도구는 이미지 교체와 삭제를 수행하지 않는다. 검증 성공 시에만 원본 상태를
백업하고 해당 작업을 검증된 롤백으로 기록한다.

```bash
cd /새로운/검토된/wealth-체크아웃
sudo systemctl stop wealth-updater

args=(
  --expect-job-id 6018ace0747a4992a31dd80c5e5057d7
  --expect-image-id sha256:40206db0d35d801f125c197172ae243186f462d2b7d9503d9133a76f2f6640a1
  --expect-digest sha256:8c7d5dc1960dba17913c5d3cad566c701a24d904adc2208bc69ad2cb834f82
  --expect-sha ced4dd6892a5997397565e9a65b1ea5bb7dfd11f
)
sudo /usr/bin/python3 -m app.updater.recover_verified "${args[@]}"
```

dry-run이 verified=True를 반환했을 때만 다음을 실행한다.

```bash
sudo /usr/bin/python3 -m app.updater.recover_verified "${args[@]}" --apply
```

성공 후 같은 체크아웃에서 새 Host updater를 설치한다.

```bash
sudo bash ops/wealth-updater/upgrade-host.sh
sudo systemctl is-active wealth-updater
```

검증 또는 적용이 실패하면 추가 변경을 중단하고 서비스를 다시 시작한다.
원인 확인 전 이미지 삭제, 상태 파일 수동 편집 및 강제 복구를 하지 않는다.

## 검증

합성 테스트로 신규 컨테이너 허용, 기존 컨테이너 보호, 복구 사전검사와
상태 백업, 이미지·마운트·파일·Health Check 불일치 거부를 확인한다.

```powershell
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
python -m pytest -q tests/test_system_update_verified_recovery.py tests/test_system_update_host.py tests/test_system_update_maintenance.py tests/test_system_update_health_gzip.py --tb=short -rs
```

사용자 실행 결과는 129 passed, 1 skipped (3.54초)였다.
skip 1건은 Linux Unix IPC 통합 검사이며 Windows에서 실행되지 않았다.
운영 적용과 Linux CI 결과는 아직 확인되지 않았다.
