# 브랜치 정리 결과

## 최신 정리 결과

PR #492 구현 a168dba의 main 포함 확인 후 codex/modularization-m115-m129 로컬·원격 브랜치 삭제 완료. 현재 main만 남는다. detached worktree는 보존했다. 현재 상태는 [PROJECT_STATE](../../PROJECT_STATE.md), 다음 단계는 [M130~M144](../planning-history/POST_M129_MODULARIZATION_PLAN.md)를 따른다. 아래 Oracle/이전 PR 미병합 문구는 당시 이력이다.


## 최신 상태 — Oracle 이미지 1개 정책 적용 후

- PR #484, #486, #487 모두 main에 반영되었다.
- `codex/hotfix-screen-regressions`, `codex/updater-discover-all`은 이전 정리에서 삭제했다.
- 이번에는 `codex/updater-single-image`의 main 포함을 merge-base로 확인하고 로컬·원격 브랜치를 일반 삭제했다.
- 남은 로컬·원격 작업 브랜치는 없고 `main`만 유지한다(`origin/HEAD`는 main 별칭).
- 작업 전 main은 clean이었다. detached worktree 폴더·파일은 삭제하거나 수정하지 않았다.
- Oracle 운영 결과는 [이미지 1개 보존 정책](../../ORACLE_SINGLE_IMAGE_POLICY.md)의 적용 완료 기록을 따른다. 아래 내용은 이전 정리 시점의 이력이다.

기준 원격 main: `5cf5d4619c9cc3e86f9d9a64d2402b3dafc2ea0c`.

사용자 요청에 따라 CI/빌드 성공 여부의 자동 확인은 중단하고 사용자 결과 확인을 기다린다. PR #486은 미병합 상태다.

## 삭제 완료

| 브랜치 | 범위 | 근거 |
| --- | --- | --- |
| `codex/modularization-100-114` | 로컬·원격 | main의 조상으로 완전 병합됨 |
| `codex/updater-gzip-cleanup` | 로컬·원격 | PR #485 병합 및 후속 문서 커밋 `5cf5d46`까지 main에 포함 |
| `codex/hotfix-web-finance-syntax` | 로컬 | PR #483 병합. 원격은 이미 삭제돼 prune됨 |

updater 로컬 브랜치는 원격 추적 브랜치보다 문서 커밋이 앞서 일반 삭제가 처음 거절됐다. main에 포함된 것을 merge-base로 확인하고 추적 대상을 main으로 변경해 일반 삭제했다. 강제 삭제하지 않았다.

## 보존할 진행 작업

| 브랜치 | 상태·다음 조치 |
| --- | --- |
| `codex/hotfix-screen-regressions` | PR #484, main에 없는 화면 수정·테스트·문서 6개 커밋. 검증 후 병합 판단 |
| `codex/updater-discover-all` | PR #486, Oracle에서 확인된 `--all` 누락 수정. 사용자 CI 결과 확인 후 병합 판단 |
| `main` | 기본 브랜치이므로 보존. 로컬 포인터는 이전 커밋이며 현재 작업·병합 판단은 origin/main 기준 |

worktree 폴더와 detached 작업본은 삭제하지 않았다. 문법 수정 worktree는 clean 확인 후 동일 커밋에서 detached로 전환하여 브랜치만 정리했다. 다른 worktree의 미커밋 파일은 변경하지 않았다.

## Oracle 후속 작업

PR #486 검증·병합 이후 고정된 새 커밋으로 Host updater를 갱신한다. 다음 정상 앱 업데이트의 자동 정리에서 `--all` 탐색이 적용된다. 현재 이미지·직전 정상 롤백 이미지와 다른 컨테이너 참조는 보호한다. 즉시 별도 정리를 수행하려면 보호 조건을 재검증하는 운영 절차를 먼저 준비한다. 기존 설치 소스/백업을 무조건 삭제하지 않는다.
