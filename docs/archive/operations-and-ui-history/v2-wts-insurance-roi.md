# 과거 기록 보존

작성 당시의 기록이며 현재 실행 지침은 [운영 문서](../../OPERATIONS.md)를 따른다.

# v2.0.1 Toss 계좌 배치와 보험 예상 단순수익률

> **보존 이력/당시 설계**: 문서의 후보·실패·대기 표시는 작성 당시 상태다. 현재 완료/남은 작업은 [PROJECT_STATE](../../PROJECT_STATE.md), [M130~M144](../planning-history/POST_M129_MODULARIZATION_PLAN.md)를 따른다. 기술 근거·링크 보존을 위해 기존 경로를 유지한다.


기준 main: 2f8b6f34157bf54481932249e17cf25e77bb9c56.
브랜치: codex/v2-wts-insurance-roi. 기존 구현은 PR #143 HEAD acfe0a7에서 사용자
확인 pytest 3,596 passed / 5 skipped / 0 failed, subtests 798 passed, Chrome UI
30 passed 및 AMD64/ARM64 PR CI 성공 상태다. 이번 부분 집계·상세 분석 후속
변경은 미커밋이며 테스트·syntax·Node·Chrome·Docker 검증을 실행하지 않았다.

## Toss 계좌 선택

실현손익과 배당·이자 가져오기 모두 첫 행에 귀속 Wealth 계좌 라벨과
기본계좌로 지정 / 해제 버튼, 둘째 행에 전체 폭 select를 배치한다.
기존 ID·owner 검증·workflow API·명시적 저장/해제 동작을 유지한다.
상태는 공간을 차지하지 않는 role=status live region으로 전달한다.
계좌 영역의 hover 또는 키보드 focus 시 상태 설명이 펼쳐지고,
라벨의 title 및 aria-describedby로도 확인할 수 있다. 명시적 저장/해제,
미선택 및 저장 실패는 기존 toast 알림을 사용한다.

## 보험 예상 단순수익률

HOME 표시용 함수만 사용한다. 현재 owner가 모두이면 전체, 그 외에는
기존 보험 화면처럼 owner가 정확히 일치하는 상품만 대상으로 한다.

- 누적납입액은 저장 계약의 total_paid_amount만 사용한다. 양수 finite
  숫자가 아니면 미산정이다. accumulated_paid_amount나 세액공제 절감액을
  납입액 대신 사용하지 않는다.
- 일시금/해약환급금형은 expected_amount를 비교 입력액으로 사용한다.
  0 이상의 finite 숫자가 필요하며 converted_total_asset이 있으면 같은
  값이어야 한다. legacy 환급금 필드나 환산액만으로 대체하지 않는다.
- 유효한 일시금형 상품이 1개 이상이면 (대상 예상 수령액 합계 - 대상 누적납입액 합계)
  / 누적납입액 합계 × 100을 표시한다. 상품별 수익률 평균이 아니다.
- 근거 누락·불일치·연금형은 제외한다. 일부 상품 기준 여부와 산정 수/전체 수를
  HOME 화면에 표시한다. 대상이 없으면 —이며 실제 동일액은 0.00%다.

이 지표는 일시금/해약환급금 **입력액의 단순 비교**다. 입력액이 확정 지급액임을
보증하지 않는다. 기간, 할인, 향후 추가 납입액 및 세액·소득공제 절감액을
반영하지 않으며 연환산 수익률·IRR·확정 수익률이 아니다.

## 연금형을 미산정으로 유지하는 이유

savings.py 저장 계약은 월 수령액 × 12 × 수령 기간을 반올림해
expected_amount와 converted_total_asset에 저장한다. 조회 경로도 이 값을
다시 환산하므로 화면에서 두 총액이 일치하더라도 원래 저장 총액의
일치까지 입증할 수 없다. 이 패치에서는 backend나 원본 데이터를 바꾸지 않는다.

monthly_pension, 국민연금, 개인연금/IRP 또는 양수 월 수령액이 있는 상품은
합계 단순수익률에서 제외한다. 다른 유효한 일시금형 상품은 부분 집계한다.
20년을 임의 기본값으로 사용해 ROI 총액을 만들지 않는다.
기존 연금별 예상 수령액과 자산 환산 계산은 그대로 유지한다. 국민연금
IRR·수령 시나리오는 [별도 분석 계약](../../NATIONAL_PENSION.md)을 따른다.

## 보존 계약과 작성한 검증

보험 market_value_krw, placeholder cost/profit, 순자산, 안전자산, 비중과
상품 저장 구조는 그대로다. 주식·부동산 수익률과 현금·임차보증금의 — 정책도 유지한다.
WealthAssetReturnDisplay는 보험 표시 컨텍스트가 없으면 기존처럼 —이다.

합성 모델 테스트에 양수·음수·0%·납입액 0/누락/비정상·수령액 누락·owner
필터·일부 누락·가중 합계·연금 미산정·입력 불변을 추가했다.
Chrome 테스트에는 1280/390/320 계좌 2행 geometry·저장/해제·미선택·실패·stale
안내, 1280/390 및 purple/white/OLED의 보험 표시·자산 금액/비중/순자산
불변 검증을 작성했다. 실행 결과는 아직 없다.
