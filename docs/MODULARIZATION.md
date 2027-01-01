# 모듈화 구조와 변경 지침

## 신규 기능 재사용 점검 기준

신규 구현 전 관련 모듈의 공개 함수와 실제 호출자를 조사한다. 동일 책임은 기존 소유자에 연결하고 필요한 경우 호환 가능한 확장을 검토한다. 새 모듈을 만들 때는 기존 후보로 처리할 수 없는 이유를 기록한다. 전환 후 초기 렌더링·갱신·저장 경로와 남은 참조를 확인한다. 미사용 코드 제거는 실제 호출과 대체 경로를 검증한 뒤 진행한다. 지속 지침과 우선순위는 [AGENTS](../AGENTS.md), [ROADMAP](ROADMAP.md)을 따른다.


[다음 M437~M456 계획](MODULARIZATION_M437_456.md)을 참조한다.

[M427~M436 실행 기록](MODULARIZATION_M427_436_EXECUTION.md)에 검증 결과와 운영 확인 대기를 정리했다.

[다음 M427~M436 계획](MODULARIZATION_M427_436.md)을 참조한다.

[M417~M426 실행 결과](MODULARIZATION_M417_426_EXECUTION.md)에 로컬 검증과 운영 확인 대기를 구분했다.

기존 M1~M346에 후속 70개 기록을 이어 M347~M416으로 통일했다. [단계별 대응표와 M417~M426 계획](MODULARIZATION_M347_426.md)

확정 주봉·월봉은 holding_signals.py에서 거래소별 일봉을 집계하고 holding_chart_patterns.py의 판별 규칙을 재사용한다. [기간별 분석](HOLDING_PERIOD_PATTERNS.md)

holding_signal_benchmarks.py는 시장별 가격지수 조회와 캐시, holding_signal_diagnostics.py는 상대강도·변동성·충돌·이력 계산을 담당한다. wealth-holding-signals.js는 표시 설정과 시장 필터를 적용한다. [진단 기준](HOLDING_SIGNAL_DIAGNOSTICS.md)

신호 백테스트는 holding_signal_backtest.py가 기존 신호 계산을 재사용해 기간별 결과를 집계하고, wealth-holding-backtest.js가 선택과 결과 표시를 담당한다. [계산 계약](HOLDING_SIGNAL_BACKTEST.md)을 참조한다.

`holding_divergences.py`는 가격 고저점과 지표·거래량 비교를 담당한다. 기존 신호 조회, 점수, 설정과 알림 경로에서 재사용한다. [기준](HOLDING_DIVERGENCES.md)

`holding_chart_patterns.py`는 가격 형태와 기준선, `holding_extra_indicators.py`는 추가 지표 계산을 담당한다. 기존 보유종목 조회와 점수 모듈이 결과를 재사용한다. [계산 계약](HOLDING_CHART_PATTERNS.md)

`wealth-dashboard-display-preview.js`는 화면에만 쓰는 계좌·기록 목록을 구성한다. `wealth-layout.js`는 인증 사용자와 조회 범위별 표시 사본을 보관하고 로그아웃 시 삭제한다. 각 조회 모듈은 성공한 응답만 저장하며 사본을 편집·저장 요청에 전달하지 않는다. 절세계좌는 보유종목 표시 모듈의 별도 계좌 투영과 기존 절세계좌 계산·화면을 재사용한다.

국민연금 개인·연도별 추정 저장과 계산 책임은
[국민연금 절세 추정](NATIONAL_PENSION_TAX_ESTIMATES.md)에 정리한다.

## 최근 모듈화 현황

| 범위 | 적용 책임 | 상태와 근거 |
|---|---|---|
| M377~M386 | 금융 화면 조회와 공통 디자인 후속 분리 | PR #629 병합, [실행 기록](MODULARIZATION_31_40_EXECUTION.md) |
| M387~M396 | 조회 신호 격리와 세금계좌 설명 분리 | PR #630 병합, [실행 기록](MODULARIZATION_41_50_EXECUTION.md) |
| M407~M416 | 설정 시스템 업데이트 패널 마크업 분리 | PR #634 병합. [실행 기록](MODULARIZATION_61_70.md) |
| M397~M406 | 예상 배당 조회 세대 선점과 조회·계좌·설정 계약 점검 | PR #632 병합, 로컬 검사 완료. [계획](MODULARIZATION_51_60.md) · [실행 기록](MODULARIZATION_51_60_EXECUTION.md) |

### 최근 책임과 호출 경계

