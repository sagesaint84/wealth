# 다음 모듈화 및 개선 작업 계획 — 70~84단계

> 70~84단계 로컬 변경과 전체 계획 대비 남은 범위는 [84단계](../modularization/84.md)에 기록했다. 아래 계획은 작업 이전 기준이다.

## 1. 현재 기준과 확인 상태

- main: 96487cd6dd4c445fd6856594b77bc8a84d432530 · [PR #480](https://github.com/sagesaint84/wealth/pull/480) 병합 완료. 후보 커밋 a74396e, 변경 파일 74개(단계 기록 15개 및 변경 이력 포함).
- 조회 당시 로컬·원격 브랜치는 main만 존재하며 미커밋 변경은 없었다.
- 앱 버전 v2.2.1, 정적 자산 리비전 2.2.1-modules7. 정식 v2.2.2는 검증 후 릴리스 후보로 검토한다.
- [69단계 누적 검증](../modularization/69.md)에서 기본 정적 검증은 PASS였다. 합성 금융 회귀, 실제 브라우저, 성능, 실제 증권사, 이미지 빌드·게시 및 Oracle 반영은 PENDING이다. 이미지 빌드와 배포는 사용자가 확인한다.
- 이번 작업은 코드 및 문서 점검과 계획 작성이다. 아래 개선은 아직 구현하지 않았으며 실제 금융 결과와 성능을 측정하지 않았다.
- 이전 55~69단계의 작업 전 계획은 [보관본](../archive/MODULARIZATION_PLAN_55_69.md), 완료한 범위는 [단계별 기록](../modularization/README.md)에 유지한다.

## 2. 지금까지 분리된 주요 책임

PR #479 및 PR #480의 소스 행 수를 직접 비교했다. 호출자에서 책임이 실제로 이전되었음을 확인했으며 새 모듈에 이동한 코드를 고려해 프로젝트 전체 코드 삭제량으로 해석하지 않는다.

| 기존 파일 | #479 | #480 | 이동한 책임 |
|---|---:|---:|---|
| broker_realized.py | 917 | 54 | 4개 증권사의 독립 라우터 및 공통 조립 |
| ipo_web_actions.py | 974 | 20 | 웹 액션 조회·실행·매도 연결·공통 표시 |
| ledger.py | 1,057 | 862 | 스프레드시트 파싱을 저장에서 분리 |
| trade_journal_import.py | 763 | 608 | 상세 체결 확인과 수집 범위 |
| ipo/historical_import.py | 808 | 522 | 후보 정규화, 근거 및 중복 판별 |
| ipo/historical_backfill.py | 840 | 716 | 상장 자료 색인·근거 일치 |
| ipo/source_discovery.py | 942 | 806 | NPay 일정 및 취소 근거 해석 |
| toss_wts_login.py | 922 | 892 | 사용자별 인증 메타데이터 I/O |
| pnl_records.py | 779 | 611 | 기간별 실현손익 집계 |
| wealth-real-estate-feature-controller.js | 847 | 644 | 부동산 매각 워크플로 |
| wealth-ledger-feature-controller.js | 836 | 702 | 카드 등록·조회·결제 워크플로 |

## 3. 코드 근거와 개선 우선순위

다음은 현재 소스에서 확인된 구현 특성과 그에 따른 회귀·개선 후보다. 운영 장애가 재현됐다는 의미는 아니다.

| 우선 | 현재 코드 근거 | 개선 방향 및 확인 기준 |
|---|---|---|
| P0 | historical_fx_lookup.py의 legacy_fx_quote는 과거 첫 날짜 이전을 미래값으로, 캐시가 없으면 기본값으로 반환한다. 실제 저장 서비스인 pnl_records.py와 dividend_records.py 일부는 숫자 환율 API를 사용한다. | 원본 거래 환율, 거래일 이전 환율, 사용자 입력, 미래/기본 대체 및 미확인을 기록·조회에서 구분. 기존 원본 및 환산액 비교 후 저장 정책 확정. 휴일·결측·재조회·과거 기록 보존 확인. |
| P0 | web_finance.py의 fetch_fx_rate_usd_krw는 공급자 조회 실패 시 1385.0을 반환한다. 증권계좌 목록·저장 및 절세계좌 화면에 1400 대체가 남았다. | 실제 시세, 실패, 마지막 정상값과 대체값을 공통 출처/기준시각과 함께 전달. 조회 실패가 정상 환율 또는 평가액을 잘못 갱신하는지 검증하고 기존 표시 계약 보완. |
| P0 | portfolio_account_dashboard.py는 cash_known_currencies/cash_source를 반환하지만 wealth-dashboard-owner-model.js가 cash_krw 또는 cash를 truthy 방식으로 선택하는 경로가 있다. 실제 0원이 과거 cash 값으로 대체될 수 있다. 화면별 합계에도 미확인 통화 정보는 아직 전파되지 않는다. | 명시적인 0원과 미확인을 구별하고 서버/가족 집계/증권계좌/절세계좌의 현금 합계 계약을 정리. 다계좌·구자료·결측/비정상 값 합계 비교. 사용자에게 필요한 경우 기존 영역에 미확인 상태를 표시. |
| P0 | 공통 증권사 가져오기 완료 함수는 completed_indices 정합성을 검사한 뒤 유효하지 않으면 전체 합계 방식으로 처리한다. 부분 성공 시 제출 행의 선택을 해제한다. | 위치가 없는 구버전과 잘못된 위치 정보를 보낸 응답을 명확히 처리. 제외/보류 행 재선택 및 새로고침, 일부 성공 후 재시도·이미 저장 행 결과 검증. 5개 공급자 실제 호출 계약 확인. |
| P0 | ledger.py의 _commit_ledger_and_portfolio 및 거래·카드 정산·반복 거래 변경은 계속 한 서비스에 있다. wealth-ledger-card-controller.js의 refreshLedgerCardsList는 요청 당시 owner를 기억하지만 응답 후 getData()에 결과를 대입할 때 현재 조회 범위를 확인하는 조건이 보이지 않는다. | 잠금·보상 복원·균형 및 사용자 격리를 먼저 검증. 가족 전환/계좌 변경 동안 늦은 카드 응답과 제출 대상 상태를 보호. 원장 변경 책임 분리. |
| P1 | resolve_period_rates는 dict의 최상위만 확인하고 조회 중 최초 cache 쓰기 및 data.settings 갱신도 수행한다. | 기간 수익률 값/종목 데이터 형식 검증, 기존 설정과 캐시 우선순위 보존. 조회 진입점과 파일 생성/갱신 소유권 분리, 손상·동시 읽기/쓰기·빈 cache 확인. |
| P1 | trade_journal_import.py의 수동 확인·수집 체크포인트·검토·확정 저장과 daily_close/dispatcher의 실행 및 알림이 여전히 큰 단위다. | 주문 식별·분할 조회·확인·확정 저장·이어받기 흐름을 분리, 사용자의 수수료/세금 차이 무시 정책 유지. 자동 마감 재시도·중복 알림과 이전 기록 보존 검증. |
| P1 | ipo/source_discovery.py에 NPay 누락 일정 재조정·상장 완료 조사·시장 반영이 있으며 historical_backfill/ historical_import는 미리보기 이후 확정 흐름을 가진다. | 읽기·근거·미리보기·확정 저장과 사용자 신청 관계를 구분. 취소/상장 완료/과거 자료·시장 저장의 회귀 확인. |
| P1 | toss_wts_login.py의 인증 시작, QR 확인, 종료/타임아웃·정리가 한 서비스에 남아 있고 toss_openapi.py 등의 인증 및 요청 보호도 별개다. | 기존 인증 가드·사용자 경로를 유지하면서 시도 상태/프로세스/확인 결과/종료를 분리. 취소·타임아웃·디스크 오류·재로그인·사용자 간 격리를 확인. |
| P1 | stock_search_parser.py는 국내 Naver 링크의 6자리 영문 혼합 코드를 인식한 뒤 일반 경로에서 여전히 한글 명칭으로 원화 판정을 한다. stock_master.py는 별칭·종목 검색·저장을 함께 조정한다. | 공급자 시장/통화 식별자 우선, 동일 코드/한글 해외 종목/국내 영문 혼합 코드·상장ETF를 비교하며 구자료 및 미확인 처리. |
| P2 | calendar는 기존 generation과 revision 비교가 있으나 청약 신청 자료를 금융 달력 조회 전에 매번 기다리고 최신 조회 실패 시 빈 배열로 바꾼다. | 적용 시 필요한 신선한 청약 자료의 호출 범위를 검토한다. 조회 중·실패·빈 결과 상태를 구별하고 빠른 월/가족 선택 변화에서 최신 응답만 반영. 실제 호출 수와 화면 체감 시간 비교. |
| P2 | app/static/index.html은 3,792행이고 site_files.py에서 FileResponse로 직접 제공된다. CSS와 classic script는 현재 로딩 순서를 가정한다. | HTML 페이지·모달·로딩 계약을 분리할 수 있는 방식을 먼저 검토. 정적 테스트, PWA, 신규/구버전 캐시 및 접근성을 포함해 동등한 결과를 확인하고 설계 확정 후 적용. |

## 4. 남은 큰 파일 및 책임 후보

main 96487cd에 추적된 UTF-8 파일 행 수를 측정했다. 우선순위는 금융 영향과 변경 위험을 기준으로 판단한다.

| 파일 | 줄 수 | 분리 후보 |
|---|---:|---|
| app/static/index.html | 3,792 | 페이지/모달 마크업, 자산 로딩 계약 |
| app/services/toss_wts_login.py | 892 | QR 확인/프로세스 종료/인증 시도 상태 |
| app/services/ledger.py | 862 | 원장 거래/카드/정기 거래/저장 조정 |
| app/static/wealth-realized-pnl-feature-controller.js | 858 | 기간/목록, 입력/저장, 차트 제어 |
| app/services/ipo/source_discovery.py | 806 | 일정 재조정/완료 상장 및 시장 저장 |
| app/static/wealth-trade-journal.js | 804 | 조회/보류·동기화·계획 수정·선택 |
| app/static/wealth-dividend-source.js | 787 | 출처 표시/연결 상태 및 공식자료 UI |
| app/static/wealth-dividend-feature-controller.js | 784 | 예상/실제 배당 입력·저장·월별 상태 |
| app/services/stock_master.py | 783 | 시장별 종목 식별/검색/캐시 |
| app/static/wealth-investment-feature-controller.js | 781 | 히트맵/보유종목·기록 입력 이벤트 |
| app/static/wealth-dashboard-owner-model.js | 767 | 계좌/가족 범위/자산 합산 |
| app/services/toss_openapi.py | 750 | 인증·계좌·주문별 요청 |
| app/services/savings.py | 737 | 납입·이자·예적금 기록/자동 갱신 |
| app/services/dividend_intelligence.py | 718 | 출처 조회/예상배당/계산 상태 |
| app/services/ipo/historical_backfill.py | 716 | 공급자 조회/미리보기/확정 |
| app/static/wealth-ledger-feature-controller.js | 702 | 거래·정기 지출·입력/저장 |
| app/services/kb_openapi.py | 694 | 토큰/조회·오류/페이지 |
| app/services/automation/dispatcher.py | 690 | 실행 대상 결정·실행·실패/재시도 |
| app/static/wealth-financial-income-what-if.js | 689 | 입력·시나리오 상태/결과 |
| app/services/automation/execution_state.py | 664 | 실행 잠금/상태 전이/재시도 |
| app/services/tax/financial_income.py | 652 | 금융소득 정규화·합산·검증 |
| app/routers/toss_wts_feed.py | 652 | 실현손익과 배당·이자 읽기/가져오기 |
| app/services/web_finance.py | 649 | 주가/지수/환율 요청/상태 |
| app/static/wealth-timeseries-unified.js | 646 | 공통 시계열 호출·이벤트 조정 |
| app/static/wealth-real-estate-feature-controller.js | 644 | 부동산 목록·등록·시세 제어 |
| app/static/wealth-insurance-pension-feature-controller.js | 617 | 연금·보험 조회·입력/저장 |
| app/services/pnl_records.py | 611 | 매매 원본/환율·금융 저장 |
| app/services/trade_journal_import.py | 608 | 주문 검토/확정/자동수집 체크포인트 |
| app/static/wealth-calendar.js | 606 | 청약·금융 달력 요청 및 표시 |

CSS의 투자·금융 계좌 화면 모듈(727행), 테마 모듈(722행), 은행·부동산 모듈(667행)도 공통 토큰·컴포넌트·화면 예외 분류 후보로 유지한다. 기존 WealthFormat, WealthDateHelper, WealthPeriodFilter, WealthDialogShell, WealthOperationFeedback, WealthSortableTableView, 공통 시계열 모듈 및 wealth-emoji.css를 우선 활용한다.

## 5. 다음 진행 순서 — 70~84단계

| 단계 | 우선 | 작업 범위 | 완료 기준 |
|---|---|---|---|
| 70 | P0 | 누적 #480 합성 금융 및 UI 회귀 기준 확정 | 기존 테스트 및 운영 확인 범위, 실패/미실행 증거, 기존 금융 합계 기준 확보 |
| 71 | P0 | 거래 환율 출처, 대체·고정 환율 및 시세 최신성 계약 | 실제/이전/대체/미확인 구분, 원본 환산 및 기존 금액 보존, 실패 시 갱신 정책 확인 |
| 72 | P0 | 예수금 0/미확인·가족 평가와 공통 자산 유형 | 서버·홈·주식·계좌·절세계좌 집계 비교, 직접 계좌·과거 계좌 ID·공급자 키·미확인 등 귀속 근거 및 유효한 0원 확인 |
| 73 | P0 | 증권사 가져오기 행별 결과 및 실패·중복·권한 | 신규/중복/제외/부분 성공, 결과 위치와 저장 내역 일치, 실제 대상 계좌 확인 및 토스 실현손익·배당 흐름 분리 |
| 74 | P0 | 가계부 거래/카드/정기 거래 및 저장·UI 경계 | 금융 잠금·실패 복원·동시 저장·조회 범위/늦은 응답·사용자 격리 |
| 75 | P1 | 매매일지 보류/저장/자동수집 및 화면 동작 분리 | 미세 차이와 수수료/세금 무시 정책, 실제 불일치 보류, 체크포인트 재시도 및 기록 일치 |
| 76 | P1 | 자동 마감/자동화 실행 상태·알림 분리 | 실행 대상/중복 실행·실패/재시도, 금융 기록 및 알림 중복 방지 |
| 77 | P1 | IPO 일정 재조정·완료 상장·과거 기록 저장 | 공식 증거·신청 연결 권한, 일정 취소/상장 완료/확정·과거 후보 회귀 |
| 78 | P1 | 토스 인증·QR 결과·프로세스 및 증권사 요청 공통화 | 사용자별 세션·권한, 취소/시간 초과/재로그인·실패 복원 |
| 79 | P1 | 주식/ETF 시장 식별·주가/지수·기간 캐시 관리 | 다중 시장 코드/통화와 종목 매핑, 조회/수집 캐시 경계, 손상/동시 갱신 |
| 80 | P1/P2 | 실현손익·배당·금융소득 자료/입력/화면 분리 | 기존 원장 합계·공식 출처·확정 입력·기간 선택, 공통 표시 및 계산 연결 |
| 81 | P2 | 주식 포트폴리오·히트맵·보유종목, 부동산·예적금·연금/보험 컨트롤러 분리 | 가족/계좌 필터, 목록과 입력/저장, 기존 계산 및 차트 이벤트 보존 |
| 82 | P2 | HTML 페이지·공통 모달과 CSS 소유권 개선 | 정적 제공·PWA·미리보기와 로딩 계약, 공통 컴포넌트 및 세 테마 전후 확인, 디자인 변경 PNG |
| 83 | P2 | 차트·테이블·필터·캘린더·성능 | 최신 응답 반영, 실패/빈 결과 표시, 호출수와 렌더링 비교, 412·750·1280px |
| 84 | 검증 | 누적 회귀 및 모듈화 종료 판단/릴리스 후보 | 실제 완료 범위·독립 잔여 이슈·검증 결과, v2.2.2 및 Git/배포 증거 검토 |

권장 실행 흐름은 70~74, 75~79, 80~84 단계로 묶어 연속 진행하는 것이다. 기존 계획의 P0 검증 미실행 항목이 많으므로 이번에는 코드 이동보다 확인 가능한 금융 결과 확보를 먼저 진행한다. 필요한 합성 동적 시험의 별도 승인을 확보하고 이미 승인된 범위를 재사용한다. 실제 계좌 데이터 및 운영 반영은 사용자의 확인을 받는다. 단계별로 같은 승인을 반복 요청할 필요가 없다.

## 6. 검증 방법과 종료 기준

기존 저장소 테스트를 먼저 활용하며 아래 후보는 현재 존재하는 파일이다. 이번 문서 작성 중 실행하지 않았다.

| 확인 묶음 | 적용할 기존 테스트 및 확인 항목 |
|---|---|
| 환율·예수금·종목 | test_historical_fx_lookup.py, test_historical_fx_cache_write.py, test_journal_toss_fx.py, test_foreign_realized_pnl_fx.py, test_portfolio_toss_cash_attribution.py, test_portfolio_period_cache.py, test_stock_search_parser.py, test_portfolio_regression.py — 실제 0/미확인, 휴일·누락·구자료, 동일 가족 합계 및 동시 캐시 갱신 |
| 증권사 가져오기 | test_broker_realized_ipo_import.py, test_broker_realized_ipo_frontend.py, test_toss_wts_fx_import_persistence.py — 혼합 신규/중복 제출, 행별 완료·재조회 및 저장 계좌 |
| 원장·자동화 | test_ledger_document_save.py, test_overdraft_regression.py, test_trade_journal_precision_boundaries.py, test_daily_close.py, test_automation_dispatcher.py, test_automation_execution_state.py — 잠금/복원/재시도/금융 합계 |
| IPO·인증 | test_ipo_historical_import.py, test_ipo_historical_backfill.py, test_toss_wts_auth_runtime.py, test_toss_wts_auth_process.py — 원본 증거 및 저장, 로그인 상태 격리/종료 |
| 화면·성능 | test_moneylog_calendar_frontend.py, test_layout_contract.py, test_dialog_system_chrome.py, test_startup_performance_p0.py — 상태 유지, 선택 범위, 테마/viewport 및 요청·렌더링 비교 |

완료 판단은 책임이 실제 호출에서 공통 소유자로 연결되었는지, 변경 전후 금액·권한·저장·화면 계약이 필요한 범위에서 검증되었는지, 남은 작업이 명확한 독립 이슈로 기록되었는지를 기준으로 한다. 이 기준을 충족한 영역은 파일 길이만을 이유로 반복 분리하지 않는다. 미해결 결함은 분리된 후속 작업으로 우선순위와 재현 방법을 기록한다. P0 검증이 남으면 실제 운영 검증 완료로 표시하지 않는다.

## 7. 문서·디자인·릴리스 관리

- 단계마다 변경 이유, 이동 전후 파일 및 호출자, 보존한 계약, 실제 확인 결과 및 남은 항목을 단계별 문서에 기록한다. 대형 파일은 기능별/용도별로 나누되 기존 부품을 재사용한다.
- 텍스트·색상·레이아웃 등의 디자인이 변경되는 경우 docs/mockups 아래 PNG 목업을 작성하고 단계 문서에 연결한다. 412·750·1280px 및 Purple·White·OLED에서 실제 화면도 확인한다. 합성 자료를 사용한다.
- 일반 UI는 Pretendard, 이모티콘은 토스페이스 공통 아이콘 이름을 활용한다. 지정된 글꼴·크기·아이콘·공통 부품을 사용하고 불필요한 설명·보조 제목은 점검해 정리한다.
- 이번 단계의 구현 및 Git 통합은 이후 요청에 따라 진행한다. 기존 태그 v2.2.1을 유지한다. 정식 버전 v2.2.2 승격 여부는 누적 금융/화면 검증 범위와 릴리스 승인 후 평가한다. 정적 자산이 변경될 경우 관련 정적 리비전 및 Service Worker를 일치시키고 Git SHA·태그·GHCR digest·Oracle 실행 상태를 각각 기록한다.
- 사용자 요청대로 가계부 OCR 전체 후보·200행 운영 검증은 보류한다. OCR 변경 또는 월 1회 합성 자료 검증을 권장하는 기존 계획을 유지한다. AI 포트폴리오 분석/상담은 [추후 기능](../ROADMAP.md)에 보존한다.
