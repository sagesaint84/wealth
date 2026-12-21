# 자산 구성 표시 정리

## 계획

1. 상단 설정 링크를 제거하고 좌측 하단 설정을 유지한다.
2. 홈 구성 헤더에 순자산을 표시한다. 도넛과 비중은 부채를 제외한 양의 자산 평가액 합계를 기준으로 유지하고 기준을 표시한다. 순자산은 총자산에서 부채를 차감한 값이다.
3. 공통 도넛 범례에서 이름 옆에 수익률, 금액 옆에 비중을 배치한다. 홈과 주식 구성에 함께 적용한다.
4. 홈 상세보기 링크와 주식 전체 계좌 수 문구를 제거한다. 색상 선택과 주식 분류 선택은 유지한다.
5. PNG 목업을 남기고 관련 PowerShell 회귀 검사를 안내한다.

## 검증

순자산과 자산 합계가 다른 경우, 수익률 결측, 좁은 화면, 색상 선택 및 범례 선택을 확인한다.

## 구현 결과

홈과 주식 화면은 기존 WealthDonutChart 범례를 공유한다. 히트맵의 이름·수익률, 금액·비중 읽기 순서를 범례에 적용했다. 히트맵 카드 자체는 카드별 배경과 선택 동작이 달라 그대로 대체하지 않았다.

홈 헤더는 순자산을 표시한다. 도넛과 비중은 부채 제외 자산의 합계를 사용한다. 부채를 개별 자산 비중에 배분하면 항목 합계가 왜곡되므로 두 기준을 캡션과 도넛 중앙에 구분했다. 수익률이 없는 항목은 대시로 표시한다.

상단 설정, 홈 상세보기, 주식 전체 계좌 수 표시를 제거했다. 하단 설정과 색상 변경 및 주식 범례 선택은 유지한다.

## 목업과 검증

[PNG 목업](mockups/portfolio-display-alignment.png)은 예시 데이터로 그린 배치 참고 자료다. 실제 브라우저 캡처는 아니다.

JS 구문과 diff 검사를 실행한다. 사용자 PowerShell에서 아래 관련 회귀 및 Chrome 검사를 실행한다. 동적 검증 결과는 아직 확인하지 않았다.

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
python -m pytest -q tests/test_portfolio_display_alignment.py tests/test_layout_contract.py tests/test_v1015_information_architecture.py tests/test_stock_donut_interaction_frontend.py tests/test_kftc_retired_ui_chrome.py --tb=short -rs
```

사용자 검증에서 34 PASS·1 FAIL·21 하위 검사 PASS였다. 도넛 이벤트 테스트의 가상 DOM에 실제 행의 querySelector와 키 이벤트 target이 없어 실패하는 경로를 보완했다. Node 오류 메시지도 실패 출력에 포함한다. 재검증은 사용자 실행 대기다.
도넛 상호작용 재검증은 사용자 실행으로 1 PASS였다. 앞선 묶음의 나머지 34건과 21 하위 검사는 PASS였다.