| 소유 파일 | 책임과 재사용 경계 |
|---|---|
| `app/static/wealth-api-client.js` | GET 공유·캐시·freshRead와 세션 보호. 호출자 신호가 있으면 독립 요청으로 처리한다. |
| `app/static/wealth-tax-account-descriptions.js` | ISA·IRP·연금저축·전체 및 계좌별 설명. `wealth-tax-accounts-view.js`가 표시할 값을 사용한다. |
| `app/static/wealth-estimated-dividend-loader.js` | 예상 배당 조회 전 세대·epoch를 확보하고 입금 조회 후 재확인한다. 모드·소유자 변경과 이전 요청의 뒤늦은 진행을 막는다. |
| `app/static/wealth-dividend-read-state.js` | 실제 입금과 WTS 보고서의 소유자·epoch·재시도 상태를 관리한다. |
| `app/static/wealth-settings-system-panel.js` | 시스템 업데이트 패널 마크업. 기존 `WealthSettingsPanels.system()`이 위임한다. |
| `scripts/measure_api_reads.cjs` | 로컬 합성 요청 수·시간 측정용이다. 앱 실행 경로에는 연결하지 않는다. |

M397~M406는 대부분 기존 경계를 확인한 작업이다. 신규 모듈 분리와 계약 점검을 구분한다. 회귀 검사와 측정 조건은 실행 기록에 있으며 실제 공급자·Oracle 검증은 [현재 상태](PROJECT_STATE.md)를 따른다.

