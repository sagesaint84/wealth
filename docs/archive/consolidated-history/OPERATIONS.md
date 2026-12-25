# OPERATIONS


## 통합한 기술 기록

각 절은 원문 계약과 작성 당시 결과를 보존한다. 현재 적용 상태는 PROJECT_STATE, 남은 계획은 ROADMAP을 따른다. 과거 명령과 버전은 현재 서버와 대조한 뒤 사용한다.

## 원문 SYSTEM_UPDATE.md

# Wealth v2.1.4 — 시스템 업데이트 설계·설치·검증

아래 버전별 설치·권한·호스트 경계와 검증 기록은 해당 작성 시점의 기술 계약이다. 현재 앱 운영 상태와 이번 문서 작업의 배포 범위는 [PROJECT_STATE](../../PROJECT_STATE.md)에서 확인한다.

## 2026-10-28 — v2.1.9 개발 후보

**Wealth v2.1.9 후보**는 운영 v2.1.8 사용자 확인 기준 main `72a7b0c97bfa6e94e6d5b38d9710c2439d9c4dd7`에서 별도 개발한다. 기존 v2.1.8 이력은 아래에 보존한다. 설치·정상 확인·정리만 비밀번호 재입력 없이 현재 세션/실제 권한/CSRF/Origin/일회성 작업 승인으로 처리하며, 관리자 권한 부여·회수의 비밀번호 재인증은 유지한다. 공포탐욕 명칭·표시 설정·은행 4개 금액 카드·공모주 상세 배치를 개선한다. 금융 서비스/host updater·Oracle·GHCR은 변경하지 않는다. 새 버전은 개발 후보이며 CI/병합/운영 완료로 간주하지 않는다. 상세: UI_UX_V219.md.

**최신 PowerShell 집중 회귀=63 PASS / DAY 38 PASS** (277.74초, 동적 차트 캐시 수정 이후). 과거 DAY 단발성 실패 원인은 UNCONFIRMED이며 실패 증거는 보존한다. 일 수익률은 사용자 확정식 `당일 가격변동 손익 ÷ 현재 총 주식자산 × 100`을 동일 가족 범위에서 계산하며, 결측·부분 데이터·분모 0 이하에서는 `—`다. 기존 IPO 배정수량 저장을 유지하고 신청수량은 추가하지 않는다. 새 원격 Linux CI는 NOT_RUN이며 운영 v2.1.7은 유지한다.

## 2026-10-28 — v2.1.8 UI 후보 / 운영 v2.1.7 유지

운영 v2.1.7 배포·수락은 사용자 확인 근거다. 아래 v2.1.7 통합 대기·v2.1.4 설치 상태는 당시 기록으로 보존한다. v2.1.8 후보는 `updateJobs` 목록 DOM과 렌더만 제거하며 서버 job·감사·설치/confirmed/rollback 데이터는 유지한다. 최신 작업 상태·오류·복구 메시지는 계속 표시한다. 삭제 후보가 0개이면 비활성 상태와 보호 이유를 표시하고, preview의 보호 이미지 ID는 status와 일치하는 현재/롤백 역할로 구분한다. 긴 ID는 상세에서 확인한다.

삭제 권한·재인증·CSRF/Origin·preview token·이미지 보호·호스트 실행기 및 IPC 계약은 변경하지 않는다. 이 문서의 운영 명령을 이번 UI 작업에서 실행하지 않는다. [개발 범위와 검증](../implementation-history/UI_UX_V218.md).

## 2026-10-28 — v2.1.7 통합 후보 최종 정리 / 운영 미배포

