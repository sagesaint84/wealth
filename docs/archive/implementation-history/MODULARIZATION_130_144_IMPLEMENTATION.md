# M130~M144 구현 기록 — 데이터·계산·출력 경계

## 상태와 작업 이유

기준 main `d74e9ff`, 작업 브랜치 `codex/securities-render-performance`. 앞서 진행한 성능 수정과 미커밋 변경을 보존해 확장했다. 구현과 정적 검사는 완료했고 사용자 동적 테스트·성능 실측은 PENDING이다. Commit·Push·Merge, CI·이미지 빌드·운영 배포는 하지 않았다. 앱 2.2.2 유지, 후보 정적 리비전 `2.2.2-dataflow2`.

문제는 파일 수 자체보다 데이터 갱신이 렌더러에 묶이고, 다른 부품이 렌더된 DOM을 감시해 다시 계산하는 연결이었다. 원본 갱신과 계산은 유지하면서 출력 시점을 분리했다. 원래 M130~M144의 금융 정책 과제를 몰래 완료 처리하지 않고 [개정 계획과 번호 대응표](../planning-history/POST_M129_MODULARIZATION_PLAN.md)에 후속 범위로 남겼다.

```mermaid
flowchart TD
  A[기존 Dashboard API와 인증·세대 검사] --> B[기존 소유자별 순수 계산 모델]
  B --> C[은행·보험·부동산 데이터 교체]
  C --> D[원본·소유자별 결과·revision snapshot 발행]
  D --> E[계좌 요약 데이터 이벤트]
  D --> F[자산 카테고리 출력 예약]
  B --> G[기존 금융 요약 이벤트]
  G --> H[홈 출력 예약]
  E --> Q[공통 VisibleRenderQueue]
  F --> Q
  H --> Q
  Q --> V[보이는 화면만 최신 결과 출력]
```

기존 요약 계산과 원본 캐시 교체의 호출 순서는 유지했다. diagram은 책임 흐름이며 모든 금융 계산을 새 모델로 재작성했다는 뜻이 아니다.

## 실제 변경과 재사용

| 단계 | 변경 파일 | 책임과 이유 |
| --- | --- | --- |
| M130 | SECURITIES_PERFORMANCE_REVIEW.md | 정적 병목 경로와 실측 미확정 범위를 분리 |
| M131 | wealth-dashboard-data-state.js | 단일 최신 snapshot·증가하는 revision·초기화. 외곽 envelope만 동결하고 기존 금융 row 객체를 동결/복사하지 않음 |
| M132 | wealth-dashboard-controller.js | 데이터 반영 후 `wealth:dashboard-data` 발행. 읽기 전용 `WealthDashboardData.read()`를 계좌 요약에 제공. 이전 인증 세션에서는 읽기 거부 |
| M133 | wealth-banking-list-controller.js / wealth-account-feature-controller.js | `replaceData`/`replaceBankingData`로 원본 교체. DOM 출력은 기존 WithOwner 함수 사용 |
| M134 | wealth-insurance-pension-feature-controller.js | 같은 데이터 교체/출력 분리. 기존 직접 renderInsurance 호출은 계속 작동 |
| M135 | wealth-real-estate-data-model.js / wealth-real-estate-feature-controller.js | 매도 후보 판별·중복 ID 우선순위·날짜 정렬을 DOM 없는 모델로 이동. 기존 규칙 유지 |
| M136 | wealth.js | 금융 feature의 데이터 교체와 출력 함수를 명시적 adapter로 연결. 숨긴 탭을 갱신하기 위해 렌더러를 호출하지 않음 |
| M137 | wealth-visible-render-queue.js | 동일 key 최신 작업 교체, 표시 시 출력, 세션 검사, 초기화, 실패 작업 보존. 하나의 key 갱신이 다른 key의 오래된 작업을 실행하지 않음 |
| M138 | wealth-dashboard-controller.js | 증권·은행·보험·부동산·세금 다섯 카테고리에 공통 queue 적용. 계좌/가족 변경 후 최신 작업만 반영 |
| M139 | wealth-layout.js | 홈도 같은 queue 재사용. 숨긴 동안 최신 요약 보관, 동일 자료로 재진입 시 DOM 재생성 없음 |
| M140 | wealth-account-section-summary.js | DOM 감시 제거. snapshot 원본과 소유자로 계산하고 같은 queue 재사용. 늦게 로드돼도 현재 snapshot을 읽음. 새 revision/로그아웃에 이전 예약 무효화 |
| M141 | wealth-layout.js / wealth-color-preferences.js / wealth-family-financial-income-risk.js | 추가 하위 트리만 계좌 보조 처리. 색상은 관련 컨트롤, 세금은 배당/세금 패널만 감시. 무관한 계좌 변경이 전역 배치 작업을 예약하지 않음 |
| M142 | index.html / sw.js / wealth-money-input.js / wealth-accountinfo-owner-options.js / static_asset_dependencies.json / ui_preview.py | 실제 script 순서·지연 로드 URL·캐시 revision·테스트 및 미리보기 의존성 동시 반영 |
| M143 | test_dashboard_dataflow.py / test_securities_render_scheduling.py / test_securities_performance_chrome.py | 공통 부품·실제 controller·실제 Chrome의 기능/작업량 계약 검증 작성 |
| M144 | PROJECT_STATE / ROADMAP / NEXT_MODULARIZATION_PLAN / 현재 계획 / 이 문서 | 진행 상태·번호 대응·변경 이유·단일 최종 검증 묶음 정리 |

