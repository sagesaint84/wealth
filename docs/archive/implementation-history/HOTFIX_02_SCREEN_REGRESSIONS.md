# HOTFIX-02 — 화면 회귀 확인

> **보존 이력/당시 설계**: 문서의 후보·실패·대기 표시는 작성 당시 상태다. 현재 완료/남은 작업은 [PROJECT_STATE](../../PROJECT_STATE.md), [M130~M144](../planning-history/POST_M129_MODULARIZATION_PLAN.md)를 따른다. 기술 근거·링크 보존을 위해 기존 경로를 유지한다.


## 기준과 범위

- 기준 커밋: `bdef8b1e7f1da0f307a5f8177aad20a6e2fc1cf9` (`origin/main`, HOTFIX-01 병합 후)
- 작업 브랜치: `codex/hotfix-screen-regressions`
- 업데이터 작업 트리는 별도 경로로 유지했으며 이 작업에서 수정하지 않았다.
- 100~114단계 기록에는 화면 검사 56건의 총계만 있고 test node ID와 원본 실행 로그는 보존되어 있지 않다. 따라서 과거 56건 전부를 동일한 테스트 묶음으로 재실행했다고 주장하지 않는다.

## 확인한 원인과 수정

### 실제 화면 오류

홈 대시보드의 소유자별 분류, 섹터, 통화 요약 계산기가 `fxRates` 인자를 받으면서도 정의되지 않은 `usdKrw` 변수를 사용했다. USD 보유 자산이 있는 화면에서 `ReferenceError`가 나고 요약 렌더링이 중단되는 것을 브라우저에서 재현했다.

`wealth-dashboard-owner-model.js`에 환율 읽기·검증 함수를 두고 세 계산 경로가 전달된 환율을 사용하게 했다. 올바른 양수 환율을 우선 적용하고 누락·잘못된 값은 기존 1,385 KRW/USD 대체값을 유지한다. 새 Node 테스트가 USD 환산 및 대체값을 확인한다.

### 오래된 테스트 계약

`test_layout_contract.py`는 모듈 분리 전 파일 소유권, 이전 DOM 중첩, 과거 정적 자산 버전과 기존 요약 문구를 기대했다. 현재 UI 동작은 유지하면서 테스트를 실제 모듈 위치와 현재 접근성·상호작용 계약을 확인하도록 고쳤다. `test_v2_ui_cleanup.py`도 보험 수익 계산의 현재 controller/model 경계를 확인하도록 바꿨다. 테스트 삭제나 skip/xfail 추가는 없다.

## 검증 결과

| 검사 | 결과 |
| --- | --- |
| `python -m compileall -q app` | PASS |
| `WEALTH_ENV=test`, `PYTHONPATH=.;tests` 앱 import | PASS |
| pytest 전체 수집 | 5,284개 수집, 1개 오류 (필수 `exchange_calendars` 미설치) |
| 의존성 설치 후 전체 수집 | 5,284개 수집, PASS |
| `app/static/*.js` Node 구문 검사 | 173개 파일 PASS |
| 직접 관련 Python 회귀 묶음 | 48 PASS, 하위 검사 28 PASS |
| `test_home_three_tabs_chrome.py` | 9 PASS |
| `test_home_initial_html_chrome.py` | 11 PASS |
| 전체 pytest (`python -m pytest -q --tb=short`) | 4,915 PASS, 345 FAIL, 15 ERROR, 11 SKIP, 942 하위 검사 PASS, 3,220.91초 |

전체 수집 최초 실패 원인은 현재 Python 환경의 `exchange_calendars` 누락이었다. `requirements.txt`에 지정된 `exchange-calendars>=4.13.2,<5`를 설치한 뒤 수집은 통과했다. 전체 테스트는 통과하지 않았다.

## 남은 병합 차단