- **APP_VERSION=2.1.7 릴리스 후보**, [PR #192](https://github.com/sagesaint84/wealth/pull/192)는 **Draft / 미병합**이다. 원래 통합 커밋 `f19ab03c7b07dbeaaa7608e2cef40687d5ebfc49`의 27개 변경 파일을 유지한다. 원본 #190의 코드 `fd8b7045`·문서 `d8d8434` 및 #191 `3897f0b`의 기술 계약과 검증 이력을 보존한다. 정적 자산 revision `2.1.7-cnn1` 및 기능 코드는 이번 정리에서 변경하지 않는다.
- **Windows 통합 근거:** Unit **369 PASS / 예상 Unix IPC SKIP 1**, Chromium **132 PASS**. DAY 전체 모듈 **38 PASS**. 기존 Starlette 경고 1건. 이는 이미 완료된 검증이며 이번 정리 후 전체 통합 검증을 반복했다는 뜻이 아니다.
- **진단 커밋 `20b6c3565f8d75bb0d3ed83a18682323042bc108`의 Linux CI:** 전체 워크플로 **4/4 SUCCESS**, Static transport **567 PASS / SKIP 0**, DAY **38 PASS**, CNN Chromium **15 PASS**, Toss **AMD64 / ARM64 PASS**, System update **synthetic IPC / isolated Docker PASS**, IPO schedule **PASS**. [Static transport 실행 40555628384](https://github.com/sagesaint84/wealth/actions/runs/40555628384). Windows 및 Linux 결과는 사용자 확인 근거다.
- **이전 Linux DAY 실패 ROOT_CAUSE=UNCONFIRMED.** 위 Linux 성공은 임시 진단 코드가 포함된 커밋의 결과다. 이번에는 DAY 테스트만 원래 통합 커밋과 동일한 blob으로 복원하여 instrumentation을 제거한다. 진단 커밋은 Git 이력에 보존한다. 정리가 원인 해결 또는 단순 flaky 판정의 근거는 아니다. **진단 제거 이후 새 HEAD CI=NOT_RUN**이며 위 PASS를 승계하지 않는다. 정리 후 로컬 집중 검증 결과는 별도 실행 기록으로 구분한다.
- **Oracle 읽기 전용 사전검사=PASS (사용자 제공):** 운영 **v2.1.6 유지**, 실행 이미지 SHA/digest 일치, Running=true / RestartCount=0, HTTP **307**, 여유 공간 **33G**. updater **active/running**, 진행 중 job **0**, rollback_failed job **0**, 마지막 설치 **succeeded/confirmed**. 오래된 rollback 참조가 남아 있고 해당 이미지는 **MISSING**이다. 참조를 해제하거나 이미지를 다시 받지 않았다.
- **CNN outbound:** Oracle에서 relay **HTTP 200 / 구조·신선도 PASS**. 이 사전검사는 v2.1.7 앱의 운영 설치·화면 수락을 의미하지 않는다. 오류·만료 시 숫자 숨김과 개인용 비공식 중계 표기를 유지한다.
- **운영 게이트:** HOST_MAINTENANCE=NOT_RUN, Git 태그=**NOT_CREATED**, main 병합=**NOT_RUN**, GHCR v2.1.7=**NOT_RELEASED**, Oracle v2.1.7=**NOT_DEPLOYED**. 앱 이미지 배포와 `/opt/wealth-updater` 호스트 코드 갱신은 별도 승인·검증 대상이다. 컨테이너/worker/systemd/state/Compose/pin/IPC key/금융·Toss 데이터/이미지는 이번 정리에서 변경하지 않는다. 원본 PR #190/#191은 보존한다.

아래 기존 후보 작성·버전별 검증/배포 상태 문구는 **당시 이력**이며, 현재 상태는 위 기록을 우선한다. 기존 기술 계약과 승인 후 적용·복구 절차는 계속 유효하다.

## 2026-10-28 — v2.1.7 통합 후보의 호스트 적용 경계

v2.1.7 로컬 출시 후보에는 #191 CNN 중계와 #190 root 전용 누락 rollback 참조 유지보수가 함께 들어 있다. 각 원본 PR 검증은 완료됐으나 **신규 통합 테스트/CI는 NOT_RUN**이다. 현재 Oracle 앱은 사용자 수락된 v2.1.6이며 그대로 유지한다.

앱 저장소·이미지에 호스트 코드가 포함되어도 `/opt/wealth-updater`는 자동 갱신되지 않는다. 호스트 코드 교체/worker 재설치·재시작/systemd/state.json/Compose/pin/IPC key 변경·rollback CLI·이미지 정리는 이번 단계에서 실행하지 않는다. 이후 별도 읽기 전용 감사·사용자 승인·검증된 host 파일 계획과 복구 절차가 필요하다. [유지보수 검증 근거·적용 경계](../../OPERATIONS.md). 아래 내용은 기존 설계/버전별 기록이다.

> **v2.1.5 현재 정책:** 아래는 v2.1.4 최초 구현/설치 이력이다. 운영자 제공 bootstrap은 완료됐으며 이 hotfix에 worker 재설치가 필요하지 않다. 현재는 명시적으로 위임된 일반 계정도 cleanup을 포함한 여섯 updater API를 사용한다. [v2.1.5 계약과 앱만 수동 배포 경계](../operations-and-ui-history/UPDATER_PERMISSIONS_V215.md)를 먼저 따른다. 기존 admin-only 문구/최초 설치 절차를 현재 운영에 다시 적용하지 않는다.

범위: [#181](https://github.com/sagesaint84/wealth/issues/181), [확정 순서 #182](https://github.com/sagesaint84/wealth/issues/182). v2.1.4 독립 Draft PR. v2.1.5 접기 제거와 v2.1.6 CNN은 이 PR에 포함하지 않는다. 사용자 승인 전 main 병합·Oracle 배포 금지.

## 역할과 신뢰 경계

관리자는 설정의 **시스템 업데이트**에서 현재 앱 버전, 실행 Git SHA·실제 Docker RepoDigest, 롤백 이미지, 성공한 최신 main 배포본·변경 내용·공간을 확인한다. 조회는 Docker 변경 없이 명시적인 확인 버튼으로만 외부 GitHub/GHCR 조회를 수행한다. 홈·비활성 설정에서는 외부 조회가 없다. 앱 버전만으로 설치 여부를 판단하지 않는다.

FastAPI는 Docker CLI, docker.sock, root SSH 키, GitHub 토큰을 받지 않는다. 앱이 접근하는 것은 `/run/wealth-updater` 읽기 전용 마운트의 제한 Unix socket 및 전용 32바이트 IPC 키다. POST마다 현재 관리자 권한, 관리자 비밀번호 재인증, 세션·현재 사용자 ID에 묶인 10분 CSRF, 설정된 public_base_url과 Origin/Referer 일치, 명시 확인, 요청 크기·필드·빈도 제한을 검사한다. 로그에는 비밀번호·키·Docker env·금융 내용이 없다. 응답은 no-store다.

호스트 실행기는 root 소유 코드·상태로 별도 systemd에서 동작한다. **Docker 제어 권한 자체는 root와 동등한 강한 권한이다.** systemd hardening이 Docker daemon 권한을 축소한다고 주장하지 않는다. 신뢰하는 최소 호스트 구성요소로 한정하고 웹 앱에는 그 권한을 넘기지 않는 설계다. IPC는 status/check/install/confirm/cleanup_preview/cleanup만 허용하며 경로·셸·Docker 인수·대상 컨테이너를 받지 않는다. 키를 가진 앱이 침해되면 이 제한된 작업을 요청할 수 있으므로 호스트에서도 대상·성공 빌드·mount·digest·작업 잠금을 다시 검사한다. IPC 인증이 최종 사용자 재인증을 대체하지 않는다.

## 상태 및 설치 계약

1. GitHub main SHA → 그 SHA의 push-triggered `docker-publish.yml` 최신 실행 → SUCCESS 및 build-and-push job SUCCESS → 정확한 job 로그의 SHA 태그 manifest digest를 확인한다. GitHub Actions 읽기 토큰이 필요하면 호스트에만 둔다. 실패·취소·누락·로그 접근 실패·rate limit은 설치 거절이다. 로그 redirect는 HTTPS Actions/Blob 호스트만 허용하며 GitHub bearer를 전달하지 않는다.
2. GHCR manifest 원문 SHA256, linux/amd64·linux/arm64 두 manifest/config SHA256 및 OCI revision을 검증한다. mutable latest와 화면 version 문자열은 신뢰 근거가 아니다. 설치 시작 시 다시 조회하여 UI 대상과 정확히 일치해야 한다.
3. 고정 `/docker/wealth`, 서비스 dashboard/container wealth, 원래 두 Compose + 별도 updater overlay, root-owned updater pin 파일만 허용한다. data·Toss 바이너리(ro)·Toss config·IPC(ro), 다른 기존 mounts, 기존 Compose 파일 해시 및 다른 컨테이너 ID·image를 대조한다. 금융 파일 내용은 읽거나 변경하지 않는다. 현재 이미지의 실제 digest·SHA, 로컬 롤백 이미지와 HTTP307/gzip, 디스크 여유를 검사한다.
4. 필요 여유는 max(2GiB, 압축 이미지 크기×3+500MiB). 부족하면 정리로 우회하지 않고 거절한다. 검증된 digest로만 pull, 기존 설정이 달라지면 교체 전 중단한다.
5. 상태를 atomic replace+file/directory fsync로 보존하고 `may_have_replaced`를 교체 **전에** 기록한다. `--no-deps --no-build --pull never --force-recreate dashboard`만 실행한다. 원래 Compose 두 파일과 updater overlay는 변경하지 않고 `/var/lib/wealth-updater/pin.yml`만 갱신한다.
6. 실행 image ID·digest·SHA, Running/restart0, HTTP GET `/`307, JS/CSS GET gzip, mounts·Compose 해시·다른 컨테이너를 3회 연속 검증한다. HTTP 검사에는 HEAD나 redirect follow를 쓰지 않는다. 실패하면 이전 로컬 image ID로 복구하고 같은 검증을 거친다. 자동 롤백도 실패하면 rollback_failed로 남겨 후속 설치를 차단한다.
7. 작업은 앱 재시작과 별개다. 작업 ID·진행·고정 오류 코드·결과·actor는 호스트 `/var/lib/wealth-updater/state.json`에 남는다. worker 재시작 시 교체 가능성이 있던 진행 작업을 먼저 롤백하며, pull 이전 작업은 interrupted로 종료한다. state 손상은 fail closed. cross-process worker lock과 작업 잠금, 영속 nonce replay 방어가 있다. 하위 명령·네트워크 호출에 timeout이 있다.
8. 성공 뒤 자동 정리하지 않는다. 사용자가 실제 화면을 확인하고 재인증해 **실제 화면 정상 확인**을 누른 뒤에만 dry-run 정리가 가능하다. 현재 이미지와 마지막 정상 롤백 이미지는 항상 보존한다. 이 실행기가 기록한 Wealth image ID만 후보이며 다른 컨테이너 참조·다른 repo/tag alias가 있으면 제외한다. 실행 직전 재검사, 개별 `docker image rm`만 사용한다. force/prune/volume/financial/Toss 삭제 명령은 없다.

## 최초 설치 전 읽기 전용 점검 — 사용자 실행

PR177의 Oracle 운영 배포는 아직 NOT_RUN이다. 홈3탭 운영 확인과 이 worker 설치/2.1.4 bootstrap은 별도 사용자 단계다. 이 문서는 실행 명령이며 실행 완료 기록이 아니다.

Oracle에서 현재 설정을 직접 확인한다. 전체 `docker inspect`나 Compose config를 공유하지 말고 다음 제한 출력만 사용한다.

```bash
cd /docker/wealth
uname -m
/usr/bin/python3 --version
/usr/bin/docker compose version
systemctl --version | head -n 1
docker inspect -f '{{.Image}} {{.State.Running}} {{.RestartCount}}' wealth
docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' wealth
docker inspect -f '{{range .Mounts}}{{println .Type .Source .Destination .RW}}{{end}}' wealth
docker image inspect -f '{{json .RepoDigests}}' "$(docker inspect -f '{{.Image}}' wealth)"
docker info --format '{{.DockerRootDir}}'
df -Pk /var/lib/docker
sha256sum docker-compose.ghcr.yml docker-compose.override.yml
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4829/
```

Python>=3.10, systemd, Docker Compose V2, /usr/bin/docker, 기존 Compose 목록·data/Toss 경로 일치를 확인한다. 다른 운영 구성이면 설치를 멈추고 실제 출력 기준으로 검토한다. 정리·볼륨 삭제·Docker prune은 하지 않는다. 현재 이미지와 rollback reference를 운영자가 보존한다. 호스트의 GHCR 접근 권한도 확인하되 비밀값을 로그/UI로 출력하지 않는다.

## 최초 worker 수동 설치 — 사용자 승인 후 한 번

승인된 v2.1.4 소스를 별도 디렉터리에 받아 검토한 뒤 저장소 루트에서:

```bash
bash -n ops/wealth-updater/install-host.sh
sudo bash ops/wealth-updater/install-host.sh
sudo systemctl status wealth-updater --no-pager
```

설치기는 기존 설치가 있으면 덮어쓰지 않고 중단한다. `/opt/wealth-updater`에는 이 릴리스의 protocol/releases/host만 설치한다. 금융 데이터·Toss·원래 Compose는 만지지 않는다. **worker 설치만으로 현재 Wealth 컨테이너는 바뀌지 않는다.** optional `/etc/wealth-updater/github.token`은 최소 Actions/Contents 읽기 권한으로 호스트에서 `sudoedit`로 설정하고 root0600을 유지한다. 셸 인수·환경 출력·UI에 토큰을 넣지 않는다. 필요한 GHCR 로그인은 전용 `/etc/wealth-updater/docker` credential 설정에서 호스트 관리자가 수행한다.

## v2.1.4 최초 앱 bootstrap — 아직 실행 금지

Draft PR 승인·최신 HEAD 필수 CI·병합 후 실제 main SHA의 멀티아키텍처 게시 SUCCESS와 digest가 확인되기 전에는 아래 자리표시자를 채우거나 실행하지 않는다. PR177 digest를 v2.1.4로 오인하지 않는다.

```bash
cd /docker/wealth
# 아래 값은 실제 승인된 2.1.4 Merge SHA/Actions에서 확인한 것으로 교체한다.
RELEASE_REF='ghcr.io/sagesaint84/wealth@sha256:REPLACE_WITH_VERIFIED_214_MANIFEST'
# 기존 정상 이미지 ID와 원래 Compose hash/mount/다른 컨테이너 목록을 먼저 기록한다.
PREVIOUS_IMAGE=$(docker inspect -f '{{.Image}}' wealth)
docker image inspect "$PREVIOUS_IMAGE" >/dev/null
printf '%s\n' "$PREVIOUS_IMAGE" | sudo tee /var/lib/wealth-updater/bootstrap-previous-image >/dev/null
sudo chmod 0600 /var/lib/wealth-updater/bootstrap-previous-image
docker pull "$RELEASE_REF"
sudo /usr/bin/python3 - "$RELEASE_REF" <<'PY'
import re,sys
from pathlib import Path
ref=sys.argv[1]
assert re.fullmatch(r'ghcr.io/sagesaint84/wealth@sha256:[a-f0-9]{64}',ref)
p=Path('/var/lib/wealth-updater/pin.yml')
p.write_text('services:\n  dashboard:\n    image: '+ref+'\n')
p.chmod(0o600)
PY
# 기존 Compose project 이름을 유지한다.
PROJECT=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' wealth)
sudo docker compose -p "$PROJECT" -f docker-compose.ghcr.yml -f docker-compose.override.yml \
  -f docker-compose.updater.yml -f /var/lib/wealth-updater/pin.yml \
  up -d --no-deps --no-build --pull never --force-recreate dashboard
```

초기 bootstrap은 worker 이전 버전에서 시작하므로 worker의 자동 롤백 대상 작업이 아니다. 운영자는 이전 이미지 ID와 동일한 Compose로 rollback pin을 작성해 복구할 준비를 하고 실행한다. 설치 후 app 표시2.1.4, worker 현재 digest/SHA, HTTP307/gzip, restart0, 원래 data/Toss mounts·Compose hash·다른 컨테이너 보존을 직접 확인한다. 문제면 pin의 image를 위 PREVIOUS_IMAGE로 바꾸고 같은 `up` 명령 후 검증한다. 이미지/볼륨은 정리하지 않는다. 운영 복구 실패 시 작업을 중단하고 실제 오류 코드를 보고한다.

초기 bootstrap 롤백 명령 (사용자가 위에서 저장한 정상 이미지가 존재하는지 확인 후):

```bash
cd /docker/wealth
sudo /usr/bin/python3 - <<'PY'
import re
from pathlib import Path
ref=Path('/var/lib/wealth-updater/bootstrap-previous-image').read_text().strip()
assert re.fullmatch(r'sha256:[a-f0-9]{64}',ref)
p=Path('/var/lib/wealth-updater/pin.yml')
p.write_text('services:\n  dashboard:\n    image: '+ref+'\n')
p.chmod(0o600)
PY
PROJECT=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' wealth)
sudo docker compose -p "$PROJECT" -f docker-compose.ghcr.yml -f docker-compose.override.yml \
  -f docker-compose.updater.yml -f /var/lib/wealth-updater/pin.yml \
  up -d --no-deps --no-build --pull never --force-recreate dashboard
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4829/
docker inspect -f '{{.Image}} {{.State.Running}} {{.RestartCount}}' wealth
```

복구 시 원래 이미지에 IPC overlay만 추가되며 data/Toss와 기존 두 Compose는 그대로다. 위 HTTP/이미지 확인 외 mounts·gzip·다른 컨테이너·실제 브라우저도 점검한다.

이후 UI 설치는 자동 rollback을 제공한다. UI 작업이 rollback_failed이면 `state.json`을 삭제/고치거나 반복 클릭하지 않는다. worker를 중지하고 root 소유 상태에서 기록된 baseline image ID·project·Compose/mount hash를 확인한 뒤 동일 설정으로 복구하고 사용자 검증을 거친다. 금융 데이터나 Toss 설정을 복원/삭제 대상으로 삼지 않는다. 호스트 운영자가 복구 원인을 확인한 뒤 아래 명령으로 기록된 rollback을 재검증할 수 있다. process lock이 있으므로 서비스 실행 중에는 거절된다.

```bash
sudo systemctl stop wealth-updater
cd /opt/wealth-updater
sudo /usr/bin/python3 -m app.updater.host --recover-failed
sudo systemctl start wealth-updater
```

RECOVERY_VERIFIED와 실제 화면 확인 전에는 복구 완료로 판단하지 않는다.

## 자동 테스트와 사용자 게이트

용량 우선 운영 중 이미 삭제된 이미지의 rollback 참조만 남은 경우에는 [#189 오프라인 유지보수 계약](../../OPERATIONS.md)을 따른다. root·worker 정지·기존 배타 잠금·정확한 기대값·이미지 부재가 모두 필요하며, 존재하는 롤백 이미지 삭제나 운영 state 직접 편집은 허용하지 않는다. 새 도구는 사용자 검증·운영 승인 전 실행하지 않는다.

- 읽기 전용/웹 보안: synthetic users, CSRF/session/role/rate/body, 외부 조회 실패와 성공 빌드·digest 증거, 실제 Linux Unix IPC. 금융 데이터/비밀키 사용 없음.
- 실행기: injected Docker adapter로 pull 실패·교체 timeout·health 실패·복구 실패·worker restart·state 손상·중복·정리 보호를 검증한다.
- 실제 Docker/Compose: 별도 disposable GitHub VM에서만 합성 A/B 이미지·가짜 data/Toss/IPC mount·별도 sentinel 컨테이너로 실제 교체/HTTP/gzip/자동 rollback을 검사한다. 로컬 빌드에 registry digest가 없으므로 fixture RepoDigest만 테스트 adapter가 보충하며 이 테스트를 실제 GHCR 신뢰 검증으로 오인하지 않는다. 기본 로컬 실행은 NOT_RUN; CI에서 두 case 모두 실행하고 skip을 금지한다.
- Chromium320/360/390/768/1280: 관리자/비관리자, 설치/상태/새로고침/복구 표시/정리, 접근성·키보드·너비 및 기존 설정/홈/차트/가족 회귀. 합성 데이터만 사용한다.
- 사용자: 실제 Oracle 읽기 전용 점검, worker 1회 설치, v2.1.4 수동 bootstrap, 실제 화면·업데이트 버튼·운영 확인/정리 확인. 자동 테스트로 이 단계를 PASS 처리하지 않는다.
- 전체 pytest 여부와 Linux/운영 미실행은 별도로 기록한다. PR177 성능 FAIL/HOLD와 그 한정 예외는 v2.1.4 성능 PASS나 운영 승인으로 승계되지 않는다. v2.1.5/2.1.6은 이 변경 확정·승인 이후 최신 main에서 별도 진행한다.


## 원문 ORACLE_SINGLE_IMAGE_POLICY.md

# 업데이트 후 이미지 1개 보존 정책

## Oracle 운영 적용 완료 — 사용자 실행 증거

- Host updater: `cd12c6156432eb581376f471d3ad06cc4ca1cae6` 설치 및 REVISION 일치.
- 서비스: 정리 후 `wealth-updater` 재시작, `active` 확인.
- 서버 검증 후 기존 auto_cleanup 실행: `succeeded`, skipped 없음, error 없음.
- 현재 보존 이미지 ID: `sha256:3d1e01fe89869e116b3843fe50c46d9513edfa7ec3553d39038cdf9569e35e4d`.
- 현재 RepoDigest: `sha256:b3c2b277e392583e047f36330903c07874f4f0080e86cd6227c5aa20bd80a4ff`.
- 이전 롤백 이미지 `sha256:59a963f00244ee99a542da1cc2b23a54c49c4b328c7d1644ad79174258d7bd0a` 삭제, state.rollback은 `None`.
- `docker image ls --all --digests --no-trunc`에서 Wealth 이미지 1개만 확인. 출력에 다른 저장소 이미지들은 남아 있다.
- 사용자가 host-backup/adoption/rollback-retire 백업 정리 명령과 임시 설치 소스 3개 삭제 명령을 오류 없이 실행했다. 마지막 삭제 후 별도 목록 재조회는 첨부에 없으므로, 백업 잔존 0개를 독립 재검증했다고 주장하지 않는다.
- 백업 목록에 있던 host-backup: `20261220T180627Z-689696`, `20261220T183807Z-733033`, `20261220T190350Z-760405`.
- 실행 코드 `/opt/wealth-updater`, 현재 state/pin/인증키와 금융 데이터는 삭제 명령 대상에서 제외했다.

이 기록은 사용자 제공 터미널 출력에 근거한다. 새 정책으로 실제 앱 업데이트 실패를 재현한 운영 롤백 시험은 수행하지 않았으며 해당 경로는 회귀/CI 근거와 구분한다. 향후 정상 앱 업데이트는 Wealth 화면에서 수행한다. Host updater 코드가 바뀌는 릴리스는 별도 갱신이 필요하다.

## 병합 및 적용 기준

PR #487 병합 SHA: `cd12c6156432eb581376f471d3ad06cc4ca1cae6`. 사용자 확인: linux-tests와 arm64-build 모두 통과. 로컬 검증 105 PASS/1 SKIP과 구분한다. 운영 결과는 위 적용 완료 기록을 따른다.

CI 범위: 이번 변경은 auto_cleanup의 삭제 보호 집합, 롤백 참조 해제, 실패 후 정리 상태에 영향을 주므로 Linux 회귀 검증이 필요했다. 문서만 바뀌면 코드 회귀 전체를 다시 실행할 필요는 없다. 현재 workflow는 updater 코드·테스트·ops 변경 시 Linux 테스트와 ARM64 빌드를 함께 실행하므로 작은 호스트 코드 변경도 두 job이 실행된다. ARM64 빌드는 Linux 테스트와 별도 검사다. main의 Docker 게시도 별도이며 결과는 사용자가 확인한다.

Host updater 설치 소스는 위 병합 SHA로 고정한다. 이전 문서의 롤백 이미지 존재를 요구하는 정리 예시는 2개 보존 정책용이므로 이번 즉시 정리에는 사용하지 않는다. 현재 이미지를 snapshot/verify한 뒤 새 정책의 auto_cleanup으로 정리한다. 백업 삭제는 갱신·정리 성공 및 service active 확인 후 수행한다. 삭제 명령은 문서의 백업 패턴에만 적용하고 state.json/pin.yml/key/data는 유지한다.

사용자 로컬 회귀 결과: host/maintenance **105 PASS / 1 SKIP**. SKIP은 Windows의 Unix IPC 미지원이며 이번 변경의 Linux CI 결과와 구분한다. 이후 병합 및 사용자 Host updater 갱신·정리까지 완료했다.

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


## 원문 ORACLE_UPDATER_RELIABILITY_CURRENT.md

# Oracle updater reliability — current work

## 운영 화면 오류 재신고: usdKrw is not defined

사용자 화면에서 홈 자산 렌더링 중 `usdKrw is not defined`가 발생했다. 마지막 사용자 제공 Docker 증거의 앱 이미지 `3d1e01fe8986`/digest `b3c2b277...`는 `5cf5d46` 기반으로, PR #484 병합 `385e35a` 이전이다. 해당 소스에는 분류·섹터·통화 계산의 usdKrw 선언이 실제로 누락되어 있다. 현재 main에는 PR #484의 세 지역 선언 및 환율 회귀 검사가 있다. 이번 신고 당시 실행 이미지/제공 JS의 최신 값은 아직 확인 전이므로 이전 앱 실행 또는 브라우저 캐시 여부를 추가 확인한다.

검증 범위의 한계: updater CI는 호스트 설치/복구/정리/API를 검증했고 실제 배포 이미지의 홈 화면 렌더링 성공을 보증하지 않았다. Host updater 갱신과 앱 컨테이너 갱신을 명확히 구분하지 않은 운영 안내가 혼선을 만들었다. 새 앱 설치 성공 뒤에도 실행 revision과 전달된 JS가 수정 커밋을 포함하는지 확인해야 한다. Host updater REVISION만으로 화면 수정 배포를 완료 처리하지 않는다.

최종 운영 상태: 사용자가 Host updater `cd12c615` 갱신, 서비스 active, 정리 succeeded, Wealth 이미지 1개·rollback 참조 None을 확인했다. 백업·임시 소스 삭제 명령도 오류 없이 실행했다. [운영 적용 증거](../../OPERATIONS.md)와 [브랜치 정리 결과](../implementation-history/BRANCH_CLEANUP_CURRENT.md)를 현재 상태로 참조한다. 아래 단계별 미완료/미배포 문구는 과거 시점의 기록이다.

최신 정책 변경: [업데이트 후 이미지 1개 보존 및 백업 정리](../../OPERATIONS.md). 사용자 요청에 따라 기존 2개 보존 정책을 변경하는 코드·테스트 수정 중이다. 운영 적용 전이며 백업 삭제도 사용자 실행 전이다. 평소 앱 업데이트는 Wealth 화면에서 수행하되 Host updater 자체 변경은 별도 갱신한다.

## Oracle residual-image follow-up

Operator comparison confirmed the discovery defect: plain `docker image ls --quiet --no-trunc` returned no Wealth IDs; `--all` returned all four Wealth IDs, including residual `3196e4eae9fc` and `cb3d21d74792`. Thus these two images were omitted by discovery, not preserved by the cleanup guards. The `--all` correction is required on the host updater, not only in the app container.

Operator evidence: new image `3d1e01fe8986` and rollback `59a963f00244` are present. Cleanup removed 14 images without errors, but `3196e4eae9fc` and `cb3d21d74792` remain. The supplied `docker ps -a` list shows only Wealth referencing the new image. All remaining Wealth entries are digest-only with no tags. Repository-only image listing was empty, whereas `docker image ls -a --digests --no-trunc` revealed four images.

Discovery used `docker image ls` without `--all`; unlike `image_present`, this did not explicitly enumerate all images. Added `--all` to discovery while retaining exact repository ownership and current/rollback/all-container-reference guards. Added regression checks for the exact discovery command, digest-only images and safe removal. Record per-image UpdateError codes in `skip_reasons` for deletion exceptions. This addresses the observed discovery gap; definitive proof for the two live IDs requires comparing `docker image ls --quiet --no-trunc` against `--all` on the server. Do not call the two images proven protected: the successful cleanup had no skipped entries, consistent with candidates never being discovered.

Changes pending user testing and release. Existing host installation needs the corrected host code before subsequent automatic cleanup includes all images. Do not manually delete the current/rollback images or unrelated repositories.

## Integration completed

PR #485 merged at `363d8d5062ed4f1b9f658dc65da9bded97dff369`. User confirmed ARM64 PR build success. Linux evidence: 284 regression tests and 5 upgrade recovery rehearsals passed on code commit `954a74f`; subsequent pre-merge change `38d8128` was documentation only. Main publish success/digest is a separate user verification gate. Oracle deployment has not been performed. Use the pinned merge commit for the host upgrade instructions in `ORACLE_UPDATER_UPGRADE.md`.

## PR #485 Linux validation evidence

사용자 지침 변경: 이후 CI·이미지 빌드 성공 여부는 사용자가 확인한다. 자동 상태 확인을 중단한다. 현재 Linux 검증 통과 근거는 아래와 같으며 ARM64 결과는 사용자 확인 대기다. PR #485는 Draft/미병합 상태를 유지하고, 사용자 결과 확인 이후 병합을 진행한다. 운영 서버 적용은 수행하지 않았다.

Code commit `954a74f997e9a753e1cc408134440ed48093beab`, Actions run [50658451720](https://github.com/sagesaint84/wealth/actions/runs/50658451720): Linux suite **284 PASS**, including the Unix IPC test that was skipped on Windows. Actual host upgrade script rehearsed under temporary paths/fake systemd: **5 PASS** covering success, backup failure, module-copy failure, service-start failure and active-job rejection. Original host code/REVISION and state/pin/unit preservation are asserted after failures. These are isolated rehearsals, not Oracle production deployment. ARM64 build result remains pending until the run completes; do not merge on Linux tests alone.

Latest operator final run: 235 PASS / 2 FAIL / 46 ERROR / 1 SKIP. Errors traced to pre-HOTFIX-01 baseline `724993d`; fast-forwarded to main `bdef8b1` preserving updater changes, bringing in only the already-merged finance indentation hotfix. Two maintenance failures selected the last cleanup job rather than install ID; corrected explicit identity and verified install state before/after draining cleanup. Added PR Linux test/shell syntax and ARM64 build workflow; local Docker absent and WSL has no listed distro. Linux recovery rehearsal and CI results remain unverified; no merge until evidence passes.

현재 단계별 계획과 완료 조건은 [Oracle 업데이트 안정화 진행계획](../planning-history/ORACLE_UPDATER_PLAN.md)을 따른다. 이 문서의 이전 실행 명령과 상태 설명은 당시 검증 이력이다.

## Active execution policy

### 2~5단계 구현 마감 기록

- 2단계: quoted/unquoted CSS import, 순환·경로·개수 제한, MIME/HTML/압축 크기 검사와 실패 진단 구현. 이전 검증 진단 초기화 포함.
- 3단계: 현재·롤백 이미지 보호, digest-only 탐색, 정리 부분 실패·삭제 후 기록 중단 복구, 검증된 롤백 후 별도 정리, rollback_failed 상태의 정리 차단. 복구 시 롤백이 추가한 정리 작업의 이중 spawn도 방지.
- 4단계: 기존 호스트 갱신 스크립트, 백업 중 오류의 서비스 복원, 교체 실패의 코드·REVISION 복구와 운영 절차 작성.
- 5단계: 서비스 중지·worker lock·기대 이미지·health 검증 후 state/pin을 백업·반영하는 `reconcile.py` 작성. 실패 시 state/pin 복원. 과거 install 성공으로 위장하지 않고 manual_adoption을 별도 기록한다.
- 실행한 확인: 변경 Python 파일 AST PASS, git diff --check PASS. pytest·Linux shell 실행·운영 배포는 수행하지 않았다. 2~5단계의 구현 완료와 검증 완료를 구분한다.
- 다음: 사용자 최종 회귀 결과 → 실패 수정 → Linux IPC/shell/복구 리허설 및 ARM64 근거 → 최신 main 통합 검증 → 승인된 Commit·Push·PR·CI·Merge. 필수 증거 미확보 시 병합하지 않는다.

최종 Windows 회귀 명령:

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
python -m pytest -q tests/test_system_update_health_gzip.py tests/test_system_update_host.py tests/test_system_update_reconcile.py tests/test_system_update_maintenance.py tests/test_system_update_api.py tests/test_system_update_permissions.py tests/test_system_update_releases.py --tb=short -rs --junitxml="$env:TEMP\wealth-updater-final.xml" 2>&1 | Tee-Object "$env:TEMP\wealth-updater-final.log"
```

Linux 환경에서는 같은 Python 회귀와 함께 `bash -n ops/wealth-updater/upgrade-host.sh`, Unix IPC 통합 검사, 격리 환경의 백업·서비스 시작 실패 리허설이 필요하다. 테스트 목적으로 Oracle 운영 서버에 적용하지 않는다.

Latest implementation checkpoint: added unquoted `url(...)` CSS imports, root connection/transfer-size/unsupported-encoding diagnostics and cleared stale verify diagnostics. Added existing-host upgrade script `ops/wealth-updater/upgrade-host.sh` and [host deployment/recovery procedure](../operations-and-ui-history/ORACLE_UPDATER_UPGRADE.md). No tests executed by agent. Still pending: script rollback/restart rehearsal, manual Compose state adoption tooling, Linux IPC/ARM64 verification and final combined regressions. Implementation is not yet declared release complete. Per-step test requests remain suspended.

User correction: complete the remaining updater implementation and host deployment/recovery documentation before requesting tests. Earlier per-step test commands below are historical checkpoints, not current action requests. Then provide one consolidated PowerShell validation command set. The operator runs it; address failures, and commit/push/PR/CI/merge only after the required evidence passes. Do not request repeated whole-suite runs for each implementation step. Existing changes and the independent HOTFIX-02 work remain preserved.

Remaining implementation order: finish static/diagnostic edge cases; review interrupted cleanup and rollback protection races; complete host updater backup/install/restore and manual Compose reconciliation procedure; review full diff and add regression coverage; hand off consolidated tests; resolve failures; integrate latest main safely; commit/push/PR/CI/merge; provide operator deployment instructions. Linux IPC and ARM64 evidence must be distinguished from Windows test results.

Branch: `codex/updater-gzip-cleanup`. Existing uncommitted host changes and gzip regression tests were preserved. HOTFIX-02 remains independently pending; no merge or production deployment was performed.

## Changes reviewed and corrected

- Accept nonempty uncompressed static assets below 1024 bytes, including 574-byte CSS. Require gzip for larger responses under the current transport policy.
- Decode gzip before checking original size. Limit both transferred and decoded data to 8 MB; corrupt gzip fails validation.
- Automatic cleanup now protects both the running image and the recorded last known good rollback image immediately before removal. Previously the auto-cleanup branch protected only the current image and could clear rollback state.
- Always schedule cleanup after successful installation, even when managed history contains no obsolete images, so actual Docker image discovery runs.

## Validation by operator

Tests have not been executed for these changes. Run in PowerShell:

Operator first run: 39 PASS / 3 FAIL / 1 SKIP. The three failures select the last job after installation, which is now a queued auto-cleanup job, rather than the installation ID. The fixture also lacked actual-image discovery. Updated the helper to select the returned installation ID, execute queued cleanup, and added explicit assertions for distinct job IDs, busy locking, successful install preservation and rollback retention. These test changes have not been executed by the agent; operator rerun is required.

Operator second run: **43 PASS / 1 SKIP**. Skip is the Unix-domain IPC integration test, guarded by `socketserver.UnixStreamServer` availability on Windows; Linux validation remains required. Subsequently changed discovery to include digest-only, untagged pulls while filtering repository ownership; added decoded gzip size-limit, discovery without managed history, and cleanup-failure/install-success regression cases. These subsequent changes are pending operator execution.

Operator third run: **46 PASS / 1 SKIP** (Unix IPC). Next changes, pending operator tests: resume interrupted automatic cleanup at worker startup while retaining the successful installation; revalidate current/rollback protection and reconcile images already deleted before the state write. Added restart recovery and delete-before-state-write regression cases. Cleanup failure remains attached to the cleanup job, not the completed installation. Operational deployment, Linux IPC, full failure diagnostics, CSS import validation and verified-rollback cleanup remain pending.

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
python -m pytest -q tests/test_system_update_health_gzip.py tests/test_system_update_host.py --tb=short --junitxml="$env:TEMP\wealth-updater-tests.xml" 2>&1 | Tee-Object "$env:TEMP\wealth-updater-tests.log"
```

Return the log and summary. Known main host-test failures involve `confirm` during queued automatic cleanup; these require job-ID-aware review and must not be hidden by weakening assertions.

## Remaining implementation and release gates

- Add explicit rollback-retention, discovery with empty managed history, and decoded-size-limit regression coverage.
- Check static content type, HTML error bodies, imported CSS paths, and safe per-attempt diagnostics.
- Discover digest-only images, reconcile missing managed entries, and handle cleanup restart/partial failure without rolling back a successful install.
- Verify cleanup after verified rollback and prohibit deletion after failed rollback.
- Preserve IPC authentication, systemd restrictions, state/pin files, other repositories, all container references and permanent data.
- Prepare version-pinned host updater backup/install/restore commands. Updating the app container alone does not replace `/opt/wealth-updater/app/updater/host.py`.
- Resolve HOTFIX-02/main integration independently before selecting a production updater release. No Oracle commands have been run.

## Current progress and next sequence

Operator focused validation: **8 PASS / 43 DESELECTED** for diagnostics, verified/failed rollback and recovery. Deselection was intentional focused execution, not skipped failure concealment.

Next implementation (pending operator validation): reject wrong static MIME types and HTML error bodies; recursively fetch quoted CSS `@import` dependencies with query strings, cycle deduplication, same-origin `/static/*.css` restriction and 128-file cap. Record HTTP status for actual urllib HTTP exceptions and distinguish connection errors. Unquoted CSS import syntax and full root/container diagnostic coverage still need review. Current known stylesheet imports use quoted URLs. No production deployment.

Focused operator command:

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
python -m pytest -q tests/test_system_update_health_gzip.py -k 'css_import or content_type or diagnostic' --tb=short -rs
```

Latest operator validation: **48 PASS / 1 SKIP**. The skip is Linux Unix IPC; Windows cannot validate it. Prior remaining-task bullets describe earlier checkpoints; the table below is the current status.

| Work | State |
| --- | --- |
| Small CSS/gzip boundaries, corruption and decoded-size limit | Operator verified |
| Current/rollback protection, digest-only discovery, partial failure and cleanup restart | Operator verified through the previous 48-test run |
| Detailed diagnostic metadata | Implemented now; pending operator validation |
| Failed-image cleanup after verified rollback; no cleanup after failed rollback | Implemented now; pending operator validation |
| MIME/HTML validation, CSS imports, complete diagnostic reason coverage | Remaining |
| Linux IPC and ARM64 validation | Remaining |
| Host updater backup/install/restore and manual Compose state reconciliation | Remaining |
| Commit/release/Oracle deployment | Not performed |

New diagnostics record fixed local paths, HTTP status, encoding, transferred/decoded size and verification attempt/image-match/restart metadata. Response bodies, credentials and environment variables are excluded. HTTP error-specific reason coverage is not yet complete. Verify diagnostics are persisted on the job in state; they are not added to the public API contract in this change.

Verified rollback now queues a separate durable cleanup job for the failed image, with repository/container/current/rollback guards reused. Rollback failure queues no cleanup. Installation and rollback status are independent from cleanup status. Existing restart tests now select the install by ID because cleanup can be appended during recovery.

Next: operator runs the focused new cases below; fix any failure, finish static dependency/diagnostic coverage, then supply the remaining regression command once before release. Do not repeatedly request the full suite for each small edit.

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
python -m pytest -q tests/test_system_update_health_gzip.py tests/test_system_update_host.py -k 'diagnostic or verified_rollback or failed_rollback or restart_recovers' --tb=short -rs
```


## 원문 UPDATER_CONTAINER_PRESERVATION.md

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


## 원문 RELEASE_BUILD_EFFICIENCY.md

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


## 원문 STALE_ROLLBACK_MAINTENANCE.md

# #189 — 존재하지 않는 rollback 참조의 안전한 해제

이 문서는 rollback 참조 도구의 기술 계약과 과거 감사 기록이다. 최신 앱 운영 상태는 [PROJECT_STATE](../../PROJECT_STATE.md)를 따르며, 과거 수치나 누락 참조를 현재 상태로 재사용하지 않는다.

## 2026-10-28 Issue #189 운영 감사 기록 — 당시 조치 불필요

현재 이미지 EXISTS, worker ACTIVE, ACTIVE_JOBS=0, ROLLBACK_FAILED_JOBS=0, 마지막 install succeeded/confirmed=True, rollback 참조 SET, rollback 이미지 EXISTS, SHA/DIGEST/IMAGE_ID_MATCH=PASS, 현재·rollback 보호 및 다른 컨테이너 사용 0, 디스크 여유 29.75 GiB를 읽기 전용으로 확인했다. 추가 사용자 제공 감사값은 JOB_STAGE_COUNTS={'succeeded': 5}, CURRENT_IN_MANAGED=True다.

HOST_MAINTENANCE_NEEDED=NO. 호스트 maintenance 모듈 미설치 상태이며 CLI dry-run/apply, 코드 교체, state 직접 편집, worker 재시작, Docker 이미지 조작을 하지 않았다. 현재 실제 존재하는 정상 rollback 참조는 해제하지 않는다. 과거 누락된 v2.1.5 이미지 참조를 현재 대상으로 재사용하지 않는다. Issue 종료는 현 상태 감사 및 조치 불필요에 근거하며, 과거 누락 원인이나 maintenance 적용 성공을 새로 주장하지 않는다.

## 2026-10-28 — v2.1.7 통합 후보 최종 정리 / 운영 미배포

- **APP_VERSION=2.1.7 릴리스 후보**, [PR #192](https://github.com/sagesaint84/wealth/pull/192)는 **Draft / 미병합**이다. 원래 통합 커밋 `f19ab03c7b07dbeaaa7608e2cef40687d5ebfc49`의 27개 변경 파일을 유지한다. 원본 #190의 코드 `fd8b7045`·문서 `d8d8434` 및 #191 `3897f0b`의 기술 계약과 검증 이력을 보존한다. 정적 자산 revision `2.1.7-cnn1` 및 기능 코드는 이번 정리에서 변경하지 않는다.
- **Windows 통합 근거:** Unit **369 PASS / 예상 Unix IPC SKIP 1**, Chromium **132 PASS**. DAY 전체 모듈 **38 PASS**. 기존 Starlette 경고 1건. 이는 이미 완료된 검증이며 이번 정리 후 전체 통합 검증을 반복했다는 뜻이 아니다.
- **진단 커밋 `20b6c3565f8d75bb0d3ed83a18682323042bc108`의 Linux CI:** 전체 워크플로 **4/4 SUCCESS**, Static transport **567 PASS / SKIP 0**, DAY **38 PASS**, CNN Chromium **15 PASS**, Toss **AMD64 / ARM64 PASS**, System update **synthetic IPC / isolated Docker PASS**, IPO schedule **PASS**. [Static transport 실행 40555628384](https://github.com/sagesaint84/wealth/actions/runs/40555628384). Windows 및 Linux 결과는 사용자 확인 근거다.
- **이전 Linux DAY 실패 ROOT_CAUSE=UNCONFIRMED.** 위 Linux 성공은 임시 진단 코드가 포함된 커밋의 결과다. 이번에는 DAY 테스트만 원래 통합 커밋과 동일한 blob으로 복원하여 instrumentation을 제거한다. 진단 커밋은 Git 이력에 보존한다. 정리가 원인 해결 또는 단순 flaky 판정의 근거는 아니다. **진단 제거 이후 새 HEAD CI=NOT_RUN**이며 위 PASS를 승계하지 않는다. 정리 후 로컬 집중 검증 결과는 별도 실행 기록으로 구분한다.
- **Oracle 읽기 전용 사전검사=PASS (사용자 제공):** 운영 **v2.1.6 유지**, 실행 이미지 SHA/digest 일치, Running=true / RestartCount=0, HTTP **307**, 여유 공간 **33G**. updater **active/running**, 진행 중 job **0**, rollback_failed job **0**, 마지막 설치 **succeeded/confirmed**. 오래된 rollback 참조가 남아 있고 해당 이미지는 **MISSING**이다. 참조를 해제하거나 이미지를 다시 받지 않았다.
- **CNN outbound:** Oracle에서 relay **HTTP 200 / 구조·신선도 PASS**. 이 사전검사는 v2.1.7 앱의 운영 설치·화면 수락을 의미하지 않는다. 오류·만료 시 숫자 숨김과 개인용 비공식 중계 표기를 유지한다.
- **운영 게이트:** HOST_MAINTENANCE=NOT_RUN, Git 태그=**NOT_CREATED**, main 병합=**NOT_RUN**, GHCR v2.1.7=**NOT_RELEASED**, Oracle v2.1.7=**NOT_DEPLOYED**. 앱 이미지 배포와 `/opt/wealth-updater` 호스트 코드 갱신은 별도 승인·검증 대상이다. 컨테이너/worker/systemd/state/Compose/pin/IPC key/금융·Toss 데이터/이미지는 이번 정리에서 변경하지 않는다. 원본 PR #190/#191은 보존한다.

아래 기존 후보 작성·버전별 검증/배포 상태 문구는 **당시 이력**이며, 현재 상태는 위 기록을 우선한다. 기존 기술 계약과 승인 후 적용·복구 절차는 계속 유효하다.

## 2026-10-28 — v2.1.7 저장소 통합 후보 / 호스트 미적용

- 원본 #190의 코드 `fd8b7045d267d9ffbad4cf77518f5f780575c0c7`·문서 `d8d8434cb63ed6a121b14e299bc7dd16727abbe6`를 #191 CNN 커밋 `3897f0bea3806732553eaf01da16b0c961f23363`과 함께 새 `codex/v217-release-integration`에 커밋 없이 통합했다. 기준 main/커밋 HEAD는 `bfdc874ec9f4e802604d452dcc5368d4348edc0e`다. APP_VERSION=2.1.7 후보이며 현재 운영은 v2.1.6이다.
- #190 Windows **256 PASS/1 SKIP/1 warning**, 유지보수 64건, Linux synthetic-web-and-ipc **304 PASS**·isolated-docker-compose **2 PASS**·정적 검토 PASS는 원본 검증 근거로 유지한다. #191 Windows 96 unit/66 Chromium PASS 및 원본 HEAD CI 전체 SUCCESS도 사용자 제공 근거다. **새 통합 후보 테스트/CI는 NOT_RUN**이며 별도 사용자 재검증을 기다린다.
- root/서비스 정지/배타 잠금/이미지·설치 이력 감사/atomic 백업·복원 및 정상 자동 rollback 계약은 변경하지 않았다. 소스 통합은 Oracle `/opt/wealth-updater` 갱신이나 운영 rollback 참조 해제를 실행했다는 뜻이 아니다.
- HOST_CODE_APPLY=NOT_RUN, USER_OPERATION_APPROVAL=NOT_RUN, ORACLE_APPLY=NOT_RUN, WORKER_RESTART=NOT_RUN, GHCR_PUBLISH=NOT_RUN, MERGE=HOLD. 승인 전 worker 재설치·교체·재시작/systemd/state/Compose/pin/IPC key 변경·이미지 정리는 금지한다.
- 원본 #190/#191 Draft와 worktree를 보존한다. 실제 릴리스 및 호스트 적용은 사용자 승인 이후 별도 단계다. 현재 운영 v2.1.6 고정 이미지를 유지한다.

이하 PR #190 단독 개발·검증·운영 전략은 **당시 이력 및 승인 후 절차**로 보존한다. 현재 통합 후보 상태는 위 항목을 우선한다.

## 상태와 정책 (2026-10-27)

v2.1.6 운영·사용자 수락 PASS와 8.08 GiB 확보는 사용자 제공 사실이다. 현재 불필요한 이미지 0개이며, 삭제된 v2.1.5 이미지의 rollback 참조만 남아 있다. **그 이미지로의 자동 복구는 이미 불가능하다.** 참조를 지운다고 이미지나 저장공간이 추가 삭제되지는 않는다. v2.1.5를 재다운로드하거나 보존용 이미지를 새로 만들지 않는다.

서버 용량 우선 정책은 존재하는 현재/정상 롤백 이미지의 자동 삭제 허가가 아니다. 이번 도구는 **이미 없는 특정 참조만** 해제한다. 존재하는 롤백 이미지는 거부하며 기존 설치 중 자동 rollback, 이미지 정리 보호 정책을 유지한다. 향후 장기 보존 해제 정책은 별도 승인·테스트가 필요하다. 전역 prune, 강제 삭제 및 금융/Toss/볼륨 정리는 이 절차에 없다.

개발 기준 main: `bfdc874ec9f4e802604d452dcc5368d4348edc0e`, APP_VERSION=2.1.6 유지. 운영 실행 SHA/digest/image ID는 적용 시 실제 읽기 전용 감사로 확인한다. 이 문서의 알려진 SHA만으로 현재 운영을 추정하지 않는다.

## 구현 경계

- `python3 -m app.updater.maintenance`: root 전용 **오프라인** CLI. 브라우저/API/IPC 메서드 추가 없음. worker 서비스가 정확히 inactive이고 기존 worker.lock을 배타적으로 획득해야 한다. active/failed/unknown 서비스, 잠금 실패, active/rollback_failed/알 수 없는 작업은 거부한다.
- root 소유 비공개 state 경로, 정확한 current/rollback SHA·digest·image ID·마지막 install job ID를 요구한다. 마지막 install succeeded+confirmed, baseline rollback 일치, managed 기록, 현재 정상 실행·재시작 0·Compose/mounts/다른 컨테이너도 확인한다. 다른 컨테이너는 중지된 것까지 검사한다.
- Docker image inspect의 정확한 `No such image` 응답만 부재 증거다. Docker 연결/권한/시간 초과/기타 오류를 부재로 해석하지 않는다. 실제 이미지가 존재하면 거부한다.
- Engine의 기본 자동 복구 동작은 유지한다. 이 오프라인 CLI만 `recover=False`로 읽어서 감사 중 자동 replace/rollback을 실행하지 않는다. 기존 `--recover-failed` 경로 불변.
- apply 전 원본 state 바이트를 root-only `rollback-retire-<uuid>.json`에 atomic/fsync 백업하고 동일 감사와 파일 바이트를 재확인한다. `state.rollback=None` 한 필드만 바꾸고 기존 Engine.save()를 호출한다. jobs/managed/nonces/기타 필드, pin/IPC/Compose, 데이터/Toss, 이미지/컨테이너/볼륨은 변경하지 않는다.
- apply 실패 시 원본 바이트를 atomic 복원한다. 복원 자체가 실패하면 `MAINTENANCE_RESTORE_REQUIRED`로 중단하며 백업을 보존한다. 성공 후에도 백업은 승인된 감사 자료로 보존한다(이미지 백업이 아니며 작은 JSON 파일이다).

## 승인 후에만 사용할 운영 절차 — 이번 코딩 작업에서는 NOT_RUN

현재 운영 승인 전이므로 아래 서비스 중지·CLI 적용·다시 시작을 실행하지 않는다. 코드 HEAD `fd8b7045d267d9ffbad4cf77518f5f780575c0c7`의 Linux CI·Windows 검증 결과는 아래에 기록했다. 운영 적용에 대한 명시적 사용자 승인은 아직 NOT_RUN이다. host 코드 설치/업그레이드 자체도 별도 승인 대상이며 앱 이미지만 바꿔서는 이미 설치된 worker 코드가 갱신되지 않는다. 기존 설치기를 무작정 재실행하지 않는다.

1. 승인된 코드/호스트 런타임 경로와 파일 해시를 확인하고 기존 호스트 코드 복구본을 준비한다. 기존 서비스 정의·IPC key·Compose·pin·금융/Toss 경로를 덮어쓰지 않는다. worker 설치/재시작은 이 PR의 자동 동작이 아니다.
2. 읽기 전용으로 `docker inspect wealth`, 현재 image inspect, `docker ps -a`, updater status와 root state의 설치 기록을 대조한다. 토큰·환경·전체 state를 터미널/채팅에 출력하지 않는다. 아래 기대값 7개만 기록한다. 작업 중/rollback_failed이면 중단한다.
3. 승인된 유지보수 창에서 root가 `systemctl stop wealth-updater.service`를 실행하고 `systemctl is-active wealth-updater.service`의 inactive를 확인한다. Wealth 앱과 다른 컨테이너는 계속 실행한다. CLI는 스스로 서비스를 중지하거나 시작하지 않는다.
4. `/opt/wealth-updater`에서 다음 argv로 **dry-run**한다. 모든 값은 2단계 실제 감사값으로 바꾼다. 토큰/PAT 인자는 없다.

```sh
cd /opt/wealth-updater
/usr/bin/python3 -m app.updater.maintenance \
  --expect-current-sha '<CURRENT_SHA_40_HEX>' \
  --expect-current-digest 'sha256:<CURRENT_DIGEST_64_HEX>' \
  --expect-current-image-id 'sha256:<CURRENT_IMAGE_ID_64_HEX>' \
  --expect-rollback-sha '<MISSING_ROLLBACK_SHA_40_HEX>' \
  --expect-rollback-digest 'sha256:<MISSING_ROLLBACK_DIGEST_64_HEX>' \
  --expect-rollback-image-id 'sha256:<MISSING_ROLLBACK_IMAGE_ID_64_HEX>' \
  --expect-install-job '<LAST_CONFIRMED_INSTALL_JOB_ID_32_HEX>'
```

5. `action=dry-run`, `changed=false`, `rollback_image_exists=false`, `automatic_rollback_available=false`가 맞을 때에만 **동일 argv**에 `--apply --confirm-forget-missing-rollback`을 추가한다. 두 플래그가 모두 있어야 실제 저장한다. 대상이 바뀌면 이전 dry-run 결과를 재사용하지 않는다. 성공 결과는 `action=retired`, `changed=true`와 백업 경로다.
6. 읽기 전용으로 current 이미지 SHA/digest/ID·마운트·Compose·다른 컨테이너 전후 동일, state의 rollback만 null, 나머지 jobs/managed/nonces 동일, pin/IPC key 동일을 확인한다. state.json을 직접 편집하지 않는다. 이미지는 한 개도 새로 받거나 지우지 않는다.
7. 성공·사후 확인 후에만 운영자가 승인된 절차로 기존 worker를 시작한다. updater status의 rollback=null과 현재 정상 상태, 앱 UI에서 과거 이미지 rollback이 더 이상 제공되는 것처럼 보이지 않는지 확인한다. 현재 앱 health/이미지/마운트 및 다른 컨테이너 재확인. 이후 정상 update는 새로운 current baseline을 rollback 후보로 다시 기록한다.

## 실패·복구

- 감사/서비스/잠금/기대값 실패: 원인 조사 후 중단. state 수정·이미지 다운로드·Docker 변경을 시도하지 않는다. active/rollback_failed 작업은 이 도구로 해결하지 않는다. 기존 복구 정책/운영자 판단 대상이다.
- `MAINTENANCE_ABORTED_STATE_RESTORED`: 원본 state 바이트 자동 복원 완료다. 백업과 현재 state의 해시 및 current 이미지 불변을 root 읽기 전용으로 확인하고 추가 적용을 보류한다. 실패 원인 확인 전 worker를 시작하지 않는다.
- `MAINTENANCE_RESTORE_REQUIRED`: worker를 중지한 채 백업과 현재 파일을 보존하고 별도 복구 승인을 요청한다. 자동 복원 성공으로 취급하지 않는다. 백업은 참조 기록일 뿐 삭제된 이미지를 되살리지 않는다. `cp`/텍스트 편집으로 운영 state를 덮어쓰거나 `--recover-failed`를 임의 실행하지 않는다. 원인·파일 상태를 확인한 승인된 복구 코드/절차가 필요하다.
- 유지보수 성공을 되돌리기 위해 존재하지 않는 이미지 참조를 재등록할 필요는 없다. 운영 앱 롤백이 실제 필요하면 사용자가 별도 승인한 검증된 이미지/배포 절차를 사용한다. 이번 기능은 이미지 복구 도구가 아니다.

## PR·검증 결과와 운영 미적용 상태

- [Draft PR #190](https://github.com/sagesaint84/wealth/pull/190), branch `codex/issue189-stale-rollback`.
- 검증된 코드 commit/HEAD: `fd8b7045d267d9ffbad4cf77518f5f780575c0c7`. 단일 코드 커밋은 origin에 push 완료했다. 이 문서 후속 커밋은 코드·테스트·워크플로를 변경하지 않는다.
- 사용자 제공 최종 GitHub CI 결과: Linux `synthetic-web-and-ipc` **304 PASS**, Linux `isolated-docker-compose` **2 PASS** (위 코드 HEAD 기준).
- 사용자 Windows PowerShell 결과: **256 PASS / 1 SKIP / 1 warning**, `MAINTENANCE_CASES=64`. Windows Unix IPC skip은 예상 결과이며 Linux IPC는 위 CI에서 검증됐다. 경고는 기존 Starlette 경고다.
- 정적 코드 검토 PASS. synthetic 상태 보존·이미지 부재/존재·컨테이너 참조·잠금·atomic 백업/복원·CLI·다음 업데이트 및 자동 rollback 테스트를 안전성 workflow에 등록했다.
- Codex는 이번 후속 정리에서 pytest/Chromium/전체 회귀를 재실행하지 않았다. 위 PASS는 사용자 제공 결과이며 운영 state를 바꿨다는 의미가 아니다. 문서 변경 후 새 PR HEAD의 CI는 별도로 확인해야 하며 과거 HEAD의 결과를 새 HEAD 결과로 표시하지 않는다.

CODE_STATUS=COMMITTED_PUSHED, CODE_HEAD_CI=PASS_BY_USER_REPORT, DOC_HEAD_CI=PENDING, DRAFT_PR=190, USER_OPERATION_APPROVAL=NOT_RUN, MERGE_GATE=HOLD, ORACLE_APPLY=NOT_RUN, WORKER_RESTART=NOT_RUN.

## 같은 v2.1.6의 불필요한 앱 재배포를 피하는 전략

정적 분석 대상은 `.github/workflows/docker-publish.yml`이다. `push.branches: [main]`에 paths 필터나 앱 버전 조건이 없고 `push: true`, `platforms: linux/amd64,linux/arm64`다. 따라서 문서/호스트 도구만 바뀌어도 **main에 push하면 GHCR 발행 작업이 실행**되며, 성공 시 `latest`와 짧은 SHA 태그를 게시한다. APP_VERSION=2.1.6 유지는 발행 억제 조건이 아니다. 현재 feature 브랜치 문서 push는 이 main 발행 트리거에 해당하지 않는다.

GHCR 발행과 Oracle 배포는 별개다. 발행된 이미지를 Oracle이 다운로드/실행하지 않으면 현재 앱 이미지와 로컬 디스크 사용은 바뀌지 않는다. 다만 기존 verifier는 최신 main SHA의 성공한 발행을 요구하고, 업데이트 유무는 버전 문자열 대신 SHA/digest 차이로 판단한다. 같은 2.1.6이라도 새 main 이미지가 업데이트로 표시될 수 있으므로 버전 표시만 보고 설치하면 안 된다.

**현재 권장:** PR #190을 Draft·미병합으로 유지하고 현재 정상 v2.1.6 고정 digest/image ID를 그대로 운영한다. `latest` pull·동일 버전 원클릭 설치·앱 컨테이너 재생성을 하지 않는다. 유지보수 도구를 긴급히 적용할 필요가 없다면 다음 실제 앱 릴리스의 버전·범위·CI를 승인할 때 함께 반영한다. 이번 문서 작업에서 다음 버전을 정하거나 올리지 않는다.

유지보수가 먼저 필요하면 별도 운영 승인 후 **검증된 코드 커밋에 고정한 최소 호스트 파일**(`maintenance.py` 및 호환 `host.py`)의 해시·복구본·Linux 호환성을 확인하여 호스트 도구만 적용하는 계획을 검토한다. 앱 이미지 설치를 대신 요구하지 않으며, 서비스 중지/재시작 및 state 변경에는 별도의 사용자 승인이 필요하다. 이는 현재 실행 허가가 아니다.

추후 이 PR을 독립적으로 main에 병합하기로 승인하면 현행 워크플로상 동일 버전 GHCR 이미지가 발행될 수 있음을 수용하되, 그 이유만으로 운영 앱을 재배포하지 않는다. 기존 고정 digest를 계속 사용하고 다음 실제 앱 릴리스에서만 승인된 새 digest를 설치한다. 병합·발행 완료를 Oracle 적용 완료로 기록하지 않는다.

발행 자체도 건너뛰어야 한다면 단순 paths 필터 또는 `[skip ci]`를 즉시 적용하지 않는다. 최신 main SHA의 발행 증거를 요구하는 `ReleaseVerifier._latest()`와 맞지 않아 `BUILD_NOT_READY` 등 업데이트 확인 실패를 만들 수 있다. 별도 설계·승인 범위는 발행 트리거/릴리스 자격 정책, verifier의 신뢰할 수 있는 릴리스 선택, 관련 합성 테스트·운영 문서다. 이번 PR에서는 배포 워크플로·verifier·버전 정책을 변경하지 않는다.
