# 과거 기록 보존

작성 당시의 기록이며 현재 실행 지침은 [운영 문서](../../OPERATIONS.md)를 따른다.

# 순자산·주식기록 간결 표시

- 전체 자산 구성의 설명 문구를 제거했다.
- 공통 시계열 헤더는 날짜와 금액, 직전 날짜 대비 변동을 표시한다. 같은 날짜는 비교에서 제외한다. 이전 기록이 없으면 변동을 표시하지 않는다.
- 순자산과 주식기록 카드는 날짜·금액·변동과 수정·삭제만 표시한다. 기존 메모는 카드의 제목과 편집 화면에서 확인한다.
- 주식기록의 전체 변화 카드를 제거했다. 가격변동 손익은 그래프 데이터에 유지한다.

## 검증

JS 구문 검사와 diff 검사를 수행한다. 사용자 동적 검증은 아래 명령으로 실행한다.

### 첫 검증 후 보완

사용자 실행 결과는 86 passed, 8 failed, 21 subtests passed였다.
투자 탭 아이콘 검사 1건은 공통 아이콘 매핑을 검사하도록 변경했다.
배당 상세 검사 3건은 월 선택 시 실제 화면과 동일하게 일간 차트 선택을 해제하도록 수정했다.
자산 탭 검사 4건은 이미 연결된 함수의 전역 교체 대신 화면의 자산 분류 변경 이벤트를 관찰한다.
탭 선택 상태와 화면 배치 검사는 유지한다. Chrome 재검증 결과는 아직 확인되지 않았다.

두 번째 사용자 검증은 4 passed, 4 failed였다. 남은 4건은 홈 기본 포트폴리오 탭에서
숨겨진 순자산 화면을 기다리는 테스트 경로 문제였다. 홈 순자산 추이 경로
`#home/history`로 이동하도록 수정했다. 단일 Chrome 진단에서 숨김 상태를 확인했다.

추가 진단에서 소유자 변경 시 공통 차트의 캐시 무효화가 탭 클릭에만 연결된
문제를 확인했다. 소유자 선택 이벤트에 연결하여 직접 호출에도 적용했다.
IPO 검사는 공식 종목코드와 현재 진행 중·상장완료 분류를 사용하는 합성 자료로 갱신했다.
360px Chrome 시나리오 1건은 직접 통과했다.
사용자가 전체 화면 폭을 재검증한 결과 4 passed, 0 failed (38.82초)였다.
앞서 아이콘·배당 검사 4건도 사용자 재검증에서 통과했다.

실패 항목만 다시 확인하는 명령은 다음과 같다.

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
python -m pytest -q tests/test_ui_ux_batch5.py::TestUIUXBatch5::test_secondary_navigation_touch_targets_and_icons_preserved tests/test_dividend_income_route_chrome.py::test_v211_dividend_visible_chart_cards_and_optional_record_fields tests/test_issue166_uiux_chrome.py::test_issue166_mobile_tabs_history_ipo_and_krx --tb=short -rs
```

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
python -m pytest -q tests/test_history_compact.py tests/test_record_change_frontend.py tests/test_layout_contract.py tests/test_home_dashboard_batch2.py tests/test_ui_ux_batch5.py tests/test_timeseries_unified.py tests/test_dividend_income_route_chrome.py tests/test_issue166_uiux_chrome.py --tb=short -rs
```
