# Wealth 로드맵

[현재 다음 계획](NEXT_MODULARIZATION_PLAN.md) · [프로젝트 상태](PROJECT_STATE.md)

## main 완료

M1~M144 기록은 [단계별 문서](modularization/README.md)에 보존한다. [M146~M159](archive/implementation-history/M146_159_PROGRESS.md), [M160~M165](archive/implementation-history/M160_165_PROGRESS.md), [M166~M171](archive/implementation-history/M166_171_PROGRESS.md), [M172~M177](archive/implementation-history/M172_177_PROGRESS.md), [M178~M183](archive/implementation-history/M178_183_PROGRESS.md), [M184~M189](archive/implementation-history/M184_189_PROGRESS.md)을 main에 병합했다.

## 완료

[M190~M195](archive/implementation-history/M190_195_PROGRESS.md) 보험·연금 화면 모듈화를 병합했다. [테스트 정리](archive/implementation-history/TEST_MAINTENANCE_2026_12_22.md)는 PR #522에서 전체 검사 실패 0건을 확인했다.

## 완료

M196~M213 배당·주식기록·보유종목 정리와 [M214~M219 히트맵 정리](archive/implementation-history/M214_219_HEATMAP_PROGRESS.md)를 PR #527까지 병합했다. [공통 비용 설정](SHARED_TRADING_COSTS.md)도 포함한다.

## 완료

[M220~M239 실현손익 화면 모듈화](M220_239_REALIZED_PNL_PROGRESS.md)는 PR #528로 병합했다. 사용자 변경 범위 검사 33건과 합성 Chromium 검사 5건을 통과했다.

[M240~M249 부동산 모듈화](M240_249_REAL_ESTATE_PROGRESS.md)는 변경 범위 검증과 main 통합을 완료했다.

v2.2.4 토스 OpenAPI 실현손익 대조 흐름은 PR #538~#540에서 보완하고 기준 잔고 생성을 확인했다. 기준 이후 실제 매도 대조 결과와 손익 일치 여부는 후속 운영 확인 항목이다.

## 보류

OCR 대량 저장과 AI 계좌 상담은 보류한다. 운영 업데이트는 사용자 담당이다.

## 배당 분석 후속

[M250~M259](M250_259_DIVIDEND_INTELLIGENCE_PLAN.md) 분리 이후 Oracle 화면과 자료원 적용 범위를 확인한다.

## 후속

PR #543의 일간·주간·월간 실현손익 차트는 사용자가 운영 화면에서 정상 표시를 확인했다.

[자동 갱신 후속 계획](FINANCIAL_REFRESH_NEXT_PLAN.md)에 따라 토스 운영 결과를 확인한다. 타 증권사는 지급 명세와 계좌 귀속 확인 후 재개한다.
