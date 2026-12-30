# 필요한 자료를 찾는 방법

[다음 M437~M456 계획](MODULARIZATION_M437_456.md)을 참조한다.

[다음 M427~M436 계획](MODULARIZATION_M427_436.md)을 참조한다.

국민연금 절세 추정 설정과 계산 범위는 [국민연금 절세 추정](NATIONAL_PENSION_TAX_ESTIMATES.md)을 참조한다.

작업은 [AGENTS](../AGENTS.md) → [PROJECT_STATE](PROJECT_STATE.md) → [ROADMAP](ROADMAP.md) 순서로 시작한다. 이 문서에서 기능 자료를 고르고 코드 변경 전 [MODULARIZATION](MODULARIZATION.md)의 책임 소유자를 확인한다.

| 확인할 내용 | 문서 |
|---|---|
| 단계 번호·중복 점검·후속 계획 | [M347~M426](MODULARIZATION_M347_426.md) |
| 현재 구현·검증·운영 상태 | [PROJECT_STATE](PROJECT_STATE.md) |
| 다음 작업과 보류 항목 | [ROADMAP](ROADMAP.md) |
| 기능 사용 방법 | [루트 README](../README.md) |
| 변경할 파일과 책임 | [MODULARIZATION](MODULARIZATION.md) |
| M407~M416 설정 패널 분리 | [실행 기록](MODULARIZATION_61_70.md) |
| M397~M406 실행 결과 | [실행 기록](MODULARIZATION_51_60_EXECUTION.md) |
| M397~M406 계획 | [계획](MODULARIZATION_51_60.md) |
| M387~M396 계획 | [계획](MODULARIZATION_41_50.md) |
| M387~M396 실행 결과 | [실행 기록](MODULARIZATION_41_50_EXECUTION.md) |
| M377~M386 실행 결과 | [실행 결과](MODULARIZATION_31_40_EXECUTION.md) |
| 31단계 후보 목록 | [후보 목록](MODULARIZATION_31_CANDIDATES.md) |
| M377~M386 계획 | [MODULARIZATION_31_40](MODULARIZATION_31_40.md) |
| 단계별 실행·검증 결과 | [MODULARIZATION_EXECUTION](MODULARIZATION_EXECUTION.md) |
| 후속 작업 순서와 완료 기준 | [MODULARIZATION_NEXT_10](MODULARIZATION_NEXT_10.md) |
| 배당 계산·출처·중복 제외 | [DIVIDEND_FORECAST](DIVIDEND_FORECAST.md) |
| WTS 중단 시 API 재개 | [TOSS_API_FALLBACK](TOSS_API_FALLBACK.md) |
| 업데이트·롤백 | [OPERATIONS](OPERATIONS.md) |
| 자동화·접속 갱신·알림 문구 | [AUTOMATION_PREFERENCES](AUTOMATION_PREFERENCES.md) |
| 신호 백테스트 | [계산 기준](HOLDING_SIGNAL_BACKTEST.md) |
| 주봉·월봉 패턴 | [집계 및 알림](HOLDING_PERIOD_PATTERNS.md) |
| 신호 충돌·상대강도·변동성·이력 | [진단 기준](HOLDING_SIGNAL_DIAGNOSTICS.md) |
| 보유종목 기술적 신호 점수 | [HOLDING_SIGNAL_SCORES](HOLDING_SIGNAL_SCORES.md) |
| 차트 패턴과 추가 지표 | [HOLDING_CHART_PATTERNS](HOLDING_CHART_PATTERNS.md) |
| 다이버전스와 거래량 비교 | [HOLDING_DIVERGENCES](HOLDING_DIVERGENCES.md) |

## 필요할 때 참조하는 계약

금융 화면 갱신과 예약 저장은 [FINANCIAL_REFRESH](FINANCIAL_REFRESH.md), KB 응답·거래 비용은 [FINANCIAL_CONTRACTS](FINANCIAL_CONTRACTS.md), 국민연금 가져오기·계산·이력은 [NATIONAL_PENSION](NATIONAL_PENSION.md), 공통 UI·기간·색상·리밸런싱은 [UI_AND_PORTFOLIO](UI_AND_PORTFOLIO.md), 인증정보는 [SECURITY_AND_CONFIG](SECURITY_AND_CONFIG.md)를 확인한다. 이 문서들은 세부 계약을 보존하므로 수정하는 기능에 해당할 때 읽는다.

## 과거 증거가 필요한 경우

| 보관 위치 | 찾을 내용 |
|---|---|
| archive/consolidated-history | 현재 요약 문서로 다듬기 전의 전체 원문 |
| archive/implementation-history | 과거 구현·검증 기록 |
| archive/planning-history | 이전 계획과 당시 판단 |
| archive/operations-and-ui-history | 이전 버전의 배포·UI 기록 |
| archive/visual-evidence | 문서에서 참조하는 목업·브라우저 증거 |
| archive/validation | 과거 테스트 실패 기록 |

일상 작업은 PROJECT_STATE와 ROADMAP부터 시작한다. 아카이브 전체를 다시 읽지 않는다. 회귀 원인이나 당시 판단을 조사할 때만 해당 기능명·단계 번호·PR 번호로 검색한다. 과거 문서의 미완료 표시와 운영 명령을 현재 상태로 사용하지 않는다.
