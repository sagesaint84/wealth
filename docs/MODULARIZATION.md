# 모듈화 구조와 변경 지침

## 현재 구조

| 기능 | 주요 파일과 책임 |
|---|---|
| 배당 WTS 조회 | `app/services/toss_wts_annual_report_source.py` 전송, `toss_wts_dividend_report.py` 응답 투영 |
| 배당 일정과 화면 | `app/static/wealth-dividend-forecast-model.js` 일정, `wealth-dividend-feature-controller.js` 조회·화면 연결 |
| 배당 계좌 결합 | `app/static/wealth-toss-dividend-reconciliation.js` WTS 결합·타 계좌 환산·실제 입금 제외 |
| 공개 배당 이력 | `app/services/dividend_history_projection.py` KODEX·Yahoo 이력 추정 |
| 실현손익 | `app/static/wealth-realized-pnl-feature-controller.js` 화면 제어, `wealth-realized-pnl-view.js` 표시 |
| 부동산 | `app/static/wealth-real-estate-*.js` 계산·자료·화면·폼·매도·시세 책임 분리 |
| 금융 갱신 | `app/static/wealth-financial-refresh.js` 시세·계좌 갱신 후 공통 처리 |
| 국민연금 | `app/services/national_pension*.py` 문서·가져오기·계산, `app/static/wealth-national-pension-history-*.js` 이력 처리 |

## 진행 기록 색인

| 단계 | 보존 내용 |
|---|---|
| M1~M129 | 공통 UI, 조회 상태, 계좌·매매일지·초기 금융 책임 분리 |
| M130~M144 | 데이터·계산·출력 분리와 재검증 |
| M146~M195 | 후속 공통화와 보험·연금 화면 정리 |
| M196~M219 | 배당·주식기록·보유종목·히트맵 |
| M220~M239 | 실현손익 화면 |
| M240~M249 | 부동산 화면 |
| M250~M259 | 배당 분석 |

각 단계 원문은 [통합 상세 기록](archive/consolidated-history/MODULARIZATION.md)에 보존한다. 문서에서 `원문`과 단계 번호로 검색한다. M145의 독립 완료 기록은 이번 점검에서 확정하지 않았다. 코드 통합과 실제 서버 검증은 구분하며 최신 결과는 [PROJECT_STATE](PROJECT_STATE.md)를 따른다.

## 이후 변경할 때

계산은 모델·서비스에서, DOM 표시는 뷰에서, 조회·상태 연결은 컨트롤러에서 처리한다. 기존 공통 기간·날짜·숫자·금융 갱신·계좌 상태 소유자를 재사용한다. 계좌·사용자 범위, API·저장 계약과 기존 계산 의미를 보존한다. 실제 변경 경로에 해당하는 테스트와 구문 검사를 선택한다. 새 모듈화 계획은 [ROADMAP](ROADMAP.md)에 기록한다.