향후 작업 순서는 [ROADMAP](ROADMAP.md#모듈화-후속-우선순위), 단계별 상태는 [모듈화 20단계 현황](MODULARIZATION_PLAN_20.md)을 참고한다. 이 문서는 실제 책임 이동과 검증 이력을 유지한다.

`domestic_instruments.security_identifier`는 배당·고배당·세금의 종목 식별 정규화를 담당한다. 기존 `normalize_dividend_code`는 호환 진입점으로 유지한다.

`stock_master_search_candidates.py`는 동기·비동기 검색의 로컬 후보 준비와 공급자 결과 조합을 담당한다. `stock_master_search.py`는 각 방식에 맞는 외부 조회를 호출하고 종목 해석을 유지한다.

보유종목·실현손익·배당 폼은 `wealth-stock-autocomplete.js`의 검색 결과 확인 함수를 재사용한다. 추천 후보와 자동 확정을 구분한다. 서버의 금융 저장과 가져오기 처리는 기존 서비스가 담당한다.

국내 종목 자료의 책임과 단계별 전환 기준은 [국내 종목 자료 모듈화 계획](DOMESTIC_INSTRUMENT_PLAN.md)을 따른다.

국내 종목코드 정규화와 KIND 종목명 색인은 `domestic_instruments.py`가 담당한다. 종목 검색과 IPO 코드 정규화, OpenDART 종목코드 매핑이 이를 재사용한다. DART 고유번호는 별도 식별자로 유지한다. IPO 검색 투영은 `stock_master_ipo_search.py`로 분리했다. 검색과 종목 해석은 새 KIND 스냅샷의 변경 시각을 확인해 재시작 없이 색인을 갱신한다.

KIND 전용 출구 설정은 `app/services/kind_proxy.py`가 소유한다. 고배당 목록, ETF 공시, IPO 일정·기업 목록 클라이언트와 공개 목록 생성기가 `KIND_PROXY_URL` 선택 설정을 사용한다. OpenDART 공시 수집과 자격 판정은 `high_dividend_qualification.py`가 소유하며 HTML 표의 법정 항목과 인접 값을 검증한다.

자동화 사용자 설정 검증과 알림 문구 적용은 `app/services/automation_preferences.py`가 담당한다. 기존 알림 서비스가 문구를 적용하고 접속 갱신은 `wealth-automation-preferences.js`의 세션별 설정을 사용한다.

색상표의 전략 버킷 목록과 저장은 `wealth-planning.js`의 기존 계획 API 연결을 사용한다. 기본 버킷 색상은 `wealth-planning-buckets.js`에서 제공한다. 화면 디자인은 별도 버킷 저장소를 만들지 않는다.

## 화면 디자인 설정

단일 선택 상자의 배경·테두리·포커스와 버튼의 선택 상태는 `wealth-layout-shared-controls.css`에서 관리한다. 화면 디자인 설정은 같은 공통 버튼과 선택 상자를 사용한다. 다중 선택 및 크기 지정 목록은 기존 배치를 유지한다.

보조 설명 크기는 `display_preferences.py`에서 검증·저장하고 `wealth-display-settings.js`가 CSS 변수로 적용한다. 도움말과 안내의 적용 대상은 `wealth-display-settings.css`에서 관리한다.

세부 글꼴 역할도 같은 사용자 설정과 CSS 변수로 관리한다. 아이콘 글꼴은 전용 글리프를 유지하고 공통 아이콘 크기만 조절한다.

`wealth-display-settings.js`는 설정 UI와 공통 글꼴 적용을 담당한다. `wealth-display-settings.css`는 공통 크기 배율과 설정 화면 스타일을 제공한다. 색상은 기존 `wealth-color-preferences.js`와 색상 API를 재사용한다. 사용자별 글꼴 저장은 `app/services/display_preferences.py`가 담당한다.

SVG 차트의 글자 크기 속성도 공통 스타일에서 배율에 연결한다. 차트 개별 설정은 일반 글 배율보다 우선한다. 차트 렌더러는 좌표와 데이터 표시를 계속 담당한다.

## 현재 구조

| 기능 | 주요 파일과 책임 |
|---|---|
| 배당 WTS 조회 | `app/services/toss_wts_annual_report_source.py` 전송, `toss_wts_dividend_report.py` 응답 투영 |
| 배당 일정과 화면 | `app/static/wealth-dividend-forecast-model.js` 일정, `wealth-dividend-feature-controller.js` 조회·화면 연결 |
| 배당 계좌 결합 | `app/static/wealth-toss-dividend-reconciliation.js` WTS 결합·타 계좌 환산·실제 입금 제외 |
| 배당 조회 상태 | `app/static/wealth-dividend-read-state.js` WTS 연간 예상·실제 입금 조회, 소유자·조회 세대 검증, 재시도 |
| 운용사 지급표 | `additional_etf_issuers.py` KIWOOM·PLUS·WON 상품 식별과 지급표, `hana_distribution_history.py` 1Q 공지, `issuer_distribution_history.py` 조회·캐시·KIND 대체 |
| 공개 배당 이력 | `app/services/dividend_history_projection.py` 이력 추정, `tiger_distribution_history.py` TIGER 공식 조회·표 파싱 |
| 실현손익 | `app/static/wealth-realized-pnl-feature-controller.js` 화면 제어, `wealth-realized-pnl-view.js` 표시 |
| 부동산 | `app/static/wealth-real-estate-*.js` 계산·자료·화면·폼·매도·시세 책임 분리 |
| 상세 도움말 | `wealth-ui-help.js`와 `wealth-ui-density.css`의 공통 툴팁 |
| 금융 갱신 | `app/static/wealth-financial-refresh.js` 시세·계좌 갱신 후 공통 처리 |
| 기간 조회 | `wealth-period-filter-core.js` 날짜 범위·기간 버튼, `wealth-date-scope.js` 화면별 선택 상태·이동·알림, `wealth-period-header.js` 상단 선택 연결 |
| 시계열 차트 | `wealth-timeseries-period-core.js` 집계 키·그룹화, `wealth-timeseries-presentation.js` 차트 선택·상세 표시 |
| 국민연금 | `app/services/national_pension*.py` 문서·가져오기·계산, `app/static/wealth-national-pension-history-*.js` 이력 처리 |

## 진행 기록 색인

| 단계 | 보존 내용 |
|---|---|
| M1~M129 | 공통 UI, 조회 상태, 계좌·매매일지·초기 금융 책임 분리 |
| M130~M144 | 데이터·계산·출력 분리와 재검증 |
| M145 | 사용자 빌드·설치 SHA·실계좌 인수 계획. 완료 증거 미확인 |
| M146~M195 | 후속 공통화와 보험·연금 화면 정리 |
| M196~M219 | 배당·주식기록·보유종목·히트맵 |
| M220~M239 | 실현손익 화면 |
| M240~M249 | 부동산 화면 |
| M250~M259 | 배당 분석 |
| M260~M261 | 배당 조회 상태·일정 결합, 로컬 구현·검증 완료, 미병합 |
| M262~M266 | 배당 상세·폼·갱신·API 대조 분리 및 의존성 점검 |
| M267~M271 | 매매일지 조회 상태·환율·행 선택·표 표시 책임 분리 및 의존성 점검. 아래 단계별 기록 참조 |
| M272~M273 | 매매일지 조회 스냅샷 검증과 합성 회귀 검사 |
| M274~M275 | 매매일지 선택 상태와 기간 재조회 처리 통합 |
| M276~M278 | 증권사 가져오기 후 갱신 공통화와 설정 상세 안내 툴팁 |
| M279~M283 | 설정 패널·가계부 계좌 범위·차트 툴팁·투자 탭·상세 도움말 |
| M284 | 가계부 반복 거래 폼 표시 책임 통합 |

각 단계 원문은 [통합 상세 기록](archive/consolidated-history/MODULARIZATION.md)에 보존한다. 문서에서 `원문`과 단계 번호로 검색한다. M145의 독립 완료 기록은 이번 점검에서 확정하지 않았다. 코드 통합과 실제 서버 검증은 구분하며 최신 결과는 [PROJECT_STATE](PROJECT_STATE.md)를 따른다.

## 이후 변경할 때

| 단계 | 적용 내용 |
|---|---|
| M262 | 실제 배당·이자 기간별 항목 선택과 합계를 상세 뷰의 `actualRows`로 이동. 정렬과 화면 표시 연결은 기존 경로 사용 |
| M263 | 입력창 초기화·환율 조회·세금 미리보기 이벤트를 기존 배당 폼 모듈의 `openDialog`로 이동 |
| M264 | 저장·삭제 후 목록과 요약 갱신을 컨트롤러의 공통 함수로 연결. 계좌 전환 시 후속 갱신 중단 |
| M265 | 숨김 OpenAPI 대조 조회와 표 표시를 `wealth-dividend-api-comparison.js`로 이동. 기존 수동 조회 연결 유지 |
| M266 | 스크립트 의존성, 구문 및 관련 회귀 검사 점검. 검증 결과는 PROJECT_STATE에 기록 |

| M267 | 조회 세대·취소·가족·인증 상태 검증을 `wealth-trade-journal-read-state.js`로 이동. 기존 조회 전송 모듈과 연결 |
| M268 | 표시 거래의 토스 환율 보강·취소·실패 시 기존 환율 유지 책임을 `wealth-trade-journal-fx.js`로 이동 |
| M269 | 가족·계좌·기간·검색 필터와 숫자 정렬을 `wealth-trade-journal-rows.js`로 이동 |
| M270 | 페이지 범위와 표 스크롤 감시를 기존 `wealth-trade-journal-view.js`에 연결. 기존 표·카드와 가로 위치 보존 유지 |
| M271 | 스크립트 순서·의존성 목록 및 관련 구문 점검. API·저장·디자인 계약 유지 |

| M272 | 계획·거래 응답의 revision·계좌·가족 일치 검사를 기존 조회 상태 모듈의 readSnapshot으로 이동. 컨트롤러는 검증 후 일괄 반영 |
| M273 | 조회 취소·범위 변경·스냅샷 불일치·환율 실패·정렬·페이지 경계를 합성 검사로 확인 |

| M274 | 선택 ID 추가·해제·표시 범위 정리를 기존 행 모델의 createSelection으로 이동 |
| M275 | 날짜 입력·공통 기간 선택·기존 기간 탭의 재조회 초기화를 reloadPeriod로 통합. 선택 초기화와 조회 순서 유지 |

| M276 | 증권사별 가져오기 후 갱신을 기존 WealthFinancialRefresh.afterBrokerImport로 연결 |
| M277 | 토스 WTS·한국투자·OpenAPI 실현손익과 WTS 배당·이자 호출자를 공통 갱신에 연결. 세션 변경 시 후속 갱신 중단 |
| M278 | 설정의 정적 상세 안내를 공통 WealthUiHelp 툴팁으로 이동. 상태·오류는 본문 유지. 키보드·터치·마우스 지원 |

| M279 | 설정 셸의 API·알림·시스템 마크업과 필드 렌더러를 wealth-settings-panels.js로 이동 |
| M280 | 가계부 계좌·카드의 소유자 필터를 WealthDashboardAccountScope에 연결. 공동 계좌 포함 정책은 호출자가 명시 |
| M281 | 차트 렌더러의 툴팁 생성·포인터·키보드 수명 관리를 wealth-timeseries-tooltip.js로 이동. 확대·이동은 기존 경로 유지 |
| M282 | 투자 기록·히트맵 보기 탭을 기존 WealthIncomeTabsController.bindViewTabs로 연결 |
| M283 | 주식기록·계좌·예적금·가족 관리의 정적 설명을 공통 툴팁으로 전환. 동적 제목과 도움말 노드를 분리 |

M283 합성 화면 증거는 [PC](mockups/record-context-help/record-1280.png)와 [모바일](mockups/record-context-help/record-390.png)에 보존한다. 금융 경고·입력 필수 안내는 본문에 유지한다.

| M284 | wealth-ledger-screen-controller.js의 반복 거래 입력 채우기·수정 취소를 기존 WealthLedgerRecurringView.createForm으로 이동. 추가·수정 후 초기화가 같은 소유자를 사용 |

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

## M285~M294 일괄 적용

| 단계 | 변경 책임과 실제 호출자 |
|---|---|
| M285 | 카드 수정·초기화 표시를 WealthLedgerFormView.card로 이동 |
| M286 | 카드 결제 대화상자 초기값 표시를 같은 card 소유자로 이동 |
| M287 | 거래 유형·결제수단 표시를 WealthLedgerFormView.transaction으로 이동 |
| M288 | 거래 잔액 미리보기를 transaction에 연결 |
| M289 | 거래 카테고리 선택을 transaction에 연결 |
| M290 | 반복 거래 결제계좌 표시 전환을 WealthLedgerRecurringView.createForm에 통합 |
| M291 | 알림 이력 펼침 상태와 저장을 wealth-settings-notification-history.js로 이동 |
| M292 | 파일 선택 표시를 WealthLedgerFormView.file로 이동 |
| M293 | 가계부 화면 호출자·스크립트 의존성·캐시 버전과 합성 미리보기 허용 목록 갱신 |
| M294 | 관련 검사 50건, 가계부 요청 경계 Chrome 10건, 설정·탐색 Chrome 3건 통과 |

기존 wealth-ledger-screen-controller.js는 실제 화면과 폼 연결을 담당한다. 새 파일 wealth-ledger-form-view.js는 카드·거래·파일 선택 표시를 담당한다. 반복 거래·설정 이력은 기존 모듈을 재사용한다. 화면 디자인·API·계산·저장 계약은 유지했다.

## M295~M304 가계부 선택 표시 정리

M295~M302에서 거래 계좌·카드·반복 거래 계좌의 표시 책임을 wealth-ledger-screen-controller.js에서 wealth-ledger-account-options-view.js로 이동했다. 은행 잔액, 예적금 불입액, 증권 예수금, 카드 연결계좌·미결제액 메타데이터를 같은 표시 소유자가 준비한다. 기존 WealthSelectOptionsView와 WealthDashboardAccountScope를 재사용한다.

M303은 실제 호출자·의존성·미리보기 허용 목록·캐시를 연결했다. M304는 관련 정적·동적 검사 32건과 가계부 Chrome 요청 경계 10건을 통과했다.

이번 변경은 기존 선택 표시의 책임 이동이며 자료 우선순위·가족 범위·계산·저장·화면 디자인을 유지한다. 계좌 자료 준비를 여러 화면이 공유하는 추가 모델은 아직 도입하지 않았다.

## M305~M314 공통 옵션 준비 적용

기존 WealthBankAccountOptions에 순수 함수 entries를 추가했다. 기존 은행 선택 render와 가계부 카드 결제계좌 선택이 같은 옵션 준비 경로를 사용한다. 화면별 이름·소유자 표시·잔액 문구·메타데이터는 콜백으로 유지한다. 금융 계산과 저장은 수행하지 않는다.

M305~M310은 함수와 두 호출자 연결, M311~M312는 스크립트 의존성과 캐시 갱신, M313~M314는 검증과 문서 정리다. 최초 의존성 검사에서 로딩 순서 오류 1건을 발견해 수정했다. 재검사 27건과 가계부 Chrome 요청 경계 10건 통과. 화면 디자인은 유지한다.

## M315~M324 계좌 옵션 호출자 확대

M315는 WealthBankAccountOptions.entries의 선택값 지원이다. M316~M318은 거래 은행·예적금·증권 계좌, M319~M320은 반복 거래 은행·증권 계좌를 같은 순수 옵션 준비 함수로 연결했다. 기존 은행 선택과 카드 연결계좌를 포함해 실제 다중 호출자가 사용한다.

M321~M322에서 계좌 ID·잔액 메타데이터·표시명·소유자 문구와 자료 우선순위를 보존했다. M323은 캐시와 구문 점검, M324는 관련 회귀 32건·가계부 Chrome 요청 경계 10건과 문서 갱신이다. 새 파일 추가 없이 기존 모듈을 재사용했으며 화면 디자인·저장 계약은 유지했다.

## M325~M326 카드 선택과 폼 이벤트 수명

M325는 카드 선택의 표시명·미결제액·연결계좌 메타데이터 준비를 기존 WealthLedgerCardsView.selectionEntries로 이동하고 가계부 계좌 선택 호출자를 연결했다.

M326은 금액 입력 이벤트를 WealthLedgerFormView.bindBalancePreview에 연결했다. 재열기 시 기존 리스너를 취소하고 다시 연결해 하나의 미리보기 리스너를 유지한다. DOM dataset 표식에 의존하던 연결은 제거했다.

관련 검사 30건과 Chrome 가계부 요청 경계 10건 통과. 계산·저장·화면 디자인을 유지한다.

## M327~M336 통합 점검과 책임 보완

| 단계 | 실제 결과 |
|---|---|
| M327 | M285 이후 로컬 누적 변경과 호출자 확인 |
| M328 | 카드 선택·결제 표시의 이름 중복 확인 |
| M329 | WealthLedgerCardsView.cardName을 선택·결제 두 호출자에 연결 |
| M330 | 설정 이력 펼침 초기화를 create 내부 bindEvents로 이동 |
| M331 | 설정 이력 이벤트를 AbortController로 재연결하고 기존 리스너 취소 |
| M332 | 금액 입력 재바인딩 시 최신 리스너 1개만 호출되는 합성 검사 통과 |
| M333 | 기존 가족 범위·계좌 옵션 및 요청 경계 검사 통과 |
| M334 | 카드·폼·설정 캐시 버전, 의존성과 JS 구문 확인 |
| M335 | 설정·도움말·탐색 Chrome 7건, 가계부 요청 경계 10건 통과 |
| M336 | 현재 상태와 후속 점검을 문서화 |

관련 회귀 54건과 재바인딩 검사 2건도 통과했다. 이번 단계 중 조사·검증 단계는 별도 기능 구현으로 계산하지 않는다. 새 모듈 추가 없이 기존 책임 소유자와 호출자를 보완했으며 화면 디자인·계산·저장 계약을 유지했다.

## M337~M346 가계부 분석 표시 책임 정리

M337에서 남은 화면 컨트롤러의 책임을 확인했다. M338~M339는 카테고리 지출과 실패 시 추이 대체 표시를 wealth-ledger-analysis-view.js로 이동했다. M340은 기간 제목·선택 가능 월의 기존 정책을 보존했다. M341은 요약 카드 표시를 같은 분석 뷰로 연결했고 M342는 기존 컨트롤러를 화면·폼 연결자로 유지했다.

M343은 스크립트 의존성·캐시·미리보기 연결, M344는 기존 소스 검사의 새 소유자 연결이다. 최초 정적 검사 실패 1건은 검사 입력이 이전 파일만 읽어서 발생했고 새 분석 뷰를 포함한 뒤 통과했다. M345에서 관련 회귀 40건·단일 차트 소유자 Chrome 8건 통과. M346은 책임과 현재 상태를 문서화했다.

계산·저장·화면 디자인은 유지했다. 새 분석 뷰는 가계부 전용 표시 책임이며 여러 화면의 공통 계산기로 사용하지 않는다.

## 세금 화면 책임

wealth-tax-workspace-model.js는 기존 상품 모델의 이력 투영과 기본 세액 예상, wealth-tax-workspace-view.js는 개인별 입력·두 탭·표시를 담당한다. 연금보험 컨트롤러는 원본 자료를 전달한다. 기존 금융소득 도구는 올해 탭의 상세 영역에 유지한다. 공통 툴팁과 기존 연금·노란우산 모델을 재사용한다.

세금 입력 저장은 app/services/tax_workspace.py, HTTP 연결은 기존 savings_pension 라우터가 담당한다. 특례 계산은 기존 tax 모듈을 호출하고 계산 규칙을 새로 복제하지 않는다.


## 금액 입력 표시 공통 적용

`wealth-money-input.js`에 `groupAmount`와 숫자 원본·표시 입력의 연결을 통합했다. 국민연금 이력의 중복 쉼표 포맷은 이 함수를 호출한다. 순자산·주식기록·보유종목·리밸런싱·예수금·은행·보험·연금의 기존 폼과 저장 컨트롤러를 유지하며 공통 스캔으로 실제 연결한다. 개별 화면에 새 저장 파서를 추가하지 않았다. 상세 계약과 PC·모바일 증거는 [UI_AND_PORTFOLIO](UI_AND_PORTFOLIO.md#공통-금액-입력-표시)에 정리했다. 이번 작업은 별도 M 단계 번호를 부여하지 않은 사용자 요청 UI 개선이다.

## 자동화 목록 조회

`app/services/automation/inventory.py`가 기존 예약 실행 상태에 연동·상품·이벤트 작업을 투영한다. `status.py`의 안전한 실행 결과 투영을 재사용하고 설정 화면은 기존 관리 위치를 안내한다. 스케줄러와 금융 저장 책임은 변경하지 않는다.

## 금융 서비스 추가 분리

`portfolio_import_reader.py`는 보유종목 업로드 열과 파일 읽기를, `dividend_capital_evidence.py`는 감액배당 근거와 정정 불확실성 판정을 담당한다. `trade_journal_import_policy.py`는 부분 응답 차단과 이전 매수 방식 추론을 담당한다. 저장과 네트워크 호출은 기존 서비스에 남긴다.

배당 공시 조회 상태의 사용자 표시 문구는 `wealth-dividend-screen-model.js`의 `disclosureStatus`가 담당한다. 배당 화면 컨트롤러는 조회와 알림 실행을 담당한다.

`wealth-date-scope.js`의 `selectChartBucket`은 필터 모드와 차트 집계 모드를 구분한다. 전체·직접 선택은 유지하고 시계열 상세 선택은 기존 presentation이 담당한다.

배당 조회 스냅샷 접근 시 현재 소유자와 조회 세대를 함께 확인하고, 오래된 응답의 조회 표식을 해제한다. 관련 조회·매매일지 검사 8건 통과.

매매일지 요청 전후에 현재 조회 세대와 취소 신호를 검사한다. 이전 화면의 쓰기 요청이 새로 시작되는 것을 차단하고 늦은 권한 오류가 새 화면을 초기화하지 않도록 한다. 이미 서버에 전달된 쓰기는 취소로 되돌릴 수 없어 기존 재조회·저장 확인 절차를 유지한다. 관련 검사 13건 통과. 브라우저·운영 검증은 미실행이다.

공통 `WealthFormat.formatDecimalKoKr`를 배당 세금 미리보기와 시계열 최신 금액·변화 표시에서 재사용한다. 통화별 소수 자릿수를 유지한다. 관련 검사 20건과 JS 구문 검사 통과. 화면 디자인은 변경하지 않았다.

배당·실현손익 저장 시 공통 저장 보호의 `tryStart`로 중복 제출을 차단한다. 실현손익 폼의 이벤트는 같은 요소에 한 번만 연결한다. 관련 검사 13건과 JS 구문 검사 통과. 실제 저장 요청은 실행하지 않았다.

접속 시 자동 갱신 설정의 조회 세대를 관리한다. 설정 저장 뒤 늦게 도착한 이전 조회가 새 설정을 덮어쓰지 않도록 했다. 설정·알림·자동화 관련 검사 17건과 JS 구문 검사 통과. 실제 외부 알림 발송은 실행하지 않았다.

OpenDART 배당 결정 목록 조회·페이지 처리·정정 진단을 `dividend_decision_lookup.py`로 분리했다. 기존 진입점과 공시 원문 해석 계약을 유지한다. 관련 공시·복구·캐시·화면 계약 검사 133건과 하위 검사 72건 통과. 외부 실시간 조회는 실행하지 않았다.

## KIND ETF 파서 호출 정리

`additional_etf_issuers.py`가 조회 진입점 대신 `etf_kind_parsing.py`의 HTML 행 파서를 직접 사용한다. 조회·캐시·요약 반영은 각 전용 모듈에 연결하고 공개 파싱 함수는 기존 진입점에서도 제공한다. 순환 의존 가능성을 줄이는 내부 변경이며 Python 구문과 diff 검사를 확인했다.

## 정적 자산 계약 후속 점검

`test_release_version.py`에서 CSS·JS 경로 중복을 검사하도록 보완했다. 정적 파일 존재와 참조 중복은 직접 대조했다. 동적 검사와 대시보드 시작 순서 재현은 남아 있다.

## API 응답 세션 보호

공통 API 클라이언트에서 요청 시작 시 세션을 캡처한다. 이전 세션의 401은 취소 오류로 전달하고 현재 세션의 401은 기존 로그인 이동을 유지한다. 합성 회귀 검사 파일을 추가했으며 동적 실행은 남아 있다.

## 시작 조회 세션 수명

API 클라이언트가 세션 초기화 시 캐시 세대와 시작 조회 재사용 상태를 함께 재설정한다. 인증 해제 이벤트는 기존 화면 연결부에서 초기화를 요청한다. 합성 회귀 검사를 추가했다.

## 응답 본문 세션 경계

공통 API 클라이언트는 GET 본문 파싱 후 요청 세션을 재확인한다. 이미 서버에 반영됐을 수 있는 쓰기는 성공 응답을 유지해 저장 여부를 오인하지 않도록 한다.

## 명시적 새 조회 계약

공통 API 클라이언트에서 명시적 새 조회 옵션을 처리한다. 일반 GET의 중복 요청 합치기는 유지하고 새 조회 응답은 앱 캐시에 저장하지 않는다.

## 새 조회와 이전 캐시 경합

API 클라이언트에서 명시적 새 조회는 같은 키의 이전 요청을 캐시 저장 대상에서 제외한다. 일반 조회의 캐시 저장 시 현재 진행 중 요청의 동일성을 검사한다. 합성 회귀 검사를 보완했다.

## 변경 범위 회귀 확인

세션 보호·KIND ETF·초기 자산 관련 52건 통과. 지연 응답 테스트는 고정 마이크로태스크 대기 대신 본문 읽기 시작 신호를 사용한다.

## 조회 계약 통합 검증

브라우저 no-store와 앱의 freshRead를 구분했다. 일반 no-store 요청은 저장된 앱 캐시를 사용하지 않으며 진행 중 요청은 합칠 수 있다. 명시적 새 조회는 이전 요청과 캐시 저장을 분리한다. 통합 4,988건과 실패 화면 재검사를 통과했다.

## 공통 디자인 후속 책임

wealth-design-consistency.css는 기존 글꼴·테마 변수 위에서 반응형 카드, 입력·갱신 메뉴, 설정 배치와 차트 상태별 높이를 관리한다. wealth-layout.js는 메뉴 닫힘과 키보드 처리를 담당하며 기존 갱신 함수는 변경하지 않는다. wealth-format.js는 공통 통화 문자열을 관리하고 은행 요약과 계좌 요약이 formatWon을 재사용한다. wealth-timeseries-chart-renderer.js가 데이터 없음과 0원 상태를 표시하고 기존 집계와 상세 선택은 유지한다. [화면 증거](SCREEN_AUDIT_627.md#공통-디자인-후속-적용).

실현손익 폼은 wealth-pnl-property-form.js가 부동산 선택·계산을, wealth-pnl-asset-fields.js가 유형별 표시를 담당한다. 기존 wealth-pnl-asset-form.js는 호출 계약을 유지한다. wealth-income-record-currency.js의 updateAmountFields를 배당과 실현손익이 사용하며 배당 수정 시 기존 환산액 보존 조건을 유지한다. 화면 디자인과 API 계약은 변경하지 않았다. JS·JSON 구문과 diff를 확인했다. 다음은 종목·계좌 이벤트 연결 점검이다.

수입 폼의 계좌 옵션·선택은 wealth-income-account-controls.js가 담당한다. 선택 요소별 한 번만 연결하고 재연결 시 대상 폼을 갱신한다. 저장 시 종목 조회와 입력 변경·창 닫힘 검증은 wealth-income-stock-resolution.js가 담당한다. 실현손익 코드 입력은 wealth-stock-autocomplete.js의 기존 보유종목 매칭을 재사용한다. 화면 디자인과 저장 API 계약은 유지했다.

wealth-stock-autocomplete-catalog.js는 기존 목록 우선순위와 최근 선택·데이터리스트를, wealth-stock-search-model.js는 로컬 후보와 코드별 후보 병합을 담당한다. wealth-stock-search-lifecycle.js는 요청 세대·디바운스·입력 변경 검증을, wealth-stock-suggestion-view.js는 후보 표시와 키보드 이동을 담당한다. 기존 wealth-stock-autocomplete.js가 호출과 선택 적용을 연결한다. 보유종목·배당·실현손익이 같은 진입점을 유지한다.

wealth-stock-identity.js가 종목 검색 요청, 정확 일치 판정, 혼합 국내 코드 판별을 소유한다. wealth-stock-autocomplete.js의 기존 확인 진입점은 호환용으로 유지한다. wealth-account-selection.js는 보유종목·배당·실현손익의 계좌 선택 시 증권사·계좌명·소유자 채우기를 담당한다. 수동 계좌 변경 및 소유자 검증은 보유종목 폼이 유지한다.

## 보유 폼 책임 이동

`wealth-holding-record-actions.js`가 보유종목 저장·파일 가져오기 이벤트와 중복 제출 보호를 담당한다. `wealth-holding-form-controller.js`는 계좌 필드와 연결을 유지한다. `wealth-form-read-scope.js`는 보유·수입 폼에서 입력 변경과 대화상자 닫기 이후 종목 조회 결과를 폐기한다. API와 금융 계산 계약은 유지한다.

상세 검증은 [실행 기록](MODULARIZATION_EXECUTION.md), 이후 우선순위는 [M377~M386](MODULARIZATION_31_40.md)를 참고한다.

## M387~M396 책임 이동

세금계좌 필터 및 계좌 설명은 `wealth-tax-account-descriptions.js`가 생성하고 기존 뷰가 재사용한다. `wealth-api-client.js`는 호출자별 취소 신호가 있는 요청을 독립 처리한다. 신호가 없는 요청의 공유·캐시는 기존 정책을 유지한다. [실행 기록](MODULARIZATION_41_50_EXECUTION.md)을 참고한다.
## 보유종목 신호 점수

`holding_signal_scores.py`가 방향별 점수 계산을 담당한다. `holding_signals.py`는 완료된 거래일 자료를 전달하고 화면은 반환된 점수와 근거를 표시한다. [계산 기준](HOLDING_SIGNAL_SCORES.md)

## 포트폴리오 저장 영역 분리

`portfolio_domains`가 IPO 청약, 자산관리 계획, 은행·예적금·보험·부채·부동산의 별도 저장을 담당한다. 증권계좌·보유종목과 공통 환율·표시 설정은 포트폴리오에 유지한다. 기존 호출자는 금융 JSON 읽기에서 복원된 호환 구조를 받는다. 저장 시 도메인 객체를 먼저 기록하고 포트폴리오 참조를 원자적으로 교체한다. 해시 불일치·참조 누락은 읽기와 쓰기를 중단한다.

기존 파일은 `python -m app.services.migrate_portfolio_domains`로 점검하고 `--apply`로 변환한다. 변환 전후 호환 읽기 값이 같아야 한다. 구버전은 새 참조 형식을 이해하지 못하므로 새 코드와 데이터 형식을 함께 배포해야 한다. 전체 개인 데이터 삭제 시 이전 도메인 객체도 정리한다. 일반 수정 중 생성된 이전 객체는 복구를 위해 유지한다.
