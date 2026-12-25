# 토스 WTS의 OpenAPI 대체 준비

## 현재와 재개 조건

실현손익과 실제 배당·이자는 WTS를 우선 사용한다. OpenAPI 대조 탭은 화면에서 숨겼으며 기존 구현은 보유한다. WTS 사용이 어려워지면 계좌별 API 자료와 계산 범위를 검증하고 다시 연결한다.

## 재사용할 구현

| 용도 | 파일 |
|---|---|
| 기간 실현손익 대조 | `app/services/toss_period_pnl_comparison.py` |
| 잔고 기반 원가 추정 | `app/services/toss_remaining_cost_estimate.py` |
| 종목 식별·표시 | `app/services/toss_comparison_securities.py` |
| 입금 이력 기반 예상 | `app/services/toss_income_forecast.py` |
| WTS 입금 조회·가져오기 | `app/services/toss_wts_income_feed.py`, `toss_wts_income_import.py` |

## 다시 연결하는 순서

1. `index.html`의 `btnTabBrokerTossApi`, `btnTabIncomeTossApi`와 기존 전환 핸들러를 확인한다.
2. API 계좌를 Wealth 계좌와 연결하고 국내·해외 체결과 실제 입금을 확인한다. ISIN·티커·이름과 통화 기준을 통일한다.
3. 검증된 기초 잔고가 있으면 이동평균 원가를 사용한다. 없으면 확인 가능한 매수·매도 이력으로 계산한다. 현재 잔고를 과거 매도 원가로 사용할 때는 이후 체결과 권리 변동을 확인한다. 원가를 확인할 수 없으면 금액을 임의 생성하지 않는다.
4. 부분 매도·추가 매수·전량 매도·비용·세금·통화·기초 잔고 누락을 확인한다. WTS 대조가 가능하면 같은 계좌·기간·통화로 비교한다.
5. 실제 배당·이자는 취소·미결제 제외와 계좌·중복 검사를 거쳐 가져온다. 조회와 장부 저장 권한을 구분한다.

API 과거 입금은 미래 예상의 보조 자료로 사용할 수 있으나 지급 수량이 없으면 주당 금액으로 환산하지 않는다. WTS 연간 예상과 같은 정보가 제공되는 것으로 가정하지 않는다.

계산 조건·화면 계약·과거 대조 범위는 [상세 보존본](archive/consolidated-history/TOSS_API_FALLBACK.md)에 있다. 실제 운영 계좌의 완전한 대체 검증은 남아 있다.
