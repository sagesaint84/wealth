# 모듈화 실행 및 검증 기록

## 범위

[기존 20단계](MODULARIZATION_PLAN_20.md)와 [후속 10단계](MODULARIZATION_NEXT_10.md)를 순서대로 대조했다. 과거 구현은 기존 소유자를 확인하고 재사용했다. 로컬 코드 확인, 자동 검사, 운영 확인을 구분한다. 기존 미커밋 변경은 보존했다.

## M347~M366 대조

| 단계 | 확인한 책임 | 결과와 남은 범위 |
|---|---|---|
| M347 | 화면·API·저장 경로 | [구조 기록](MODULARIZATION.md)과 기능별 소유자 대조. 운영 호출 전수 계측은 미실행 |
| M348 | domestic_instruments | 코드와 이름 정규화 공통화 확인. 공급자별 예외는 별도 유지 |
| M349 | stock_master·공시 | 검색과 공급자 근거 책임 분리 확인. 외부 실시간 접근 미확인 |
| M350 | ipo/identity·display·store | 코드 없는 일정 표시 제외와 원본 보존 계약 확인. 운영 화면 미확인 |
| M351 | stock_master_search_candidates | 후보 준비·외부 조회 결과 조합 분리 확인. 우선주·별칭은 개별 식별 유지 |
| M352 | portfolio_holdings·import_reader | 보유 저장과 파일 읽기 경계 확인. 폼 저장·가져오기는 후속 2단계에서 분리 |
| M353 | trade_journal_import_policy | 계좌·종목 매칭 책임 확인. 후속 7단계 조회 세대와 대조 |
| M354 | pnl_records·file_import_identity | 파일 식별과 손익 저장 경계 확인. 원가·환율 정책 유지 |
| M355 | 배당 조회·화면 모델 | 실제 지급과 예상 근거를 별도 경로로 확인 |
| M356 | dividend_capital_evidence·financial_income | 감액 근거와 세금 투영 책임 유지. 계산식 변경 없음 |
| M357 | broker_account_resolution·holding_accounts | 계좌 식별과 표시 분리. 소유자·기존 계좌 연결은 별도 계약 |
| M358 | file_import_excel_reader·identity | 읽기와 종목 식별 분리 유지. 외부 파일 전체 재검사는 미실행 |
| M359 | 배당·매매일지 조회 상태 | 조회 세대와 오래된 응답 차단 호출 확인 |
| M360 | date-scope·period-filter | 차트 선택 시 기존 기간 모드 유지 경로 확인 |
| M361 | timeseries-unified·chart-renderer | 집계와 상세 선택의 호출 경계 확인. 실제 브라우저 재캡처 미실행 |
| M362 | money-input·holding-account-model | 계좌 선택과 폼 저장 보호 재사용. 조회 수명은 후속 단계에서 보강 |
| M363 | display_preferences·색상 설정 | 서버 값 검증과 화면 토큰 적용 소유자 유지. 운영 전 화면 확인 필요 |
| M364 | automation_preferences·inventory | 시작 설정과 알림 템플릿 책임 분리 확인. 비밀값 원문 출력 없음 |
| M365 | 보유종목·공시·매매일지 | 기존 호출 경계를 유지하고 보유 저장 책임을 추가 분리 |
| M366 | 검증·운영 | 관련 계약 검사와 정적 검사 결과는 아래 기록. 전체 회귀와 운영 검증은 별도 |

## M367~M376

| 단계 | 처리 및 근거 | 상태 |
|---|---|---|
| M367 | 브랜치와 원격 main SHA 및 수정·미추적 파일 확인 | PASS |
| M368 | wealth-holding-record-actions.js로 저장·가져오기 이동. 기존 API와 저장 보호 재사용 | PASS 로컬 |
| M369 | wealth-form-read-scope.js를 보유종목과 수입 폼에 연결. 입력·초기화·닫기 이후 응답 폐기 | PASS 로컬 |
| M370 | holding-account-model의 계좌 선택, holdings-row-view의 표시, investment-feature-controller의 정렬 경계 대조 | PASS 호출 검토 |
| M371 | dividend-screen-model의 실제·예상 분류와 세금 서비스 근거 경계 대조. 이자 제외는 selectDividendRecords에서 처리 | PASS 호출 검토 |
| M372 | date-scope의 selectChartBucket과 시계열 호출 대조. 집계 모드가 다르면 필터 변경 없이 상세 선택 | PASS 계약 검사 |
| M373 | trade-journal-read-state의 소유자·세대·revision 확인과 matching의 계좌 조건 대조 | PASS 계약 검사 |
| M374 | KIND 갱신 실패·부분 결과의 기존 근거 보존, 국내 코드와 검색 후보 경계 대조 | PASS 계약 검사 |
| M375 | display_preferences 검증과 automation-preferences의 세션별 조회·알림 템플릿 경계 대조 | PASS 계약 검사 |
| M376 | 구문·차이·관련 회귀와 원격 main 확인. 미커밋 후보 유지 | 로컬 검증 완료, 병합·운영 PENDING |

## 변경 전후

보유 폼 컨트롤러의 저장·파일 가져오기 이벤트를 전용 모듈로 옮겼다. 수입 폼의 개별 조회 수명 판정은 공통 폼 수명 모듈을 호출한다. 종목 자동 확정 정책과 API 경로는 유지한다. 새 모듈은 index.html과 미리보기 및 정적 자산 의존성 목록에 연결했다.

## 검증

- 폼 계약 2건 통과
- 배당 화면·조회, 기간, 매매일지, 국내 식별, 표시·자동화 설정 관련 31건 통과
- 폼 조회 수명 포함 관련 검사 3건 통과. 변경 파일 JS 55개, Python 24개, JSON 1개 구문 검사 통과. git diff --check 통과
- 과거 통합 검사에서 남은 28개 실패 노드와 하위 검사 31건은 이번 전체 재실행을 하지 않아 HOLD
- 운영 데이터, 외부 공급자 실시간 조회, 실제 브라우저 화면 및 서버 배포는 PENDING

병합 전에는 후보 파일을 명시하고 최신 main과 충돌 여부를 다시 확인한다. 커밋·병합·배포는 실행하지 않았다.

## 다음 계획

문서 정리에서 31~40단계의 작업 순서와 완료 기준을 [별도 계획](MODULARIZATION_31_40.md)으로 정리했다. 이 단계들은 아직 실행하지 않았다.

## M377~M386 실행

[단계별 실행 결과](MODULARIZATION_31_40_EXECUTION.md)와 [후보 목록](MODULARIZATION_31_CANDIDATES.md)을 참고한다.
