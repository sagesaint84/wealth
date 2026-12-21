# 전략 버킷 비교 화면

목표 비중과 현재 비중은 같은 순서와 높이로 표시한다. 두 도넛 옆에는 버킷별 비중 막대를 둔다. 현재 비중의 도넛 조각이나 항목을 선택하면 해당 버킷의 구성 내역을 보여준다. 다시 선택하면 전체 내역으로 돌아간다.

목표 비중의 이름이나 비율을 선택하면 그 자리에서 버킷 이름과 목표 비중을 수정한다. 원형 색상 버튼은 기존 색상 선택기를 연다. 저장 시 이름 중복, 비중 범위와 목표 합계를 검사하고 기존 버킷 저장 API를 사용한다.

버킷과 분류 관리 영역에는 버킷 추가·제거와 계좌별 기본 분류가 남아 있다. 상단 직접 수정은 기존 버킷의 이름과 목표 비중에 적용된다.

화면 검증은 `tests/test_bucket_comparison_layout_chrome.py`, `tests/test_bucket_legend_color_chrome.py`, `tests/test_asset_bucket_chrome.py`에서 수행한다.

[화면 목업](mockups/strategy-bucket-compare/desktop.png)
