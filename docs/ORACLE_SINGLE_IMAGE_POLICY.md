# 업데이트 후 이미지 1개 보존 정책

## 병합 및 적용 기준

PR #487 병합 SHA: `cd12c6156432eb581376f471d3ad06cc4ca1cae6`. 사용자 확인: linux-tests와 arm64-build 모두 통과. 로컬 검증 105 PASS/1 SKIP과 구분한다. 아직 운영 적용·이미지 삭제·백업 삭제 결과는 사용자 실행 전이다.

CI 범위: 이번 변경은 auto_cleanup의 삭제 보호 집합, 롤백 참조 해제, 실패 후 정리 상태에 영향을 주므로 Linux 회귀 검증이 필요했다. 문서만 바뀌면 코드 회귀 전체를 다시 실행할 필요는 없다. 현재 workflow는 updater 코드·테스트·ops 변경 시 Linux 테스트와 ARM64 빌드를 함께 실행하므로 작은 호스트 코드 변경도 두 job이 실행된다. ARM64 빌드는 Linux 테스트와 별도 검사다. main의 Docker 게시도 별도이며 결과는 사용자가 확인한다.

Host updater 설치 소스는 위 병합 SHA로 고정한다. 이전 문서의 롤백 이미지 존재를 요구하는 정리 예시는 2개 보존 정책용이므로 이번 즉시 정리에는 사용하지 않는다. 현재 이미지를 snapshot/verify한 뒤 새 정책의 auto_cleanup으로 정리한다. 백업 삭제는 갱신·정리 성공 및 service active 확인 후 수행한다. 삭제 명령은 문서의 백업 패턴에만 적용하고 state.json/pin.yml/key/data는 유지한다.

사용자 로컬 회귀 결과: host/maintenance **105 PASS / 1 SKIP**. SKIP은 Windows의 Unix IPC 미지원이며 이번 변경의 Linux CI 결과와 구분한다. 사용자 요청에 따라 Commit·Push·Merge 후 Host updater 갱신을 안내한다. 운영 이미지/백업 삭제는 사용자 명령 실행 전이다.

사용자가 서버 검증 통과 직후 현재 이미지만 보존하도록 요청했다. 이 문서는 이전 현재+롤백 2개 보존 방침을 대체한다.

## 동작

- 설치 중에는 기존 정상 이미지를 유지한다.
- 설치 서버 검증 성공 후 자동 정리에서 기존 이미지를 삭제한다.
- 설치 실패 시 이전 이미지로 복구하고 서버 검증 성공 후 실패 이미지를 삭제한다.
- 롤백 검증 실패 시 이미지 삭제를 금지한다.
- 현재 이미지, 다른 컨테이너 참조 이미지, 다른 저장소 및 소유권 불명확 이미지는 보호한다. 예외 보존 때문에 1개보다 많을 수 있다.
- 이전 이미지 삭제/부재가 확인되면 state.rollback 참조를 해제한다. 삭제 실패 시 참조와 진단을 유지하며 설치 성공 상태를 바꾸지 않는다.
- 성공 후 뒤늦게 발견된 앱 문제는 로컬 이전 이미지로 즉시 복구할 수 없다. 재다운로드가 필요하다.

구현 변경: `app/updater/host.py`의 검증 이후 auto_cleanup 보호 집합과 정리 계획 변경, 삭제 후 rollback 참조 정리. host/maintenance 테스트의 2개 보존 기대값을 현 정책에 맞춰 변경했다. 회귀 검증 전이며 운영에 아직 적용하지 않았다.

## 백업 정리

사용자는 백업 전체 정리를 승인했다. 호스트에 직접 접속해 삭제하지 않았으며 아래 명령을 사용자가 실행해야 한다. 실행 state.json, pin.yml, worker.lock, client.key, systemd 설정, 금융 데이터는 삭제 대상이 아니다. 다음 호스트 갱신은 안전한 교체를 위해 새 백업을 만들므로, 성공 확인 후 같은 정리 절차를 다시 적용한다.

Oracle SSH에서 서비스가 active이고 갱신이 완료된 것을 확인한 뒤:

```bash
sudo systemctl is-active wealth-updater
sudo find /var/lib/wealth-updater -mindepth 1 -maxdepth 1 -type d \( -name 'host-backup-*' -o -name 'adoption-*' \) -print
sudo find /var/lib/wealth-updater -mindepth 1 -maxdepth 1 -type f -name 'rollback-retire-*.json' -print
```

표시된 경로가 백업임을 확인한 뒤 삭제:

```bash
sudo find /var/lib/wealth-updater -mindepth 1 -maxdepth 1 -type d \( -name 'host-backup-*' -o -name 'adoption-*' \) -exec rm -r -- {} +
sudo find /var/lib/wealth-updater -mindepth 1 -maxdepth 1 -type f -name 'rollback-retire-*.json' -delete
sudo rm -r -- /tmp/wealth-updater-363d8d5 /tmp/wealth-updater-567dc97
```

마지막 명령은 명시된 임시 설치 소스 폴더 2개만 삭제한다. 현재 작업 폴더가 그 안이라면 먼저 `cd /opt/wealth-updater`로 이동한다. 폴더가 이미 없다는 오류는 별도 확인하고 다른 경로로 삭제 범위를 넓히지 않는다. 보관 백업이 없어지는 점은 요청한 정책에 따른다.

## 평소 업데이트

이번 수정된 Host updater를 고정 커밋으로 한 번 갱신한 뒤에는 Wealth 설정 화면에서 업데이트한다. 일반 앱 업데이트는 호스트 updater 코드를 자동 교체하지 않는다. 이후 호스트 코드 변경이 필요한 릴리스는 별도 갱신 안내가 필요하다. 테스트는 최종 묶음으로 사용자에게 안내하고 통과 후 Git 작업과 호스트 적용 절차를 진행한다.