- 전체 pytest 실패 345건과 setup 오류 15건이 남았다. setup 오류는 `tests/test_ipo_no_kis.py`가 현재 `refresh_adapter`에 없는 `_targeted_dart_enrichment`를 patch 대상으로 지정한 fixture 오류다. 실패 목록에는 계정 import·업데이터·세션·startup performance·Chrome UI 계약 테스트가 포함되어 있다.
- 이 전체 실패가 본 변경과 독립적으로 발생한다고 검증되지는 않았다. 최신 main에서 동일 실패 묶음을 재실행해 원본 실패와 대조해야 한다.
- 전체 실패 목록을 최신 main에서도 동일 명령으로 실행해 node ID와 원인을 대조하지 못했다. 56건의 과거 node ID도 기록에 없다. 따라서 신규 회귀가 0건이라고 결론 내릴 근거가 없으며 전체 실패를 기존 실패로 간주하지 않는다.
- 병합 전에 전체 실패를 main 기준과 비교하고, 이번 수정으로 생긴 실패가 없음을 확인해야 한다. 전체 실패 건수만으로 해당 기준을 대신하지 않는다.
- 화면 레이아웃 변경은 없으므로 PNG 목업은 추가하지 않았다.

이 검증 상태에서는 main 병합을 진행하지 않는다. 운영 서버 배포도 수행하지 않았다.

## HOTFIX-02-B 기준 비교 (2026-12-20)

동일 Windows 호스트에서 `bdef8b1` 기준 worktree와 `b6bee15` 후보 worktree를 사용했다. Python 3.14.2, Node 24.19.0, `WEALTH_ENV=test`, `PYTHONPATH=.;tests`를 적용했다. 테스트 안전 정책은 외부 네트워크 연결을 차단한다. 업데이터 worktree와 운영 DB에는 접근하지 않았다.

| 검사 | 기준 main | 후보 PR #484 |
| --- | --- | --- |
| Python compileall / 앱 import | PASS / PASS | PASS / PASS |
| pytest 수집 | 5,283 | 5,284 (신규 환율 테스트 1개) |
| JS 구문 검사 | 173개 PASS | 173개 PASS |
| 레이아웃 및 v2 화면 계약 | 14 PASS, 12 FAIL, 하위 17 PASS | 26 PASS, 하위 21 PASS |
| IPO fixture setup 오류 | 15 ERROR 재현 | 전체 실행에서 15 ERROR |

기준 main 전체 pytest는 후보 결과와 같은 명령으로 시작하고 JUnit XML에 중간 결과를 기록했다. 브라우저 구간이 약 6분 동안 630개까지 진행되어 이 실행은 중단했다. 중간 XML에는 18 FAIL, 1 ERROR, 3 SKIP이 기록됐다. 이 값은 전체 결과가 아니므로 후보 전체 결과와 비교하지 않는다. 기준 전체 결과와 동일 node ID의 실패 이유 대조가 아직 없어 신규 회귀 0건을 입증하지 못했다.

원본 56건의 node ID는 과거 기록에서 복원할 수 없다. 현재 확인된 12개 기준 실패는 낡은 화면 계약 검사이며 후보에서 통과했다. IPO의 15개 setup 오류는 양쪽 모두 현재 `refresh_adapter`에 없는 `_targeted_dart_enrichment` patch 대상 때문에 발생한다.

**병합 결정: 보류.** 전체 결과의 동일 환경 비교와 실패 원인 대조가 끝나기 전에는 PR #484를 main에 병합하지 않는다.

## HOTFIX-02-C 실패 ID 선택 비교 (2026-12-20)

후보 전체 실행 직후 남은 `.pytest_cache/v/cache/lastfailed`에는 359개 ID가 있었다. 하나는 당시 조사용 임시 `test_home_three_tabs_debug.py`로 현재 수집되지 않는다. `--lf --collect-only`로 기준과 후보 모두 **358개 동일 ID**를 수집했다. 이전 후보 전체 실행의 345 FAIL + 15 ERROR = 360개와 2개 차이는 이후 개별 재실행으로 cache가 갱신된 결과다. 원본 전체 JUnit XML은 없어서 두 ID를 복원할 수 없다.

Windows 명령 길이 제한 때문에 선택 ID를 pytest cache에 기록하고 `--lf`로 실행했다. 외부 연결 차단을 포함한 `tests/conftest.py`의 안전 정책과 `WEALTH_ENV=test`, `PYTHONPATH=.;tests`, Python 3.14.2, Node 24.19.0을 양쪽에 적용했다.

