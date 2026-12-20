# HOTFIX-02 — 화면 회귀 확인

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
