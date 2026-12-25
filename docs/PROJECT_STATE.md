# Wealth 현재 프로젝트 상태

[로드맵](ROADMAP.md) · [다음 계획](NEXT_MODULARIZATION_PLAN.md) · [문서 안내](README.md)

## 개발·병합

- [배당 예상 출처 운영 계획](TOSS_WTS_DIVIDEND_SOURCE_PLAN.md)에 WTS 카드, 중복 제외, 계좌 귀속 검증과 기존 출처 복구 절차를 정리했다. WTS 미귀속 카드의 통합 합계 반영과 운영 화면 검증은 후속 단계다.

- PR #542와 #543을 main에 병합했다. 긴 일간 실현손익 차트의 표시 범위와 좌우 여백을 수정했다. 모바일·PC Chrome 픽셀 검사 2건과 차트 회귀 검사 4건을 통과했다. 사용자가 일간·주간·월간 운영 화면의 정상 표시를 확인했다. 주간 최신 구간은 중앙에 가까우나 사용에 큰 문제는 없다고 확인했다.

- 토스 OpenAPI 실현손익 대조의 계좌 연결 및 동적 파일 잠금 오류를 main에 통합했다. v2.2.4 후보는 대조 API 정상 응답과 기준 잔고 생성을 운영 화면에서 확인했다. 현재 대조 건수는 0건이며, 기준 이후 매도 대조 결과는 추가 확인 대상이다.
- PR #528은 M220~M239 실현손익 분리와 문서 정리를 포함한다. M196~M219 배당·주식기록·보유종목·히트맵 정리 결과는 [구현 이력](archive/implementation-history/README.md)에 보존했다.
- [공통 거래 비용 설정](SHARED_TRADING_COSTS.md)은 두 계산기에 연결했다. 계좌 기본 요율과 종목별 예외를 저장하며 미설정은 0%다.
- 변경 범위 검사는 계산·서비스 29건, 계산기 Chromium 12건, 히트맵 관련 31건을 통과했다.
- 이전 전체 검사는 PR #522 당시 5,332건 통과, 18건 건너뜀, 실패·오류 0건이다. 이후 변경의 전체 재검증 결과를 의미하지 않는다.

## 배당 분석

- [WTS 우선 운영과 OpenAPI 전환 계획](TOSS_WTS_PRIMARY_API_FALLBACK.md)에 대조 탭 보존, API 원가 추정, WTS 예상 차트 적용 범위와 운영 검증 항목을 기록했다. 실제 계좌 검증은 남아 있다.

- [국내 배당 예상 출처 검토](DOMESTIC_DIVIDEND_SOURCE_REVIEW.md)에서 6개 종목의 공개 근거와 후속 수집 계획을 정리했다. 국내 지급월 일괄 가정을 제거했다. 운용사 자동 수집과 운영 검증은 남아 있다.

[M250~M259](M250_259_DIVIDEND_INTELLIGENCE_PLAN.md) 책임 분리와 관련 검사 157건, 하위 검사 76건, Chrome 화면 검사 5건을 완료했다. Oracle 운영 확인은 남아 있다.

## 다음

[자동 갱신 후속 계획](FINANCIAL_REFRESH_NEXT_PLAN.md)의 변경 범위 22건을 통과했다. 운영 계좌 확인과 미지원 증권사 지급 명세 확인은 남아 있다.

[자동 갱신 통합 기록](archive/planning-history/FINANCIAL_REFRESH_INTEGRATION_PLAN.md)은 PR #531에서 완료했다. PR #535~#536은 토스 기본계좌 지정·해제와 자동 저장 연결을 통합했다. 관련 검사 14건을 통과했다.

[M220~M239 실현손익 화면 모듈화](M220_239_REALIZED_PNL_PROGRESS.md)는 코드 분리와 정적 점검을 진행했다. 사용자 변경 범위 검사 33건과 합성 Chromium 검사 5건 통과를 확인했다.

[M240~M249 부동산 모듈화](M240_249_REAL_ESTATE_PROGRESS.md)는 코드 분리와 변경 범위 검증을 완료했다. 구현 커밋이 main에 포함되어 있다.

## 보류·운영

매매일지 지연은 재발 시 검토한다. OCR 대량 저장과 AI 계좌 상담은 보류한다. 운영 업데이트는 사용자가 진행한다. 토스 OpenAPI 대조는 기준 이후 실제 매도 건의 금액 일치 여부를 확인해야 한다. PR 병합과 운영 배포 확인은 별도로 기록한다.

## 화면 검증 근거

[순자산·주식기록 폭](mockups/history-width/) · [손절익절](mockups/exit-simulation/) · [공통 비용 설정](mockups/shared-trading-costs/browser/)
