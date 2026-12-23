# 증권 화면 지연 우선 점검

## 확인 범위

사용자가 증권 화면 체류 중 심한 지연을 보고했다. 기준 main `d74e9ff` 소스를 정적으로 조사하고 아래 반복 작업을 수정했다. 운영 브라우저의 CPU·Network·Performance 기록은 확보하지 않았으므로 운영 지연의 단일 근본 원인과 체감 개선 성공은 미확정이다. 금융 계산·저장·계좌 식별 정책은 변경하지 않았다.

## 정적 확인 결과

| 항목 | 근거 | 판단 |
| --- | --- | --- |
| 초기 JS | `app/static/index.html` 외부 script 태그 166개, 고유 로컬 파일 166개, 원본 합계 1,711,149 bytes | 동적 추가 파일·압축·캐시·실제 전송량 제외. 초기 비용 요인이지만 체류 중 지연 원인으로 단정 불가 |
| 전체 화면 렌더 | `wealth-dashboard-controller.js`의 `render()`가 증권·은행·보험·부동산·투자 렌더를 함께 호출 | 비활성 화면까지 호출되는 경로 확인. 각 하위 함수의 실제 작업량과 발생 빈도 측정 필요 |
| 색상 감시 | `wealth-color-preferences.js`가 body 하위 childList 변경마다 microtask로 `bindControls()`를 예약, 여러 전체 문서 선택자 실행 | 같은 배치 합치기는 있지만 관련 없는 계좌 변경도 전역 탐색 유발 |
| 세금 배치 감시 | `wealth-family-financial-income-risk.js`가 body 하위 childList 변경마다 배치·What-if 표시 동기화 | 비활성 도구도 관련 없는 변경에 반응. `getClientRects()`를 읽는 경로 포함 |
| 차트 감시 | timeseries aggregation owner·panzoom·interaction 모듈이 body 하위 변경 감시 | 일부 가시성·중복 보호가 있음. 여러 감시기의 누적 탐색 비용 측정 필요 |
| 계좌 보조 감시 | `wealth-layout.js`가 accountsPanel 전체의 삭제 버튼·은행 셀 탐색, account-section-summary가 accountList 변경 후 요약 예약 | 감시 범위가 넓음. 요약은 80ms debounce 및 동일 markup 보호가 있음 |
| 계좌 정렬 | `wealth-account-reorder.js`는 렌더·순서 로드·저장 시 호출 | 자체 MutationObserver나 반복 타이머 없음. 정렬 무한 루프는 정적 조사에서 확인되지 않음 |
| 리밸런싱 | portfolio 이벤트에서 holdings를 fingerprint로 직렬화하고 계좌 선택지를 갱신 | 비활성 시 계산 API 재조회는 하지 않음. 직렬화 비용은 자료 크기에 비례 |

## 다음 조치와 판정 기준

1. 우선 증권의 의미를 구분해 주식 투자와 종합자산 > 증권에서 각각 진입·정지·스크롤 시 Performance와 Network를 비교한다. 개인 금융 응답 본문은 수집하지 않는다.
2. 정지 상태에서 계속 발생하는 DOM 변경·스크립트 호출·API 반복이 있는지 확인하고 실제 시간을 차지하는 함수부터 수정한다. 전송 지연·JS CPU·레이아웃 비용을 분리한다.
3. 관련 없는 DOM 변경을 전역 감시하지 않도록 범위를 줄이고, 동일 값·동일 배치에는 DOM을 다시 쓰지 않는다. 비활성 화면은 데이터 갱신 상태를 보존한 뒤 활성화 시 필요한 렌더만 수행하는 방안을 검토한다.
4. 파일을 무조건 합치거나 모듈화를 되돌리지 않는다. 초기 전송이 실제 병목이면 의존 순서와 초기 화면 계약을 확인한 뒤 지연 로딩을 검토한다.
5. 수정 전후 같은 계좌 수·소유자·화면 폭으로 비교한다. 순서 편집·이름 수정·금액·세금·리밸런싱 연결을 보존한다. 동적 테스트는 사용자가 실행한다.

실제 성능 원인 확인과 수정은 일반 모듈화보다 우선한다. 브라우저 측정 없이 무한 루프·서버 장애·개선 완료로 기록하지 않는다.

## 구현 내용 — 사용자 검증 대기

최신 구현은 [M130~M144 데이터·계산·출력 모듈화 기록](archive/implementation-history/MODULARIZATION_130_144_IMPLEMENTATION.md)을 기준으로 한다. 앞선 성능 수정을 보존하면서 snapshot 발행, 명시적 feature 데이터 교체, 세 곳의 공통 렌더 queue까지 확장했다. 계좌 요약의 DOM 감시는 제거했다. 아래 표는 첫 성능 수정의 동작 설명이며 최종 호출 경계는 해당 구현 기록에 정리했다.