공통 queue의 실제 사용자는 자산 카테고리, 홈, 계좌 요약 세 곳이다. snapshot의 실제 생산자는 DashboardController, 소비자는 계좌 요약이며 관련 진입/초기화도 연결했다. 파일만 분리하고 원래 호출자를 그대로 두지 않았다.

## 유지한 계약과 제한

- API 요청/응답, DB/JSON 저장 구조, 환율 fallback, 금융 계산식, 사용자별 서버 격리는 변경하지 않았다. 기존 순수 OwnerModel과 SummaryView를 재사용했다.
- `wealth:portfolio`의 accounts/holdings/owner/fxRates 계약을 유지했다. 리밸런싱 등 기존 소비자는 변경하지 않았다. 새 snapshot 이벤트는 원본과 소유자별 결과를 구분한다.
- 기존 rawDashboard/dashboard 전역은 기존 확장과 계산 호환을 위해 유지한다. 앱 전체를 새 전역 상태 프레임워크로 교체한 것은 아니다. 새 데이터 소비자는 snapshot을 사용하고 실제 데이터 변경 없이 DOM 변화로 다시 갱신하지 않는다.
- 금융 row를 깊게 복제하거나 동결하지 않는다. snapshot은 현재 원본/결과의 참조를 묶는 envelope다. 세션 종료 시 새 snapshot과 출력 예약을 폐기하며 기존 다른 모듈의 자료 제거 계약은 유지한다.
- 큐는 hidden key마다 최신 작업 하나만 보관하며 API·계산·타이머를 소유하지 않는다. 기능별 대기 작업의 인증/오류 처리는 호출자가 연결한다. 계좌 요약의 지연 출력 실패도 기존 오류 안내로 처리한다.
- 색상·차트 등 일부 DOM 감시는 여전히 필요하다. 초기 파일 묶음/전체 요청 수를 줄인 작업이나 무한 루프 원인 확정으로 보고하지 않는다.
- 디자인·크기·글꼴·배치는 바꾸지 않았다. 내부 의존관계 변경이므로 새 디자인 PNG는 없다.

## 검증 기록

1차 사용자 결과는 일반 23 FAIL/110 PASS/21 subtests PASS, 브라우저 13 FAIL/12 PASS/경고 2건이다. [실패별 분류·기준 소스 대조·후속 수정](MODULARIZATION_130_144_RETEST.md)을 기록했다. 수정 후 사용자 재검증은 아직 PENDING이며 아래 최초 정적 PASS와 구분한다.

정적 검증은 변경 JS 및 신규 공통 모듈의 `node --check`, 변경/신규 Python의 AST 파싱, 의존 JSON 파싱, `git diff --check`다. 동적 테스트는 실행하지 않았다.

실행 결과: **JS 16파일 구문 PASS, Python 8파일 AST PASS, 의존 JSON 파싱 PASS, diff 공백 검사 PASS**. index script는 169개/고유 169개이며 누락 파일 0개다. 새 계획·구현·원본 보존본의 로컬 링크 대상 누락도 0개다. 늘어난 세 파일은 실제로 공유하는 작은 책임 모듈이며 초기 파일 수 감소를 성과로 제시하지 않는다. 이 정적 결과는 pytest/Chrome PASS가 아니다.

- 새 tests는 숨겨진 원본 갱신·소유자 변경·세션 무효화·legacy 이벤트 보존·데이터 반영과 이벤트 순서·queue 실패/재시도·개별 key 격리·순수 매도 후보 규칙·실제 자산 순서를 확인한다.
- 기존 startup VM helper는 실제 의존 bundle을 읽도록 갱신했다. 계좌 요약의 옛 DOM 감시 문자열 요구는 데이터 이벤트/공통 queue/DOM 감시 금지 계약으로 바꿨다. 테스트 삭제·skip/xfail 추가·timeout 증가는 없다.
- 신규 Node fixture는 긴 소스를 `-e` 인자가 아닌 stdin으로 전달해 Windows 명령줄 길이 제한을 피한다. 숫자 형식 helper의 기존 검사는 view 초기화까지 잘라 실행하지 않도록 추출 범위만 좁혔고 계산 assertion은 유지했다.
- Chrome는 기존 합성 서버만 사용한다. 계좌 DOM 변경 35회에 전역 색상 탐색·accountsPanel 전체 탐색·숨겨진 홈 출력이 없는지와 최신 자료의 지연 출력, 변경 없는 재진입을 검증하고 settleMs를 기록한다. 시간 임계값으로 임의 통과시키지 않는다.

**최종 PowerShell 명령과 실제 Performance 측정 순서는 [성능 점검 문서](../../SECURITIES_PERFORMANCE_REVIEW.md#최종-powershell-검증-묶음)에 한 묶음으로 관리한다.** 이번 구현 결과와 과거 369 PASS/144 subtests는 별개다. 사용자 결과 확인 후 실패 원인별로 수정하고 승인된 Git 통합을 진행한다.
