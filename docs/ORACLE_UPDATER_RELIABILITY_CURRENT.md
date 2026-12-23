# Oracle updater reliability — current work

## 운영 화면 오류 재신고: usdKrw is not defined

사용자 화면에서 홈 자산 렌더링 중 `usdKrw is not defined`가 발생했다. 마지막 사용자 제공 Docker 증거의 앱 이미지 `3d1e01fe8986`/digest `b3c2b277...`는 `5cf5d46` 기반으로, PR #484 병합 `385e35a` 이전이다. 해당 소스에는 분류·섹터·통화 계산의 usdKrw 선언이 실제로 누락되어 있다. 현재 main에는 PR #484의 세 지역 선언 및 환율 회귀 검사가 있다. 이번 신고 당시 실행 이미지/제공 JS의 최신 값은 아직 확인 전이므로 이전 앱 실행 또는 브라우저 캐시 여부를 추가 확인한다.

검증 범위의 한계: updater CI는 호스트 설치/복구/정리/API를 검증했고 실제 배포 이미지의 홈 화면 렌더링 성공을 보증하지 않았다. Host updater 갱신과 앱 컨테이너 갱신을 명확히 구분하지 않은 운영 안내가 혼선을 만들었다. 새 앱 설치 성공 뒤에도 실행 revision과 전달된 JS가 수정 커밋을 포함하는지 확인해야 한다. Host updater REVISION만으로 화면 수정 배포를 완료 처리하지 않는다.

최종 운영 상태: 사용자가 Host updater `cd12c615` 갱신, 서비스 active, 정리 succeeded, Wealth 이미지 1개·rollback 참조 None을 확인했다. 백업·임시 소스 삭제 명령도 오류 없이 실행했다. [운영 적용 증거](ORACLE_SINGLE_IMAGE_POLICY.md)와 [브랜치 정리 결과](archive/implementation-history/BRANCH_CLEANUP_CURRENT.md)를 현재 상태로 참조한다. 아래 단계별 미완료/미배포 문구는 과거 시점의 기록이다.

최신 정책 변경: [업데이트 후 이미지 1개 보존 및 백업 정리](ORACLE_SINGLE_IMAGE_POLICY.md). 사용자 요청에 따라 기존 2개 보존 정책을 변경하는 코드·테스트 수정 중이다. 운영 적용 전이며 백업 삭제도 사용자 실행 전이다. 평소 앱 업데이트는 Wealth 화면에서 수행하되 Host updater 자체 변경은 별도 갱신한다.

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

현재 단계별 계획과 완료 조건은 [Oracle 업데이트 안정화 진행계획](archive/planning-history/ORACLE_UPDATER_PLAN.md)을 따른다. 이 문서의 이전 실행 명령과 상태 설명은 당시 검증 이력이다.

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

Latest implementation checkpoint: added unquoted `url(...)` CSS imports, root connection/transfer-size/unsupported-encoding diagnostics and cleared stale verify diagnostics. Added existing-host upgrade script `ops/wealth-updater/upgrade-host.sh` and [host deployment/recovery procedure](ORACLE_UPDATER_UPGRADE.md). No tests executed by agent. Still pending: script rollback/restart rehearsal, manual Compose state adoption tooling, Linux IPC/ARM64 verification and final combined regressions. Implementation is not yet declared release complete. Per-step test requests remain suspended.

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
