# 다음 모듈화 및 개선 작업 계획 — 55~69단계

## 1. 현재 기준

- main: 4beaa7b4f8c7379a8baece7f58b9fd4748ca6d8c · [PR #479](https://github.com/sagesaint84/wealth/pull/479) 병합 완료.
- 40~54단계 변경 62개 파일과 작업 기록 15개가 모두 main에 포함돼 있다. 로컬·원격 브랜치에 main만 있는 상태를 확인했다.
- 앱 버전 v2.2.1, 정적 자산 리비전 2.2.1-modules6.
- 54단계 정적 검사 PASS. 합성 금융 회귀·실제 브라우저·성능·실제 계좌 및 운영 검증은 PENDING이다. Docker 이미지 빌드 및 Oracle 반영은 사용자가 확인한다.
- 근거는 [54단계 검증과 후속 범위](../modularization/54.md), [단계별 기록](../modularization/README.md), [40~54단계 이전 계획](../archive/MODULARIZATION_PLAN_40_54.md)이다.

55~69단계는 [PR #480](https://github.com/sagesaint84/wealth/pull/480)으로 병합됐다. 당시 변경 기록은 [단계별 기록](../modularization/README.md)과 [69단계 누적 검증](../modularization/69.md)에 정리했다. 아래 계획과 측정값은 작업 이전 기준이며 현재 남은 범위는 69단계 기록을 참조한다. 첫 번째 목표는 이미 병합된 금융 기능의 정확성을 확인하는 것이다. 이후 남은 대형 서비스·화면 제어기를 책임별로 분리하고 현재 공통 부품의 실제 호출 범위를 확대한다.

## 2. 우선 점검할 사항

현재 코드에서 확인한 사실과 검증해야 할 결과를 구분한다. 다음 항목에 대해 실제 장애가 발생했다고 확정하지 않는다.

| 우선 | 코드에서 확인한 사실 | 작업 방향과 완료 기준 |
|---|---|---|
| P0 | historical_fx.py의 get_historical_fx_quote는 기준일·출처를 제공하지만 get_historical_fx_rate는 숫자만 반환한다. historical_fx_lookup.py의 legacy_fx_quote는 미래 날짜 또는 기본값을 허용하고 배당·실현손익 경로 일부에는 1385 대체값이 남아 있다. | 토스 원본·거래일 이전 환율·수동 환율·대체값 구분을 실제 저장 및 조회 흐름까지 연결한다. 기존 기록 환산액과 출처를 비교하고 미래/기본 대체의 저장 정책은 영향 검토 후 확정한다. |
| P0 | portfolio_account_dashboard.py는 cash_source를 제공한다. 귀속 불명 예수금은 액수 계산 시 0으로 처리될 수 있다. portfolio_allocations.py의 asset_classification을 브라우저가 우선 사용한다. | 실제 0원과 미확인 값을 구별하고 다계좌·가족 범위별 합계를 비교한다. 서버 자산 유형과 구버전 응답 분류가 동일한지 확인한다. |
| P0 | broker_realized.py 및 toss_wts_feed.py는 completed_indices를 반환하고 공통 화면 제어기가 정렬된 제출 위치와 원래 행을 연결한다. | 부분 저장·이미 저장·제외·실패·재조회에서 실제 저장 행과 체크 상태가 일치하는지 확인한다. 구버전 응답 및 계좌 전환도 검증한다. |
| P0 | ledger_document_commit.py에 문서 저장이 분리됐고 기존 ledger.py에는 거래·카드·정기지출·파일 가져오기 및 ledger/portfolio 동시 저장 처리가 남아 있다. | 기존 원장 저장 회귀, 잠금·실패 복원·오래된 검토 토큰·사용자 격리를 확인한 후 남은 함수들을 분리한다. |
| P1 | get_dashboard는 period_rates.json 읽기와 생성 및 메모리 데이터 변경을 함께 수행한다. | 조회·집계에서 캐시 저장 책임을 분리하고 기존 파일/설정의 우선순위, 빈 캐시, 손상 파일, 재조회 결과를 비교한다. |
| P1 | web_finance.py는 환율 조회 실패 시 1385를 반환하는 경로가 있으며 증권·절세계좌 UI에는 1400 대체값이 있다. | 시세 기준시각, 실제 환율, 이전 정상 값, 대체값과 장애 상태를 공통 전달한다. 조회 실패 후 정상 값의 갱신 여부와 평가액을 확인한다. |
| P1 | stock_search_parser.search_currency는 6자리 숫자 또는 한글 종목명으로 원화를 판별한다. | 공급자 시장·통화 식별자를 우선 사용한다. 해외 한글 종목명, 코드 충돌, 영문 혼합 국내 코드를 검증한다. |
| P1 | trade_journal_import.py에는 검토·체결 확인·저장·자동수집 체크포인트가 함께 남아 있다. | 미세 차이 자동 반영, 수수료/세금 차이 무시, 실제 불일치 확인 정책을 보존하며 재시도 및 저장 경계를 분리한다. |
| P2 | CSS 모듈은 분리됐지만 index.html과 여러 JS 제어기는 여전히 크고 공통 UI 규칙과 화면 예외가 흩어져 있다. | 페이지 구조·공통 부품·UI 이벤트 소유권을 정리한다. 실제 화면과 성능을 비교하여 동작과 가독성이 개선됐는지 확인한다. |

## 3. 남은 대형 파일과 분리 대상

행 수는 PR #479 병합 SHA에서 추적된 UTF-8 소스의 행을 측정했다. 책임 단위 분리가 우선이며 행 수만 줄이기 위한 분리는 진행하지 않는다.

| 파일 | 행 수 | 분리 후보 |
|---|---:|---|
| app/static/index.html | 3,790 | 페이지별 마크업, 공통 모달, JS·CSS 로딩 |
| app/services/ledger.py | 1,057 | 거래 변경, 카드, 정기 거래, 파일 가져오기, 저장 조정 |
| app/routers/ipo_web_actions.py | 974 | 액션 조회·표시, 권한, 실행, 매도 연결 |
| app/services/ipo/source_discovery.py | 942 | NPay 일정·완료 상장·시장 반영 |
| app/services/toss_wts_login.py | 922 | 인증 시작·메타 쓰기, 종료 및 오류 수습 |
| app/routers/broker_realized.py | 917 | 공급자별 조회·공통 검토·가져오기 계약 |
| app/static/wealth-realized-pnl-feature-controller.js | 858 | 기간·목록 및 입력/저장 제어 |
| app/static/wealth-real-estate-feature-controller.js | 847 | 등록·수정, 시세, 매도/확정 |
| app/services/ipo/historical_backfill.py | 840 | 증거 매칭, 공급자 조회, 미리보기, 확정 |
| app/static/wealth-ledger-feature-controller.js | 836 | 목록·거래 입력·카드·정기거래 |
| app/services/ipo/historical_import.py | 808 | 후보 정규화·원본 확인·중복·저장 |
| app/static/wealth-trade-journal.js | 804 | 조회·자동기록·보류·편집·선택 |
| app/static/wealth-dividend-source.js | 787 | 공식자료, 출처, 연결 상태 |
| app/static/wealth-dividend-feature-controller.js | 784 | 예상/실제 배당, 입력과 저장 |
| app/services/stock_master.py | 783 | 시장·통화 기반 식별·검색 순위 |
| app/static/wealth-investment-feature-controller.js | 781 | 히트맵·보유종목·기록 이벤트 |
| app/services/pnl_records.py | 779 | 원본·정규화·환율·파일 가져오기 |
| app/static/wealth-dashboard-owner-model.js | 767 | 가족·자산 유형·평가 집계 |
| app/services/trade_journal_import.py | 763 | 보류·체결 검토·자동수집·체크포인트 |
| app/services/toss_openapi.py | 750 | 계좌 및 주문 조회, 인증·공통 요청 |
| app/services/savings.py | 737 | 예적금 계산·기록·자동 갱신 |

## 4. 단계별 진행 순서

| 단계 | 우선 | 작업 | 완료 확인 기준 |
|---|---|---|---|
| 55 | P0 | PR #479 누적 금융·화면 회귀 기준 확정 및 기존 시험 활용 | 이전 금액·응답·권한 및 화면 기준, PENDING/FAIL/HOLD 구분 |
| 56 | P0 | 환율 조회·출처·시세 갱신 계약 공통화 | 토스 기준환율, 거래일 이전값, 기존 기록, 휴일, 결측 및 동시 캐시 갱신 검증 |
| 57 | P0 | 증권 계좌 귀속·예수금·가족 자산 집계 | 실제 0과 미확인 구분, 다계좌·소유자 및 종목 유형 합계 일치 |
| 58 | P0 | 증권사 실현손익·배당 가져오기 상태와 라우터 공통화 | 5개 증권사 기존 선택·귀속, 부분 저장, 중복·재시도와 저장 행 일치 |
| 59 | P0 | 가계부 원장 서비스 책임 분리 | 거래·카드·반복·CSV와 잔액 변경, 잠금·복원 및 문서 저장 회귀 |
| 60 | P0/P1 | 매매일지 검토·자동수집 및 자동 마감 실행 분리 | 체결 확인 정책·체크포인트·기록/삭제/재수집 및 마감 결과 검증 |
| 61 | P1 | IPO 웹 액션 및 현재 일정 흐름 분리 | 사용자 권한·토큰·신청·매도 연결·취소/확정, 공급자별 기존 결과 비교 |
| 62 | P1 | IPO 과거 backfill·historical_import 분리 | 증거·정규화·중복·미리보기/저장 경계와 원본 추적 |
| 63 | P1 | 토스 인증 프로세스·증권사 런타임 분리 | 사용자별 세션 격리, 종료/타임아웃, 요청 실패 및 재연결 |
| 64 | P1 | 시세·지수·종목 마스터·포트폴리오 캐시 소유권 | 시장/통화, 갱신 실패 및 기준시각, period_rates 조회·쓰기 검증 |
| 65 | P1/P2 | 실현손익·배당·금융소득 서비스와 화면 제어기 분리 | 계산·기간 필터·공식 출처·입력/저장 계약 유지, 기존 공통 부품 사용 |
| 66 | P2 | 종합 자산·부동산·연금/보험·가계부·투자 화면 제어기 분리 | 목록·편집·시세·금융 계산·이벤트 책임 분리와 가족 범위 합계 |
| 67 | P2 | HTML 페이지·모달 및 CSS 소유권 정리 | 로딩/캐시·공통 부품·선택자·테마 검증, 디자인 변경 시 PNG |
| 68 | P2 | 공통 차트·캘린더·테이블·필터·성능 개선 | 중복 이벤트·재조회·렌더링 점검, 월 이동 및 느린 응답, PC/모바일 비교 |
| 69 | 검증 | 55~68 누적 검증·문서·릴리스 후보 정리 | 작업별 완료 범위·미실행·잔여 후보, 앱/정적 버전·Git·배포 확인 항목 정리 |

연속 작업은 55~59, 60~64, 65~69 순으로 묶어 진행한다. 사용자에게 단계마다 결정을 요청하지 않고 각 단계의 변경 이유·파일·호출 전환·검증 결과를 기록한다. 검증에 필요한 별도 승인 또는 실제 계좌 관찰은 개발 지침 범위에 맞춘다. 장애가 확인되면 해당 책임에서 해결 가능한 작업부터 처리한다.

## 5. 추천하는 첫 번째 검증 순서

| 항목 | 확인 내용 | 관련 기존 시험 후보 |
|---|---|---|
| 환율 | 과거 해외 매매의 토스 원본·거래일 환율 및 원화 합계, 배당/실현손익 기존 기록의 금액 보존 | test_historical_fx_lookup.py, test_historical_fx_cache_write.py, test_journal_toss_fx.py, test_foreign_realized_pnl_fx.py |
| 예수금과 자산 유형 | 토스 일반/자녀 등 서로 다른 두 계좌 예수금, 실제 0원, 가족 선택 전체·개별 합계 | test_portfolio_toss_cash_attribution.py, test_portfolio_regression.py |
| 증권사 가져오기 | 미리보기에서 신규·이미 가져옴·제외 혼합, 저장 행과 재조회 상태, 원본 및 귀속 계좌 일치 | test_broker_realized_ipo_import.py, test_broker_realized_ipo_frontend.py, test_toss_wts_fx_import_persistence.py |
| 가계부 | 같은 검토로 두 번 저장, 충돌 후 재검토, 저장 실패와 재시도, 사용자 격리 | test_ledger_document_save.py |
| 매매일지·자동 마감 | 같은 날짜 재동기화 후 건수와 체결 금액, 수수료/세금 차이 및 실제 불일치 확인 기능 | test_trade_journal_precision_boundaries.py, test_daily_close.py |
| 캘린더·공통 레이아웃 | 달을 빠르게 이동하고 가족 범위를 바꿀 때 마지막 선택의 자료 표시, 긴 금액·종목명 및 조작 | test_moneylog_calendar.py, test_moneylog_calendar_frontend.py, test_layout_contract.py |

시험 후보 파일은 현재 저장소에 존재한다. 위 시험은 이번 문서 작성 중 실행하지 않았다. 실제 계좌 확인은 사용자가 사용 중인 화면의 조회 결과 및 증권사 기준 자료를 비교하고 변경된 실제 금융 저장을 시험할 필요가 있을 때 별도 승인 범위를 따른다.

## 6. 작업 기록 및 버전 관리

- 구현은 기능별 독립 책임을 기준으로 이동하고 실제 호출자를 전환한다. 기존 공개 API, 금융 저장 잠금, 금융 계산식, 저장 형식, 사용자별 계좌 권한 및 과거 자료의 읽기 호환성을 확인한다.
- 화면 부품은 공통 Pretendard·토스페이스, Purple·White·OLED, 손익 색상, 카드/버튼/탭/필터/모달/차트/표를 우선 사용한다. 중복 보조 제목과 설명을 점검한다.
- 디자인 변경 시 docs/mockups 아래 단계 또는 기능 폴더에 PNG를 저장하고 단계 문서와 연결한다. 412·750·1280px 및 세 테마에서 필요한 상태를 비교하며 예시는 합성 자료를 사용한다. 내부 분리는 변경 디자인이 없는 이유를 기록한다.
- 기본 정적 검사와 실제 동적 시험·화면·운영 확인을 분리하여 기록한다. PASS는 실제 성공, PENDING은 미실행, HOLD는 증거 부족이나 환경 문제, FAIL은 확인된 실패다.
- 앱 버전은 v2.2.1이며 현 자산 리비전은 2.2.1-modules6이다. 자산에 영향이 있는 변경에 따라 리비전과 Service Worker를 함께 갱신한다. 정식 버전 v2.2.2는 회귀 검증 이후 후보로 검토한다.
- Git 통합·태그·GHCR 이미지 digest·Oracle 반영은 각각 확인한다. 사용자 요청 시 통합하고 배포는 사용자가 수행한다.

## 7. 계속 보류할 사항

- 가계부 OCR 전체 후보와 200행 운영 저장 검증은 사용자의 이전 결정에 따라 보류한다. OCR 변경 후 및 월 1회 합성 자료 확인을 권장하며 원장 저장 안전성 검토와는 별개다.
- AI 포트폴리오 분석·상담은 [로드맵](../ROADMAP.md)의 미래 기능으로 유지한다. 기존 기능 안정화 및 55~69단계 모듈화가 우선이다.
