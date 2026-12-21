# 공통 기간 선택

구성원 선택 아래에 현재 화면의 기간 버튼을 표시한다. 순자산 추이, 주요지수, 주식기록, 히트맵과 머니 로그의 기간 조회 화면에서 사용한다. 기간을 사용하지 않는 화면에서는 표시하지 않는다.

`wealth-period-header.js`는 기존 기간 버튼의 선택과 이벤트를 연결한다. 화면 이동 시 지원하는 집계 단위는 마지막 선택을 유지한다. 기존 화면의 날짜 이동과 기간 입력은 해당 화면에 남겨 둔다. 기간 선택과 전체 등 지원 항목은 각 화면의 조회 기능에 따라 달라진다. 히트맵의 진입 기준은 별도 의미를 유지한다.

검증은 `tests/test_period_header_chrome.py`의 화면 전환 검사와 `tests/test_shared_date_scope.py`, `tests/test_market_date_range.py`를 사용한다.

[화면 목업](mockups/shared-period-header/desktop.png)