작업 브랜치는 `codex/securities-render-performance`다. Commit·Push·Merge와 CI·이미지 빌드는 아직 하지 않았다. 앱 버전은 2.2.2를 유지하고 수정된 정적 파일과 SW 캐시 리비전만 `2.2.2-dataflow2`로 갱신했다.

| 변경 파일 | 수정과 이유 | 보존한 동작 |
| --- | --- | --- |
| wealth-dashboard-controller.js / wealth.js | 자산 카테고리별 최신 렌더를 보관하고 실제 표시 시 실행. 화면 진입·카테고리 전환·초기 로드 완료 시 미처리 작업만 실행 | 소유자 변경은 최신 작업으로 교체. 로그아웃 시 대기 작업 폐기, 오래된 인증 세션에서는 실행 차단. portfolio 이벤트·요약 계산 유지 |
| wealth-banking-list-controller.js | 원본 은행·예적금·대출 배열 갱신과 DOM 출력 분리 | 숨겨져도 계산·편집에 쓰는 자료 갱신. 기존 직접 렌더 호출은 기본값으로 즉시 출력 |
| wealth-insurance-pension-feature-controller.js / wealth-real-estate-feature-controller.js | 원본 자료 갱신 후 숨겨진 화면의 DOM 출력만 생략 | 보험 원본·매도 부동산 후보 계산 유지. 세금 탭은 최신 원본으로 별도 갱신 |
| wealth-layout.js | 계좌 보조 처리는 추가된 최상위 하위 트리만 탐색. 같은 배치의 중첩 노드는 중복 처리하지 않음 | 삭제 메뉴 감싸기, 은행 표 모바일 라벨 유지. 이미 같은 라벨이면 재기록 안 함 |
| wealth-layout.js | 홈 포트폴리오가 숨겨지면 요약만 보관하고 진입 시 출력. 변경 없는 재진입은 재출력 안 함 | 최신 요약·색상 반영, 로그아웃 시 보관한 요약 폐기 |
| wealth-color-preferences.js | 무관한 계좌 DOM 변경은 전체 색상 컨트롤 재탐색을 예약하지 않음 | 관련 컨트롤의 추가·재생성 및 색상 변경 이벤트는 계속 처리. body 관찰 자체는 유지하되 대상 선별 |
| wealth-family-financial-income-risk.js | body 전체 대신 dividendPanel·catPanelTax만 관찰 | 늦게 생성된 배당/세금 도구의 이동, 세금 탭 표시 동기화 유지 |

증권 계좌 정렬 자체는 변경하지 않았다. 투자 화면은 이미 주식 페이지 가시성/동일 데이터 보호가 있어 이번에 새 렌더러로 교체하지 않았다. 모든 MutationObserver나 모든 비활성 계산을 제거한 것은 아니다. 부동산 매도 후보 정리와 요약 계산 등 자료 계약에 필요한 연산은 유지했다. 디자인·글꼴·배치는 바꾸지 않아 별도 디자인 PNG는 만들지 않았다.

## 검증 현황과 범위

1차 사용자 결과와 실패 수정은 [재검증 기록](archive/implementation-history/MODULARIZATION_130_144_RETEST.md)에 남겼다. 일반 23 FAIL/110 PASS/21 subtests PASS, 브라우저 13 FAIL/12 PASS/경고 2건이며 수정 후 결과는 PENDING이다.

- 정적 확인: 수정 JS/SW의 `node --check`, 수정/신규 Python 테스트의 AST 파싱, `git diff --check`를 실행한다. 최종 실행 결과는 현재 상태 문서에 기록한다.
- `test_securities_render_scheduling.py`: 실제 컨트롤러를 로드해 숨겨진 원본 갱신, 최신 소유자/자료 반영, 변경 없는 재진입의 무출력, 세금 갱신, 인증 세션/로그아웃 보호를 검증한다.
- `test_securities_performance_chrome.py`: 실제 HTML/JS와 기존 합성 HTTP fixture로 412/1280px를 검증한다. 무관한 계좌 DOM 변경 35회 후 전역 색상 탐색·accountsPanel 전체 탐색·숨겨진 홈 출력이 없는지 확인하고 settleMs를 JUnit에 기록한다. 정해진 시간보다 빠르다는 임의 기준은 두지 않는다.
- 기존 `test_tax_workspace_relocation.py`의 body 감시 문자열 요구는 실제 두 패널 감시 요구로 교체하고 body 감시 금지 확인을 추가했다. 기능 검사 삭제·skip/xfail·timeout 증가는 하지 않았다.
- 동적 테스트·실제 성능 측정은 사용자 실행 대기다. 아직 PASS 수치나 개선율을 제시할 수 없다.