358개 일괄 실행은 Chrome 구간에서 약 7분 동안 37개를 실행한 뒤 중단했고 부분 XML을 보존했다. 이후 `_chrome.py` 153개와 `test_startup_performance_p0.py` 43개를 분리하여 나머지 **162개 동일 ID**를 양쪽에서 완료했다. 기준과 후보 모두 147 FAIL, 15 ERROR, 하위 검사 11 PASS였다. 162개 모두 실패/오류 종류가 같고 baseline PASS → candidate FAIL/ERROR는 0개다. 실패 문구의 차이는 worktree 경로·임시 파일명·메모리 주소 및 브라우저 실행 시각을 포함하며, 핵심 원인은 같았다. 예를 들어 service worker 계약은 양쪽 모두 현재 cache 버전과 과거 기대 버전이 달랐고, IPO fixture 15개는 양쪽 모두 존재하지 않는 `_targeted_dart_enrichment` patch 대상에서 setup 오류가 났다.

| 비교 범위 | 결과 |
| --- | --- |
| 후보 전체 실패/오류 | 360개 (이전 전체 실행 기록) |
| cache에서 복원된 현재 수집 ID | 358개 |
| baseline에서 선택 재실행 완료 | 162개 |
| 동일 실패/오류 종류와 원인 | 162개 |
| baseline PASS, candidate FAIL/ERROR | 0개 (검증된 162개 내) |
| 실패 원인 변경 | 0개 (검증된 162개 내) |
| 비교 미완료 | 198개: Chrome 153, startup performance 43, cache에서 손실된 2개 |

홈 Chrome 핵심 20개와 환율 모델 직접 회귀는 후보에서 통과했다. **PR #484 병합은 보류한다.** 미검증 198개에 신규 회귀가 없다는 근거가 아직 없기 때문이다. PR 자동 CI는 없고 운영 배포도 하지 않았다.

## HOTFIX-02-D 영향 경로와 파일별 브라우저 비교

제품 변경 파일은 `wealth-dashboard-owner-model.js` 하나다. `wealth-dashboard-controller.js`가 `buildDashboardSummary`를 호출하고, `wealth.js`가 소유자별 분류·섹터·통화 계산 함수를 연결한다. 따라서 홈 초기 렌더링, 투자 화면 재진입, 자산 요약 브라우저 테스트를 우선 비교했다. 테스트·문서 외 API 및 저장 코드는 이번 PR에서 바꾸지 않았다.

미비교 198건의 분류는 `_chrome.py` 153건(22개 파일), `test_startup_performance_p0.py` 43건, 과거 전체 실행 뒤 cache가 갱신돼 ID를 복구하지 못한 2건이다. 파일별 주요 묶음은 `v218_ui_chrome` 22, `v2_ui_cleanup_chrome` 18, `invest_reload_chrome` 16, `cnn_fear_greed_chrome` 15, `section_expanded_chrome` 15, `dialog_system_chrome` 14, `market_signals_holdings_chrome` 9, `color_preferences_chrome` 8, `system_update_chrome` 5건이다. 나머지는 다른 Chrome 파일에 분산된다.

| 파일 전체 재실행 | 기준 main | 후보 PR #484 | 비교 |
| --- | --- | --- | --- |
| `test_home_initial_html_chrome.py` | 9 PASS, 2 FAIL (243초) | 11 PASS (228초) | 초기 요약 실패 2개 해결 |
| `test_invest_reload_chrome.py` | 2 PASS, 16 FAIL (61초) | 2 PASS, 16 FAIL (64초) | 실패 ID와 메시지 동일 |
| `test_v218_ui_chrome.py` | 5 PASS, 22 FAIL (396초) | 5 PASS, 22 FAIL (93초) | 실패 ID 동일, 15개 테마·너비 사례의 실패 지점 차이 |
| `test_v2_ui_cleanup_chrome.py` | 6 PASS, 18 FAIL (144초) | 6 PASS, 18 FAIL (155초) | 실패 ID 동일, 일부 동적 브라우저 상태 차이 |
| `test_startup_performance_p0.py` | 6 PASS, 43 FAIL (2.60초) | 6 PASS, 43 FAIL (2.62초) | 실패 ID 동일. 예: 양쪽 모두 Node VM의 `WealthSelectOptionsView.replace` 미설정 |
| `test_market_signals_holdings_chrome.py` | 4 PASS, 19 FAIL (121초) | 14 PASS, 9 FAIL (121초) | 기준 실패 10개 해결, 공통 실패 9개, 신규 실패 0개 |

