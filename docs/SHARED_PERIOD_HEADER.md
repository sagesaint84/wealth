# 공통 기간 선택

구성원 선택 아래에 기간 버튼을 항상 표시한다. 순자산 추이, 주요지수, 주식기록과 머니 로그의 기간 조회 화면에서 선택을 적용한다. 기간을 사용하지 않는 화면에서는 선택 상태를 유지한다.

`wealth-period-header.js`는 기존 기간 버튼의 선택과 이벤트를 연결한다. 사용자 지정 기간 입력은 상단 버튼 옆에 표시한다. 날짜별 이동은 기존 화면에 유지한다. 히트맵의 전체는 기존 진입 기준인 매입단가 대비 수익률을 표시하며 사용자 지정 기간 조회는 지원하지 않는다. 가계부 전체 기간은 거래가 있는 월을 확인한 뒤 해당 월만 조회한다.

검증은 `tests/test_period_header_chrome.py`의 화면 전환 검사와 `tests/test_shared_date_scope.py`, `tests/test_market_date_range.py`를 사용한다.

[화면 목업](mockups/shared-period-header/desktop.png)
