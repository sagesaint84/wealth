# 문서 중복 빌드 방지와 정상 배포본 선택

## 최종 반영 기록

PR #489 병합 SHA: `5018a602b27df0c3f91aa7a8e3ba3d54ee7ca328`. 구현 커밋 `4f78524`. 작업 브랜치 로컬·원격 정리 완료. CI·빌드 결과는 조회하지 않았으며 사용자 확인 대기다.

Oracle SSH 적용 명령(한 줄씩 실행):

```bash
git clone --no-checkout https://github.com/sagesaint84/wealth.git /tmp/wealth-updater-5018a60
git -C /tmp/wealth-updater-5018a60 checkout --detach 5018a602b27df0c3f91aa7a8e3ba3d54ee7ca328
cd /tmp/wealth-updater-5018a60
bash -n ops/wealth-updater/upgrade-host.sh
sudo bash ops/wealth-updater/upgrade-host.sh
sudo cat /opt/wealth-updater/REVISION
sudo systemctl is-active wealth-updater
```

중복 clone 오류는 기존 폴더를 확인한 뒤 처리하며 덮어쓰지 않는다. 구문 검사 무출력, REVISION이 병합 SHA와 일치, active가 정상 기준이다. 설치 스크립트는 state/pin/IPC 키와 이미지 1개 보존 정책을 유지하고 별도 백업을 만든다. 갱신 성공 후 기존 승인된 백업 정리 절차를 적용할 수 있다. 오류가 있으면 다음 단계로 진행하지 않는다.

그다음 Wealth에서 업데이트 확인을 실행한다. 문서 커밋이 앞서 있어도 실제 성공 게시 SHA를 표시해야 한다. 설치 대상이 현재와 같으면 업데이트 없음이다. 실제 앱 변경 배포본이 있으면 앱 업데이트를 진행하고 홈 화면/버전/실행 SHA를 확인한다. 에이전트는 운영에 직접 적용하지 않았다.

사용자가 관련 테스트 전체 통과를 확인했다. 추가 CI 실행·결과 조회 없이 승인된 Commit·Push·Merge를 진행한다. 자동 workflow 성공과 이미지 게시 결과는 사용자 확인 담당이다.

최종 trigger는 paths-ignore 대신 런타임/빌드 입력 허용 목록을 사용한다: app, vendor, ops/toss-auth, requirements, Dockerfile, .dockerignore, docker-publish workflow. 문서·테스트만 바뀌면 이미지 게시를 실행하지 않는다. 이미지 context에서도 tests와 host 설치 스크립트를 제외한다. updater CI도 테스트 파일만 바뀔 때는 자동 실행하지 않고 app/updater·host ops·해당 workflow 변경 시 실행한다. 필요 시 workflow_dispatch로 수동 검증/게시할 수 있다. 앱/의존성/Docker 설정 변경은 사용자 테스트 통과 여부와 무관하게 새 배포 이미지가 필요하다. 이 trigger 정리는 사용자 동적 테스트 이후 설정 변경이므로 CI 결과로 확인해야 하며, 로컬 회귀를 다시 실행했다고 주장하지 않는다.

## 구현

- docker-publish의 main push는 최종 반영 기록의 런타임/빌드 입력 목록이 변경될 때 실행한다. 문서/테스트-only 커밋은 제외하고 코드와 문서가 섞이면 정상 빌드한다. 수동 workflow_dispatch는 지원한다.
- .dockerignore에서도 같은 문서 범위를 제외해 문서 내용이 런타임 이미지 레이어를 바꾸지 않도록 한다.
- main 게시 빌드는 GitHub Actions 캐시 `wealth-publish`를 읽고 mode=max로 저장한다. ARM64 PR 검증은 게시 캐시와 자체 캐시를 읽고 `wealth-arm64-validation`에 저장한다. 첫 캐시는 느릴 수 있으며 실제 시간 개선은 사용자 확인 대상이다.
- updater는 최신 main SHA와 정확히 일치하는 빌드를 요구하지 않는다. 고정된 docker-publish workflow의 main 성공 실행을 조회하고, 현재 main의 조상인 최신 성공 실행을 선택한다.
- 최대 100개 성공 실행 중 실행 순서 기준 최신 10개 후보의 조상 관계를 확인한다. 대상이 없으면 검증 실패로 처리하며 무제한 검색하지 않는다. GitHub 요청의 기존 45초 제한을 유지한다.
- push와 명시적 main 수동 게시만 허용한다. PR/다른 브랜치/다른 저장소/다른 workflow는 제외한다.
- 선택 이후 성공 job·로그의 불변 digest·레지스트리 digest·양쪽 CPU 플랫폼·OCI revision 검증을 모두 유지한다. 이미지의 expected revision은 문서 커밋이 아닌 실제 게시 SHA다.
- 최신 코드 빌드가 실패/진행 중이면 이전 정상 배포본이 최신 검증 배포본이다. 이미 설치된 버전이면 업데이트 없음이다. 실패한 최신 코드가 배포된 것처럼 표시하지 않는다. 현재 실행 SHA보다 과거로 되돌리는 배포도 기존 조상 검사로 거절한다.

## 검증 상태

Python AST, git diff --check 통과. 동적 테스트·CI·이미지 빌드 시간·운영 적용은 아직 미확인이다. 사용자 요청에 따라 CI를 별도 실행하거나 상태를 조회하지 않았다. 합성 회귀에 문서-only main, 최신 실패 빌드, main 이력 변경, 수동 main 게시 사례를 추가했다. 기존 공급망 검증 회귀는 유지한다.

사용자 최종 회귀 명령:

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
python -m pytest -q tests/test_system_update_releases.py tests/test_system_update_host.py tests/test_system_update_maintenance.py tests/test_release_version.py --tb=short -rs
```

테스트 실패 시 조건을 완화하지 말고 실제 제품·테스트 계약을 구분하여 수정한다. Linux/ARM64 CI 및 이미지 게시 결과는 사용자 확인 담당이다.

## 반영 순서

1. 사용자 테스트 결과 확인 후 변경을 병합한다. 이 변경은 Python·workflow를 포함하므로 이미지 게시가 한 번 필요하다.
2. 고정된 병합 커밋으로 Oracle Host updater를 갱신한다. 앱 이미지만 설치해도 `/opt/wealth-updater`의 ReleaseVerifier는 갱신되지 않는다.
3. Host updater 갱신 후 문서-only main 커밋에서도 최신 정상 이미지 확인이 되는지 사용자 확인한다.
4. 이후 문서 기록을 main에 추가해도 별도 Docker 이미지 빌드는 발생하지 않는다. 실제 앱/호스트/빌드 설정 변경은 정상 빌드·검증한다.

현재 운영 서버의 기존 ReleaseVerifier는 여전히 최신 main SHA 일치 조건을 사용한다. 새 호스트 적용 전에는 문서-only 커밋 후 BUILD_NOT_READY가 발생할 수 있으므로 위 갱신을 먼저 완료한다. 필요하면 사용자 수동 main 게시로 정상 배포 이미지를 만들 수 있다.