`v218_ui_chrome.py`는 v2.1.8 때 작성된 화면 계약을 현재 v2.2.1에 계속 적용한다. 파일 전체 27건 중 5건(계좌별 지수 카드 설정)은 양쪽 모두 통과한다. 실패 22건은 테마 3개 × 너비 5개 화면 검사, 업데이트 이미지 정리 미리보기 5개, 기대 수익·일일 손익 2개다. 기준 main의 화면 검사 15건은 기록 차트의 `.wealth-latest-amount` 대기에서 시간 초과했다. 후보에서는 해당 차트 검사를 통과한 뒤 28행의 `dayCaption` 배치 검사에서 `TypeError`가 났다. 현재 정적 화면에는 `dayCaption` 요소가 없고 CSS 참조만 남아 있다. 이미지 정리 미리보기 검사 5건도 양쪽에서 `updateCleanupPreview` 요소가 없어 `TypeError`가 난다. 기대 수익 검사는 기준 main에서 기대값과 다른 `₩0 (0%)`가 나왔고 후보에서는 `dayCaption` 조회까지 진행한 뒤 실패했다. 일일 손익 검사는 양쪽에서 같은 DOM `TypeError`가 났다. 따라서 이름이 v2.1.8이라는 이유만으로 실패를 무시할 수 없고, 각각 구형 테스트 계약인지 현 기능 오류인지 별도 판정해야 한다.

유실된 2개 ID는 전체 실행의 JUnit XML이 남아 있지 않고 이후 개별 재실행이 `lastfailed` cache를 갱신해 복원되지 않았다. 현재 수집 결과와 358개 cache를 다시 대조했지만 ID를 찾지 못했다. 해당 2개를 특정하려면 후보 전체 테스트의 실패 목록을 새로 기록해야 한다. 원본의 56개 화면 실패 ID도 별도로 보존돼 있지 않다.

현재 비교한 파일들에서는 baseline PASS → candidate FAIL이 0개다. `startup performance` 43개 실패도 양쪽에서 같은 ID로 재현됐다. 그러나 `v218_ui_chrome.py`의 실패 지점 차이, 아직 실행하지 않은 브라우저 파일, 유실 ID 2개가 남아 있어 **병합 조건을 충족하지 않는다**. 업데이터 worktree와 운영 서버는 변경하지 않았다.

## HOTFIX-02-E v2.1.8 이름의 현행 Chrome 계약 확인

`test_v218_ui_chrome.py`의 파일명은 작성 시점의 이름이며 현재 v2.2.1에도 실행된다. 현행 DOM과 제품 코드를 대조한 결과, 일 수익 날짜 보조 문구 `dayCaption`은 화면에서 제거됐고 `dayProfitSubLine`에는 일 수익 값만 있다. 수동 정리 UI(`updateCleanupPreview`, `updateCleanup`)도 제거됐으며, `WealthSystemUpdate.render()`는 설치 작업과 `auto_cleanup` 작업을 구분하여 진행 상태를 표시한다. 현재·롤백 이미지 digest는 설정 패널에 남아 있다.

따라서 15개 테마·너비 검사는 일 수익 값과 현재 단일 행 배치를, 5개 정리 검사는 현재·롤백 이미지 표시, 자동 정리 완료 상태, 수동 정리 POST 부재를 확인하도록 갱신했다. 기대 수익·일일 손익 2개는 날짜 보조 문구만 현행 계약으로 바꾸고, 손익 금액·수익률·부분 데이터·소유자별 분리·입력 불변성 검사는 유지했다. 후보 Chrome 검사 27개는 갱신 직후 한 차례 모두 통과했고, 자동 정리 UI 5개도 추가 변경 후 모두 통과했다. 전체 재검증 결과는 별도로 기록한다.