## 최종 PowerShell 검증 묶음

기존 Chrome/Node/pytest 환경에서 실행한다. Chrome 테스트는 기존 합성 서버/자료를 사용하며 운영 서버에 접속하지 않는다. SKIP이 있으면 실제 검증 완료로 간주하지 않는다.

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
$env:WEALTH_DISABLE_ENV_FILE = '1'
$env:PYTHONIOENCODING = 'utf-8'

$general = @(
    'tests/test_dashboard_dataflow.py'
    'tests/test_securities_render_scheduling.py'
    'tests/test_initial_asset_load.py'
    'tests/test_owner_filter_loads.py'
    'tests/test_startup_performance_p0.py'
    'tests/test_dashboard_owner_fx_conversion.py'
    'tests/test_home_dashboard_batch2.py'
    'tests/test_notification_asset_details.py::test_investment_shares_display_contract'
    'tests/test_tax_workspace_relocation.py'
    'tests/test_family_financial_income_risk_static.py'
    'tests/test_account_section_summary_10_6b_frontend.py'
    'tests/test_layout_contract.py'
    'tests/test_release_version.py'
)
python -m pytest -q @general --tb=short -rs --junitxml="$env:TEMP\wealth-securities-general-retest.xml" 2>&1 |
    Tee-Object "$env:TEMP\wealth-securities-general-retest.log"

$browser = @(
    'tests/test_securities_performance_chrome.py'
    'tests/test_view_initial_work_chrome.py'
    'tests/test_account_reorder_runtime.py'
    'tests/test_color_preferences_chrome.py'
    'tests/test_dividend_income_route_chrome.py::test_dividend_mode_dashboard_visibility_and_tax_restore'
)
python -m pytest -q @browser --tb=short -rs -o junit_logging=system-out --junitxml="$env:TEMP\wealth-securities-chrome-retest.xml" 2>&1 |
    Tee-Object "$env:TEMP\wealth-securities-chrome-retest.log"
```

## 실제 성능 확인

같은 계좌·소유자·화면 폭·캐시 조건에서 수정 전후 각각 확인한다. 본 코드가 반영된 앱인지 정적 리비전도 확인한다. 운영 적용 전이면 체감 개선 완료로 기록하지 않는다.

1. Chrome DevTools Performance에서 종합자산 > 증권 진입 후 정지 10초, 스크롤, 은행/보험/부동산/증권 전환을 한 번의 기록으로 측정한다. 주식 투자 화면에서도 같은 방식으로 구분 확인한다.
2. Main의 Scripting/Rendering 시간, 긴 작업, 동일 함수의 연속 호출을 비교한다. 수정 전 기록이 없으면 개선율을 계산하지 않고 수정 후 관찰값만 남긴다.
3. Network에서 정지 상태의 반복 요청·실패·재시도를 확인한다. 이 수정은 네트워크 성능이나 초기 166개 파일을 줄인 변경이 아니다.
4. 숨겨진 동안 소유자를 바꾸거나 시세를 갱신한 후 탭에 진입해 최신 금액·목록을 확인한다. 이름 수정, 계좌 순서 편집, 삭제 메뉴, 은행 모바일 라벨, 세금 도구 이동과 리밸런싱 연결을 확인한다.
5. 자료 변경 없이 탭을 재방문했을 때 불필요한 재생성과 지속적인 렉이 남는지 확인한다. 남으면 해당 기록의 함수/시간을 기준으로 다음 병목을 수정한다. 개인 금융 응답 본문·인증정보를 로그로 공유하지 않는다.

## 계좌 표시와 식별 조사

리밸런싱 선택지는 portfolio의 `accounts` 배열 순서와 `name`을 사용한다. 종합자산 증권 화면은 별도 `settings.account_display_order`의 기관/계좌 ID 순서로 DOM을 정렬한다. 따라서 이름 원본은 같지만 표시 순서는 현재 자동 공유되지 않는다. 성능 문제 확인 후 표시 순서의 공통 적용을 검토한다.

계좌 선택·리밸런싱 목표는 내부 계좌 ID를 사용한다. 동기화 매칭은 공급자별로 다르다. 나무는 동일 증권사 내 전체 번호 일치, account_key, 이름 후보를 순서대로 확인하며 토스는 accountSeq 기반 key와 유일한 번호 끝자리 후보 등을 확인한다. 복수 후보는 검증 실패로 처리한다. 계좌번호 입력만으로 모든 공급자의 연결을 보장하지 않으며 같은 끝자리나 연금 공제/비공제 계좌를 임의 병합하면 안 된다. 운영 자료에서 실제 연결 상태는 확인하지 않았다.
