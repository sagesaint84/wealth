# 다음 모듈화 및 개선 계획 — 85~99단계

> 85~99단계 로컬 변경과 동적 시험 결과 및 남은 범위는 [99단계](../modularization/99.md)를 참고한다. 아래는 작업 이전 계획이다.

## 현재 기준

- main 27645cf2cb80c97df7ac26355ab2143991f0239b, [PR #481](https://github.com/sagesaint84/wealth/pull/481) 병합 완료. 구현 커밋 82d00a5의 53개 변경 파일 및 단계 기록 15개가 통합됐다.
- 앱 v2.2.1, 정적 자산 리비전 2.2.1-modules8. 점검 시작 당시 작업 폴더는 깨끗했고 로컬·원격은 main만 존재한다.
- [84단계 기록](../modularization/84.md)의 Python AST 20개, JS 구문 6개, 이동 함수 11개 및 CSS 순서 비교는 PASS다. 금융·브라우저·성능 동적 회귀, 이미지 게시 및 Oracle 운영 확인은 PENDING이다. 이미지 빌드·배포는 사용자가 확인한다.
- 이번 작업은 현재 코드 점검 및 문서 정리다. 아래 항목은 구현 계획이며 실행 결과를 의미하지 않는다.
- [70~84단계 작업 전 계획](MODULARIZATION_PLAN_70_84.md)을 보관했다. 이미 반영된 내용과 남은 범위는 [단계별 기록](../modularization/README.md)을 함께 확인한다.

## 반영된 개선과 남은 확인

| 반영 내용 | 코드 위치 | 남은 확인 |
|---|---|---|
| 명시적 예수금 0원 보존 | wealth-dashboard-owner-model.js, wealth-tax-account-holdings-controller.js | 가족별 합계 및 cash_known_currencies 미확인 상태의 화면 전달 |
| 완료 행만 선택 해제, 잘못된 위치 목록의 전체 완료 처리 차단 | wealth-broker-realized-feed-controller.js | 공급자별 부분 저장·재시도·중복·계좌 전환과 구버전 응답 |
| 늦은 카드/청약 응답 차단 | wealth-ledger-card-controller.js, wealth-calendar.js | 같은 가족으로 돌아오는 동안의 원장 변경, 로그인 사용자 전환, 저장 요청과의 경합 |
| 새 원장 카테고리 목록 격리 | ledger.py의 default_ledger_data | 사용자 및 신규 원장 간 수정 격리, 실제 저장 복원 |
| 환율·기간 캐시 형식 및 유한 값 확인 | historical_fx.py, portfolio_period_cache.py | 손상 후 정상 재수집·저장 복구, 정상 자료 보존 및 상태 표시 |
| 계산·배치 검증·알림 자료·인증 시각·CSS 분리 | savings_interest, trade_journal_batch_validation 등 | 기존 수식·원장 결과·알림 및 화면의 동적 회귀 |

## 우선 개선 후보와 근거

실제 장애가 재현된 항목과 코드상 확인한 경로를 구분한다. 이번 점검에서는 동적 재현을 수행하지 않았다.

| 우선 | 코드 근거 | 다음 조치와 완료 기준 |
|---|---|---|
| P0 | historical_fx.save_cached_fx는 잠금 안에서 _read_fx_file을 호출한다. 디스크 파일이 손상되면 새로 수집한 정상 자료를 합치기 전에 예외로 저장 실패를 반환한다. | 손상 파일 처리와 재수집 자료의 검증·복구 소유권을 설계. 기존 정상 메모리/파일 보존, 손상 증거 보관 여부, 쓰기 실패 및 동시 갱신을 검증한 후 적용. |
| P0 | web_finance의 환율 조회 실패에는 1385, 절세계좌 등의 브라우저 대체에는 1400이 남았다. 과거 환율 숫자 API는 최초 날짜 이전의 미래 대체 및 기본값을 허용한다. | 실제/마지막 정상/원본 거래/일별/수동/미확인 근거를 공통 전달. 과거 기록 금액 보존, 원화 환산과 대체 정책 확정 및 장애 중 정상 환율 갱신 여부 확인. |
| P0 | 서버 cash_known_currencies/cash_source는 확인 통화를 제공하지만 집계 및 화면에서 결측 숫자를 0으로 계산하는 경로가 계속 존재한다. | 실제 0과 미확인 상태를 계좌·가족·포트폴리오·절세계좌까지 전달. 기존 응답과 다른 통화 누락의 호환 정책 및 합계 확인. |
| P0 | 카드 조회는 순번·owner·원장 snapshot을 확인하지만 카드 결제는 activePayTargetCard를 사용한다. 캘린더는 청약 자료와 금융 조회의 generation을 따로 관리한다. | 화면 조회와 제출의 사용자/가족/대상 계좌를 캡처하고 저장 중 변경·느린 응답·재로그인 회귀 확인. 현재 방어가 실제 입력 변경까지 보호하는지 검토. |
| P0 | 증권사 공통 완료 함수가 잘못된 completed_indices를 보수적으로 처리하도록 바뀌었다. 토스와 증권사별 저장의 실패 처리 및 중복 판별은 개별 모듈에 있다. | 잘못된 위치, 중복 위치, 카운트 불일치, 0건, 부분 저장 후 네트워크 실패·재조회에서 원장과 표시가 일치하는지 기존 테스트로 확인. |
| P1 | 원장 거래/반복·보상 복원, 매매일지 수동/자동 확정, 자동화 실행 상태·알림, IPO 확정 저장, 인증 프로세스 수명은 계속 큰 책임 단위다. | 잠금·권한·원본 식별·재시도 경계를 먼저 고정하고 해당 책임 단위로 분리. 함수 이동 이후 실제 재진입/동시 저장/실패 복원 확인. |
| P1 | stock_master의 시장·별칭·통화 추론 및 시세 공급자 최신성 처리가 남아 있다. period cache는 조회 시 설정 변경·최초 파일 생성도 수행한다. | 시장 식별자의 권위를 명시하고 조회/수집/저장 소유권을 분리. 영문 혼합 국내 코드·한글 해외 종목·빈/손상 캐시 및 시세 실패 확인. |
| P2 | HTML은 site_files.py에서 정적으로 직접 제공하며 classic script와 CSS 순서에 의존한다. 큰 화면 컨트롤러가 여럿 남아 있다. | 페이지·모달 분할 방식과 정적 제공/PWA/시험 계약을 먼저 확정. 입력/저장/화면·이벤트를 기존 공통 부품으로 연결하고 체감 성능 측정. |

## 남은 대형 파일

행 수는 main 27645cf의 추적 소스를 UTF-8로 측정했다. 크기는 후보 선별의 근거이며 종료 판단은 책임과 검증 결과를 따른다.

| 파일 | 행 수 | 주요 책임 후보 |
|---|---:|---|
| app/static/index.html | 3,792 | 페이지·모달·정적 로딩 |
| app/services/toss_wts_login.py | 887 | QR·시도/프로세스 상태·종료 |
| app/services/ledger.py | 862 | 거래·정기 지출·카드·저장 복원 |
| app/static/wealth-realized-pnl-feature-controller.js | 858 | 기간·목록·입력/저장 |
| app/static/wealth-trade-journal.js | 804 | 보류·동기화·편집·선택 |
| app/services/ipo/source_discovery.py | 794 | 누락 일정·완료 상장·시장 반영 |
| app/static/wealth-dividend-source.js | 787 | 공식자료/근거·연결 상태 |
| app/static/wealth-dividend-feature-controller.js | 784 | 예상/실제 배당·입력/저장 |
| app/services/stock_master.py | 783 | 시장별 검색·별칭·캐시 |
| app/static/wealth-investment-feature-controller.js | 781 | 히트맵·보유종목·기록 이벤트 |
| app/static/wealth-dashboard-owner-model.js | 767 | 가족/계좌·자산 집계 |
| app/services/toss_openapi.py | 750 | 인증·계좌/주문 요청 |
| app/services/ipo/historical_backfill.py | 716 | 자료 수집·미리보기·확정 |
| app/static/wealth-ledger-feature-controller.js | 702 | 거래·반복 입력/저장 |
| app/services/automation/dispatcher.py | 690 | 실행 결정·실행·재시도 |
| app/static/wealth-financial-income-what-if.js | 689 | 시나리오 입력·상태·결과 |

테마 CSS(722행)와 투자·금융 계좌 CSS(727행)도 공통 부품·화면 예외 소유권을 점검한다. 단순 파일 분할 이후의 동적 검증과 실제 다중 호출자 전환을 우선한다.

## 다음 단계와 완료 기준

| 단계 | 우선 | 작업 | 확인할 결과 |
|---|---|---|---|
| 85 | P0 | #481 누적 합성 회귀 실행 범위와 실제 시험 결과 확보 | 기존 금융/브라우저 테스트 결과, 실패 원인 및 재현 기준 |
| 86 | P0 | 환율 캐시 손상 후 복구·동시 갱신 | 정상값 보존, 손상/빈 파일, 정상 재수집 및 저장 실패 복원 |
| 87 | P0 | 거래 환율 출처·고정값·시세 실패 정책 | 원본 금액 보존, 일자/시각별 환율·대체 근거와 원화 합계 |
| 88 | P0 | 예수금 0/미확인 및 가족·계좌 공통 집계 | 서버·홈·주식·계좌·절세계좌 합계 및 통화별 누락 상태 |
| 89 | P0 | 증권사 저장·원장·조회/저장 경합 | 위치/카운트·부분 성공·실패 재시도, 선택 계좌·사용자 격리 |
| 90 | P1 | 원장 거래/반복·카드 정산·복원 책임 분리 | 기존 금융 잠금, 중복 발생 보존 및 실패 복원 |
| 91 | P1 | 매매일지 자동수집/확정·마감 실행·알림 | 원본 식별·체크포인트·미세차이 정책·중복 실행/알림 |
| 92 | P1 | IPO 일정 재조정·완료 상장·과거 확정 저장 | 공식 근거·취소/재개·미리보기/확정·사용자 신청 연결 |
| 93 | P1 | 인증 QR/프로세스 종료와 증권사 런타임 | 사용자별 격리, 타임아웃/취소/오류·재로그인 |
| 94 | P1 | 종목 시장·시세·기간 캐시 소유권 | 시장/통화 식별·최신성·수집/조회/저장·실패 상태 |
| 95 | P2 | 손익·배당·금융소득 화면 및 자료 분리 | 입력/저장/공식출처·기간/금융 합계 및 공통 부품 |
| 96 | P2 | 주식·자산·연금/보험·예적금 제어기 | 목록/편집·가족/계좌 필터·기존 계산식·이벤트 |
| 97 | P2 | HTML/모달·CSS·정적 자산 계약 | 로딩/캐시·PWA·테마·반응형, 변경 시 PNG |
| 98 | P2 | 차트·표·필터·캘린더 및 성능 | 최신 응답·실패/빈 결과·중복 요청/이벤트, 기준 대비 측정 |
| 99 | 검증 | 누적 검증·완료 판정·릴리스 검토 | 완료/부분/미실행 구별, 남은 독립 이슈 및 버전/배포 근거 |

85~89의 금융 정확성과 회귀 결과를 먼저 확보하고 90~94, 95~99 순으로 이어간다. 구현한 범위, 실제 시험한 결과, 전체 계획의 잔여 범위를 단계 문서에서 각각 명시한다. 각 단계에서 일부 함수만 옮긴 경우 부분 구현으로 기록한다.

## 기존 시험 활용

다음 파일의 존재를 확인했다. 이번 문서 정리에서는 실행하지 않았다.

- 환율/집계 — test_historical_fx_cache_write.py, test_historical_fx_lookup.py, test_portfolio_period_cache.py, test_portfolio_toss_cash_attribution.py, test_portfolio_regression.py.
- 저장/격리 — test_ledger_document_save.py, test_overdraft_regression.py, test_trade_journal_precision_boundaries.py, test_broker_realized_ipo_import.py, test_broker_realized_ipo_frontend.py.
- 자동화/인증/IPO — test_daily_close.py, test_automation_execution_state.py, test_toss_wts_auth_process.py, test_ipo_historical_backfill.py.
- 화면 — test_moneylog_calendar_frontend.py, test_dialog_system_chrome.py, test_layout_contract.py, test_startup_performance_p0.py.

기본 정적 검사와 동적 시험·실제 금융·운영 증거를 구분한다. 저장소 AGENTS.md가 별도 승인 범위로 둔 동적 시험은 기존 승인을 확인한 후 필요한 범위를 실행한다. 실패하면 제품/도구/환경 원인을 기록하고 승인된 수정과 재검증을 수행한다. 운영 데이터 쓰기와 Oracle 배포는 사용자 승인 범위를 따른다.

## 기록·디자인·릴리스

- 일반 UI Pretendard, 토스페이스 공통 아이콘 이름과 지정된 크기를 사용한다. 기존 Format/DateHelper/기간 필터/표/차트/DialogShell/OperationFeedback 부품과 실제 호출자를 연결한다.
- 디자인 변경 시 docs/mockups 아래 PNG를 남기고 단계 문서에 연결한다. 412·750·1280px, Purple·White·OLED, 긴 금액·종목명·키보드·모달 상태를 필요한 범위에서 비교한다. 내부 분리는 디자인 변경 여부와 정적/실화면 검증 범위를 기록한다.
- 앱 v2.2.1과 현재 자산 modules8을 기준으로 변경 자산 및 Service Worker 리비전을 맞춘다. v2.2.2는 P0 금융 및 주요 화면 회귀 결과와 승인 후 후보로 판단한다. Git SHA·태그·이미지 digest·실행 서버 상태는 별도로 기록한다.
- 공통 책임과 호출자가 연결되고 필요한 회귀가 통과한 영역은 모듈화 완료로 판단한다. 이후 파일 행 수만으로 재분리하지 않는다. 미해결 결함은 재현/영향/담당 책임이 명확한 독립 후속 항목으로 남긴다.
- 가계부 OCR 200행 운영 검증과 AI 포트폴리오 상담은 기존 보류를 유지한다. OCR 변경 시 또는 월 1회 합성 검증을 권장하는 기존 문서를 보존한다.
