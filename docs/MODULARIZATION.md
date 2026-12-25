# 모듈화 구조와 변경 지침

## 현재 구조

| 기능 | 주요 파일과 책임 |
|---|---|
| 배당 WTS 조회 | `app/services/toss_wts_annual_report_source.py` 전송, `toss_wts_dividend_report.py` 응답 투영 |
| 배당 일정과 화면 | `app/static/wealth-dividend-forecast-model.js` 일정, `wealth-dividend-feature-controller.js` 조회·화면 연결 |
| 배당 계좌 결합 | `app/static/wealth-toss-dividend-reconciliation.js` WTS 결합·타 계좌 환산·실제 입금 제외 |
| 배당 조회 상태 | `app/static/wealth-dividend-read-state.js` WTS 연간 예상·실제 입금 조회, 소유자·조회 세대 검증, 재시도 |
| 공개 배당 이력 | `app/services/dividend_history_projection.py` 이력 추정, `tiger_distribution_history.py` TIGER 공식 조회·표 파싱 |
| 실현손익 | `app/static/wealth-realized-pnl-feature-controller.js` 화면 제어, `wealth-realized-pnl-view.js` 표시 |
| 부동산 | `app/static/wealth-real-estate-*.js` 계산·자료·화면·폼·매도·시세 책임 분리 |
| 금융 갱신 | `app/static/wealth-financial-refresh.js` 시세·계좌 갱신 후 공통 처리 |
| 기간 조회 | `wealth-period-filter-core.js` 날짜 범위·기간 버튼, `wealth-date-scope.js` 화면별 선택 상태·이동·알림, `wealth-period-header.js` 상단 선택 연결 |
| 시계열 차트 | `wealth-timeseries-period-core.js` 집계 키·그룹화, `wealth-timeseries-presentation.js` 차트 선택·상세 표시 |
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
| M260~M261 | 배당 조회 상태·일정 결합, 로컬 구현·검증 완료, 미병합 |
| M262~M266 | 배당 상세·폼·갱신·API 대조 분리 및 의존성 점검 |

각 단계 원문은 [통합 상세 기록](archive/consolidated-history/MODULARIZATION.md)에 보존한다. 문서에서 `원문`과 단계 번호로 검색한다. M145의 독립 완료 기록은 이번 점검에서 확정하지 않았다. 코드 통합과 실제 서버 검증은 구분하며 최신 결과는 [PROJECT_STATE](PROJECT_STATE.md)를 따른다.

## 이후 변경할 때

| 단계 | 적용 내용 |
|---|---|
| M262 | 실제 배당·이자 기간별 항목 선택과 합계를 상세 뷰의 `actualRows`로 이동. 정렬과 화면 표시 연결은 기존 경로 사용 |
| M263 | 입력창 초기화·환율 조회·세금 미리보기 이벤트를 기존 배당 폼 모듈의 `openDialog`로 이동 |
| M264 | 저장·삭제 후 목록과 요약 갱신을 컨트롤러의 공통 함수로 연결. 계좌 전환 시 후속 갱신 중단 |
| M265 | 숨김 OpenAPI 대조 조회와 표 표시를 `wealth-dividend-api-comparison.js`로 이동. 기존 수동 조회 연결 유지 |
| M266 | 스크립트 의존성, 구문 및 관련 회귀 검사 점검. 검증 결과는 PROJECT_STATE에 기록 |

기존 보존 기록에서 확인한 마지막 단계는 M259다. 이후 기간 선택 공통화는 PR #579, 배당 식별 수정은 PR #580, TIGER 연동은 PR #581로 추적하며 소급하여 별도 M단계로 계산하지 않는다. 이번 후속 모듈화부터 M260을 사용한다.

| 단계 | 변경 전후 책임과 재사용처 | 확인 상태 |
|---|---|---|
| M260 | `wealth-dividend-feature-controller.js`의 WTS·입금 조회 상태를 `wealth-dividend-read-state.js`로 이동. 예상 화면 진입·명시 새로고침·실제 입금 제외가 재사용 | 로컬 구현 완료. 소유자·조회 세대 격리와 실패 후 재시도 검사 완료. 미병합 |
| M261 | 컨트롤러의 WTS 결합·입금 제외 순서를 기존 `wealth-toss-dividend-reconciliation.js`의 `composeForecast`로 이동. 차트·요약·상세·툴팁이 같은 경로 사용 | 로컬 구현 완료. 결합 순서와 기존 결과 동등성 확인. 미병합 |

M260~M261 관련 검사 23건과 하위 검사 6건 통과. 화면 디자인과 공개 API·저장 형식은 유지하며 운영 검증은 남아 있다. 후속 M262~M266의 대상·완료 조건은 [ROADMAP](ROADMAP.md)의 계획을 따른다.

예상 일정의 WTS 교체·타 계좌 환산과 실제 입금 제외 순서를 `wealth-toss-dividend-reconciliation.js`의 `composeForecast`로 통합했다. 화면은 동일한 기준일로 기본 일정을 만들고 현재 소유자의 자료를 전달한다. 차트·요약·상세·툴팁이 같은 결합 경로를 사용한다. 화면과 저장 형식은 유지한다.

배당 화면의 WTS 연간 예상과 실제 입금 조회 상태를 컨트롤러에서 `wealth-dividend-read-state.js`로 분리했다. 화면은 조회 완료 알림과 현재 계좌 범위의 결과만 사용한다. 소유자·조회 세대가 바뀐 응답은 폐기한다. 계좌 변경·재조회·실패 후 재시도 검사와 기존 배당 화면 검사를 수행했다. 화면 디자인과 저장 계약은 유지한다.

기간 선택 후속 점검에서 `wealth-date-scope.js`의 일·주·월·연 경계 계산을 기존 `WealthPeriodFilter.dateRangeForMode`로 연결했다. 조회 상태와 전체 기간 정책은 날짜 선택기에 유지한다. 차트 집계 키는 연속 버킷 생성에 쓰이므로 별도로 유지한다. 화면 디자인과 금융 저장 계약은 변경하지 않았다.

차트에서 기록으로 이동할 때 사용하는 일·주·월·연 키의 날짜 변환과 유효성 검사는 `WealthPeriodFilter.bucketAnchor`가 담당한다. 날짜 선택기는 이를 호출하고 선택 상태와 알림을 관리한다. 잘못된 키와 지원하지 않는 모드는 선택하지 않는다.

계산은 모델·서비스에서, DOM 표시는 뷰에서, 조회·상태 연결은 컨트롤러에서 처리한다. 기존 공통 기간·날짜·숫자·금융 갱신·계좌 상태 소유자를 재사용한다. 계좌·사용자 범위, API·저장 계약과 기존 계산 의미를 보존한다. 실제 변경 경로에 해당하는 테스트와 구문 검사를 선택한다. 새 모듈화 계획은 [ROADMAP](ROADMAP.md)에 기록한다.