호스트 업데이터 테스트 `tests/test_system_update_host.py`는 기준 main과 후보가 모두 30 PASS, 3 FAIL, 1 SKIP이다. 3건은 설치 뒤 `confirm` 호출이 `UPDATE_LOCKED`로 거절되는 기존 계약 불일치이며 이번 PR이 변경한 호스트 코드가 아니다. 자동 이미지 정리의 호스트 안전성 전체가 통과했다고 주장하지 않는다. 이 호스트 오류와 미검증 브라우저 파일·유실 ID 2개 때문에 PR #484 병합은 계속 보류한다.

## 작업 인계: 사용자 실행 테스트와 다음 목표

사용자는 이후 긴 테스트를 PowerShell 명령으로 안내받아 직접 실행하고, 그 결과를 바탕으로 진행하기로 했다. 이에 따라 기준 main과 PR 후보에서 시작한 잔여 Chrome 17개 파일의 일괄 실행을 중단했다. 중단 실행에는 완료된 JUnit XML이 없으므로 결과를 PASS/FAIL 비교에 포함하지 않는다. 유실된 실패 ID 2개도 아직 복원되지 않았다. PR #484는 병합하지 않는다.

현재 후보 HEAD `890bb19`까지 확인된 결과: `test_v218_ui_chrome.py` 27 PASS, 환율 테스트 1 PASS, 변경 관련 화면 계약 27 PASS/하위 검사 21 PASS. Python compileall·`app.main` import PASS, `PYTHONPATH=.;tests`에서 pytest 5,284개 수집. `PYTHONPATH`를 생략한 첫 수집은 `regression_support`를 못 찾는 환경 오류 7개였으며 같은 설정으로 재실행해 해소했다. Host updater의 기존 실패 3개는 기준 main과 후보에서 동일하다.

사용자 실행용 PowerShell 명령은 저장소 후보 worktree에서 다음과 같다. 운영 서버가 아닌 로컬 테스트 환경에서 실행한다.

```powershell
Set-Location 'C:\Users\USER\.codex\worktrees\hotfix-screen-regressions'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
python -m pytest -q tests/test_v218_ui_chrome.py tests/test_home_initial_html_chrome.py tests/test_invest_reload_chrome.py tests/test_market_signals_holdings_chrome.py tests/test_v2_ui_cleanup_chrome.py --tb=short --junitxml="$env:TEMP\hotfix02-browser-candidate.xml" 2>&1 | Tee-Object "$env:TEMP\hotfix02-browser-candidate.log"
```

비교가 필요할 때 같은 명령의 위치를 `C:\Users\USER\.codex\worktrees\hotfix-screen-baseline`으로 바꾸고 XML/로그 이름을 `baseline`으로 저장한다. 이미 재실행한 5개 파일 외 잔여 17개 파일의 명단은 위 HOTFIX-02-D 절에 분류돼 있다. 이 실행 결과를 받아 실패 ID와 원인을 대조한 뒤에만 병합을 재판단한다.

**다음 해결 목표: Oracle 서버의 시스템 업데이트 기능.** 보존 중인 `codex/updater-gzip-cleanup` 작업 트리의 gzip Health Check, 실제 Docker 이미지 탐색·자동 정리, host updater 배포 절차를 검토한다. 특히 574-byte CSS 비압축 응답 허용, gzip 해제 검증, 기존 host updater가 신규 앱 이미지를 거부하는 순환 의존성, 현재·롤백 이미지 보호를 먼저 확인한다. 운영 `/opt/wealth-updater/app/updater/host.py`는 컨테이너 이미지 갱신만으로 바뀌지 않는다. 기존 미커밋 `app/updater/host.py`와 `tests/test_system_update_health_gzip.py`를 보존하고 별도 브랜치에서 진행한다. 운영 서버 적용은 사용자 실행 절차와 결과 확인 후에만 판단한다.
