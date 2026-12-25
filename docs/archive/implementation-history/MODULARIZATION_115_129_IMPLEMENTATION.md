# M115~M129 구현 및 최종 검증 기록

## main 병합 완료

- PR: [#492](https://github.com/sagesaint84/wealth/pull/492)
- 구현 커밋: `a168dba6c3a6f0fdeb58f0da8af761e16b56bfac`
- 병합 SHA: `9a2528f904687aae57acefa14d3b1693d41e2a73`
- 사용자 검증: 일반 회귀 369 PASS·하위 검사 144 PASS, Chrome 68 PASS+재검증 10 PASS. TestClient 경고 1건.
- Commit·Push·Merge 완료. CI·이미지 빌드 결과는 사용자 확인 대기이며 조회하지 않았다. 운영 서버 배포·실계좌 인수는 별도다. Host updater 갱신은 필요 없다.
- 후속 병합 결과 기록은 문서-only 변경이므로 기존 workflow에서 이미지 게시 대상이 아니다. 아래 미통합·검증 대기 문구는 각 단계 당시 이력이다.

## 최종 사용자 검증 통과·통합 승인

일반 회귀 **369 PASS / 0 FAIL / 하위 검사 144 PASS**, TestClient 의존성 경고 1건(24.66초). Chrome은 이전 68 PASS와 실패 10건 재검증 10 PASS로 해당 78건 통과를 확인했다. 사용자 요청으로 Commit·Push·Merge를 진행한다. CI·이미지 빌드 결과는 사용자가 확인하며 에이전트는 조회하지 않는다. Host updater 변경과 운영 배포는 없다. 아래 실패·재검증 대기 기록은 이전 실행 이력이다. baseline 동적 비교는 수행하지 않았으며 최종 후보 관련 검증 통과와 구분한다.

## 최신 사용자 결과 — 일반 회귀 366 PASS / 3 FAIL

사용자 결과: 366 PASS·3 FAIL·하위 검사 144 PASS·TestClient 경고 1건. 이전 44건 중 41건은 이번 실행에서 더 이상 실패하지 않는다. 남은 3건의 확인된 원인을 수정했다.

1. 고배당 설정: 변환 코드의 실제 소유자는 `wealth-dividend-record-fields.js`다. 검사 대상 파일만 해당 소유자로 옮기고 MANUAL_ON/OFF 양쪽 assertion은 유지했다.
2. 초기 갱신 두 검사: `loadAssetDataForUser()`는 인증된 owner가 없으면 종료한다. fixture가 인증을 생략해 refresh/snapshot이 시작되지 않았다. 실제 `/api/auth/me` 합성 응답과 `initAuthSession()` 경로로 세션을 만든 뒤 기존 refresh → dashboard → snapshot → assets-ready 순서, 가족 응답 이전 시작, 중복 요청 금지, 실패 시 snapshot 생략을 검사한다. 제품의 세션 보호를 완화하지 않았다.
3. 합성 EventTarget은 기존 dispatch 관찰 함수를 보존하여 assets-ready/계획 갱신 이벤트 기록을 잃지 않게 했다. 이벤트 등록·제거·전달도 유지한다.

이번 수정은 테스트 구성에 한정한다. 구문/diff 검사는 통과했고 동적 재검증은 사용자 대기다. 3건 해결 또는 전체 PASS를 아직 확정하지 않는다. Chrome 재실행은 요구하지 않으며 일반 회귀 최종 묶음을 동일 명령으로 검증한다.

## 일반 회귀 두 번째 사용자 결과 — 325 PASS / 44 FAIL

이전 62건에서 44건으로 줄었지만 전체 통과가 아니다. 369건 중 325 PASS·44 FAIL·하위 검사 144 PASS·경고 1건으로 기록한다. [이번 실패 ID 목록](../validation/115-129-user-failures-round2.json)을 별도 보존했다. 두 실행의 ID/실패 원인은 함께 보관하며 건수 감소만으로 모든 신규 회귀 해결을 주장하지 않는다.

이번 보완은 VM window의 이벤트 API를 실제 등록/제거/전달이 가능한 합성 EventTarget으로 제공하고, window가 없는 소유자 fixture의 window를 같은 sandbox로 연결했다. 배당 진입 검사는 실제 revealIncomeTab의 의존 DOM과 API client read-epoch 인터페이스를 fixture에 연결했다. 단독 what-if 검사는 FormValues뿐 아니라 실제 WealthFormat도 로드한다. 실현손익은 실제 RealizedPnlView 의존성을 추가했다. 홈은 현재 수익률 소수점 인수·property 인수·renderPortfolio 루트/metric 계약을 검사한다. 제품 동작을 테스트에 맞춰 우회하지 않았다.

추가 수정은 테스트/검증 구성에 한정한다. baseline 동적 비교는 미실행이므로 기존 실패 재현과 신규 회귀 0건은 여전히 미확정이다. 이번 사용자 결과에서는 앞서 실패했던 18건이 실패 목록에서 빠졌지만, 아직 남은 44건은 재검증 전이다. Chrome 68건+재검증10건 통과 결과는 유지하며 다시 실행을 요청하지 않는다.


## 일반 회귀 62건 — 원인별 보완 완료·사용자 재검증 대기

Chrome은 사용자 보고로 기존 68 PASS에 재검증 10 PASS를 확인했다. 이번 일반 회귀 보완에서는 Chrome 제품 코드나 UI를 변경하지 않아 Chrome 전체 반복을 요구하지 않는다.

일반 회귀 최초 결과 307 PASS·62 FAIL·하위 검사 144 PASS의 실패 ID 전부에 분류·근거·수정 내용을 [62건 목록](../validation/115-129-user-failures.json)에 추가했다. 분류에는 이번 분리 관련 fixture/함수 경계/캐시 계약, 신규 Node stdin UTF-8 문제, 기존 VM 브라우저 객체/화면 소유자·문구 계약의 정적 불일치 근거를 구분했다.

특히 홈·IPO 검사가 이전 파일에서 현재 구현을 찾지 못했던 부분을 실제 소유자로 연결했다. 배당 진입의 반복 33건에는 실제 app-shell lifecycle 이벤트와 IncomeTabsController를 사용한다. 공통 Select를 사용하는 VM은 실제 SelectOptionsView와 options/ownerDocument/fragment/replaceChildren을 갖춘 합성 DOM을 사용한다. AbortController/AbortSignal은 실제 Node 제공 객체를 fixture에 주입했다. 제품에 테스트용 우회 구현을 넣지 않았다.

기준 main `fde6d3ba26ff2101156fed7e449d2794f864e4a2`와의 비교는 git show 정적 확인이다. baseline 동적 실행을 하지 않았으므로 **기존 실패 재현·62건 PASS·신규 회귀 0건을 확정하지 않는다.** 확인된 원인에 대한 수정은 반영했고 사용자 동적 결과를 기다린다. 테스트 삭제·skip/xfail 추가·assertion 제거·timeout 증가는 하지 않았다. 변경 Python AST 36개와 diff 검사는 통과했다. Git 통합은 아직 하지 않는다.

### 이번 최종 PowerShell — 일반 회귀만

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
$env:PYTHONIOENCODING = 'utf-8'
$validationManifest = Get-Content 'tests/modularization_115_129_manifest.json' -Raw | ConvertFrom-Json
$regressionFiles = @($validationManifest.regression)
python -m pytest -q @regressionFiles --tb=short -rs --junitxml="$env:TEMP\wealth-m115-129.xml" 2>&1 |
    Tee-Object "$env:TEMP\wealth-m115-129.log"
```

## 사용자 Chrome 결과 — 68 PASS / 10 FAIL

사용자가 제공한 Chrome 실행 결과는 68 PASS·10 FAIL(394.42초)이다. 이번 결과는 앞선 일반 회귀 62 FAIL과 별개로 기록한다. 일반 회귀 62건의 후속 통과 결과는 아직 제공되지 않았다.

- 관리자 콘솔 5개 폭: 업데이트 Modal을 연 채 외부 관리자 탭에 focus를 주는 검사 순서 문제다. 실제 브라우저는 Modal 내부 `updateProgressClose`에 포커스를 유지한다. Modal 내부 포커스 검사를 추가하고 닫기 동작 후 기존 Home/End 탭 이동 검사를 그대로 수행하도록 수정했다. HEAD에도 동일 검사 순서가 있으나 baseline 동적 재현 전 기존 실패 확정으로 간주하지 않는다.
- 순자산 차트 1건: 독립 V211StatePreview HTML에 새 `wealth-timeseries-legacy-reader.js`가 빠졌다. 실제 앱 index에는 연결되어 있지만 독립 fixture에도 동일 의존성을 추가해야 한다. 이번 분리 관련 테스트 fixture 회귀로 분류한다.
- what-if 4건: 독립 미리보기 HTML에 `wealth-form-values.js`가 빠졌다. 실제 앱과 같은 로드 순서를 추가했다. 이번 분리 관련 테스트 fixture 회귀로 분류한다.

제품의 Modal 포커스 차단을 해제하지 않았고, timeout 증가·assertion 삭제·skip/xfail 추가 없이 수정했다. 변경 두 테스트 파일 AST와 diff 검사는 통과했다. 에이전트는 동적 Chrome을 실행하지 않았으므로 수정한 10건은 사용자 재검증 대기다.

이번 Chrome 수정만 재검증할 때는 통과한 68건을 반복하지 않고 다음 네 테스트 그룹(총 10개 매개변수 사례)을 실행한다.

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
$env:PYTHONIOENCODING = 'utf-8'
$chromeRetest = @(
    'tests/test_system_update_chrome.py::test_actual_admin_console_reaches_single_update_panel_and_grants_by_id'
    'tests/test_dividend_income_route_chrome.py::test_v211_state_networth_latest_zero_owner_change_and_empty'
    'tests/test_dividend_income_route_chrome.py::test_b2_benefit_modes_mobile_xss_and_scope'
    'tests/test_dividend_income_route_chrome.py::test_b2_benefit_missing_amount_failure_draft_and_stale_user_response'
)
python -m pytest -q @chromeRetest --tb=short -rs --junitxml="$env:TEMP\wealth-m115-129-chrome-retest.xml" 2>&1 |
    Tee-Object "$env:TEMP\wealth-m115-129-chrome-retest.log"
```

## 사용자 첫 검증 결과와 수정 기록

사용자 실행은 **307 PASS / 62 FAIL / 하위 검사 144 PASS / 경고 2건**이다. 62건의 ID와 최초 원인은 [실패 원본 목록](../validation/115-129-user-failures.json)에 보존했다. 첨부에는 Chrome 명령까지만 있어 Chrome 완료 결과는 미확인이다.

확인 후 수정한 항목: 새 Node stdin fixture의 UTF-8 명시(Windows cp949 불일치), what-if 직접 소스 읽기의 FormValues 의존 로드, 이동된 PnL 함수 경계 검사, CSS 리비전 기대값, Node VM의 실제 AbortController/AbortSignal 제공, 이동된 lifecycle 이벤트의 실제 소유자 참조, 배당 SummaryView/SelectOptions 의존성 및 bootstrap bindEvents 검사 경로다. 제품에 테스트 전용 대체 구현을 넣지 않았다.

재실행하지 않았으므로 해결 건수는 확정하지 않는다. 남은 조사 대상에는 기존 홈 문구·배치와 IPO 월 선택기/통계 조회 소유자 검사 등 현재 계약 비교가 있다. 기존부터의 실패인지 신규 회귀인지 baseline 동일 조건 실행 전 확정하지 않는다. 테스트 삭제/skip/xfail/assertion 제거로 숨기지 않는다. 전체 62건 해결 또는 M115~M129 최종 검증 완료 상태가 아니다. 사용자 동적 테스트 원칙을 유지하며 무조건 같은 전체 명령 재실행을 요청하지 않는다.


## 현재 상태

M115~M129의 코드 수정·부품 연결·단계 문서를 연속 작성했다. **사용자 동적 테스트는 아직 실행 전**이며 금융 계산·전체 화면 PASS로 기록하지 않는다. M117의 운영 실계좌 인수 확인, M129의 승인된 Git 통합·배포는 사용자 검증 이후다. 이번 작업에서 Commit·Push·Merge·운영 서버 조작·CI/이미지 빌드 실행은 하지 않았다. 기존 미커밋 계획 문서도 보존했다.

전체 단계: [단계별 기록](../../MODULARIZATION.md)의 M115~M129. 각 파일에 이동 책임·이유·공통 호출자·유지 계약·검증 대기를 기록했다.

## 리밸런싱 개선

이전 목업은 실제 앱에 없는 별도 스타일을 사용했고 구현 숫자 입력에는 공통 Input 클래스가 빠져 있었다. 이번에는 실제 `wealth-rebalancing-view.js`, 새 결과 view와 앱의 CSS 전체를 사용하는 PNG를 남겼다. 목업 전용 입력/버튼/표 스타일은 없다. 실제 공통 `wealth-ui-input[data-ui=input]`, Select·버튼·Pretendard·Tossface와 테마 토큰을 사용한다.

두 상단 안내문과 확인 체크를 제거했고 서버에서도 확인 플래그를 요구하지 않는다. 모의 계산에만 해당하며 인증·계좌 범위·스냅샷·revision·금액·수량·목표 검증은 유지한다. 기존 추가 납입 유무에 따른 자동 매수/매도 선택과 실제 주문 없음도 유지한다. 예수금/가격 결측 시 요약 평가액을 임의 0원으로 표시하지 않는다. 계좌/가족 변경 시 이전 표와 요약도 지운다.

- [PC·매수만](../visual-evidence/m117-rebalancing-polish/desktop.png)
- [PC·납입 후 매도·매수](../visual-evidence/m117-rebalancing-polish/deposit-with-sales.png)
- [412px](../visual-evidence/m117-rebalancing-polish/mobile-412.png), [750px](../visual-evidence/m117-rebalancing-polish/fold-750.png)
- [White](../visual-evidence/m117-rebalancing-polish/white.png), [OLED](../visual-evidence/m117-rebalancing-polish/oled.png)

모든 자료는 합성 잔고다. 412/750/1280px에서 PNG 렌더링 시 본문 폭이 viewport를 넘지 않는 것을 확인했다. 목표 표는 가로 스크롤을 사용한다. 이 결과는 실제 로그인 앱의 동적 회귀 통과나 사용자 디자인 승인을 대신하지 않는다.

## 업데이트 권한 오류 잔류

권한 조회 오류는 permission, 설치/조회 작업 오류는 operation, 로그인 오류는 session 채널로 관리한다. 권한 재조회 성공 시 해당 permission 오류만 지운다. 권한 조회 실패 중에는 설치 버튼을 차단하며 상태 조회와 권한 재시도를 통해 토큰/권한을 다시 확인한다. 401과 사용자 변경은 재로그인 경로를 유지한다. 정리 작업이 succeeded가 아닌 상태를 정리 완료로 표시하지 않는다. Host updater 구현·서비스·이미지 보존 정책은 변경하지 않았다.

- [복구 후 화면](../visual-evidence/m115-update-feedback/recovered.png)
- [재연결 중 화면](../visual-evidence/m115-update-feedback/reconnecting.png)

운영 `/api/auth/me` 실패의 구체적인 HTTP/네트워크 원인은 아직 미확인이다. PNG는 실제 Dialog 마크업/CSS와 오류 상태 부품을 사용한 합성 표현이며 서버 업데이트를 실행한 결과가 아니다.

## 분리와 재사용

- 매매일지: 요청 transport, 동기화/계좌 동기화 후 처리, 보류 검토, 편집/계획/삭제, 저장 후 재조회 검증, 계획 후보 모델을 분리했다. 실행 중 상태는 getter/setter로 읽어 오래된 가족/수정 버전을 캡처하지 않는다.
- 배당/실현손익: 자산별 폼·배당 미리보기 수명주기를 분리했다. 공통 통화 폼 모듈이 두 호출자의 환산·표시를 담당한다. 기존 원화 원본 보존과 fallback을 유지한다.
- 대시보드/보유종목: 소유자 계좌 범위·예수금 결측 계산과 계좌 선택/기존 연결 해석을 별도 부품으로 이동했다.
- 시계열/시뮬레이션: 레거시 순자산 DOM 읽기를 차트와 분리하고 FormValues를 시나리오와 리밸런싱이 재사용한다.
- 서버: 네 증권사에서 동일했던 호환 숫자 변환은 기존 broker_holdings_sync에 한 번만 정의했다. 필수 금융 값의 엄격한 파서는 그대로이며 API·인증·페이지 한도는 변경하지 않았다.
- 테스트: 단일 파일 소스만 읽던 검사에 실제 의존 순서를 적용했다. `static_asset_dependencies.json`을 Python/Node 소스 검사에서 함께 사용한다. 기존 assertion을 삭제/완화하거나 skip/xfail로 숨기지 않았다.

## 검증과 남은 제한

실행: 변경 Python AST 37개, JS/CJS 구문 28개에서 오류 없음, diff 정합성 및 합성 PNG 확인. 이후 작성한 테스트/문서도 최종 AST/diff 검사 대상이다. **pytest·Node 동적 계약·실제 앱 Chrome 회귀는 실행하지 않았다.** 이전 PR의 68건/Chrome 9건 PASS를 이번 변경 통과로 재사용하지 않는다.

기존 배당/실현손익 폼의 최후 환율 대체값 1385는 호환성을 위해 유지했다. 이를 현재 환율로 주장하지 않는다. 대체값 제거/출처 표시 정책은 별도 금융 검증이 필요하다. 리밸런싱은 원화 기존 보유종목·정수 주수의 근사 계산이며 계좌별 규제/실시간 주문 가능 여부는 자동 확정하지 않는다.

## 최종 PowerShell — 한 번의 검증 묶음

명령은 운영 DB나 실제 금융 API를 대상으로 하지 않는 기존 합성 fixture/부품 검사를 실행한다. 명시적인 파일 목록은 저장소의 manifest에 보관했다. 실패는 숨기지 않고 로그/실패 ID로 분류해 수정한다. 첫 묶음에 실패해도 두 번째 화면 묶음 결과를 함께 제공하면 독립 실패를 함께 확인할 수 있다.

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
$validationManifest = Get-Content -LiteralPath 'tests/modularization_115_129_manifest.json' -Raw | ConvertFrom-Json
$regressionFiles = @($validationManifest.regression)
$chromeFiles = @($validationManifest.chrome)

python -m pytest -q @regressionFiles --tb=short -rs --junitxml="$env:TEMP\wealth-m115-129.xml" 2>&1 |
    Tee-Object "$env:TEMP\wealth-m115-129.log"

python -m pytest -q @chromeFiles --tb=short -rs --junitxml="$env:TEMP\wealth-m115-129-chrome.xml" 2>&1 |
    Tee-Object "$env:TEMP\wealth-m115-129-chrome.log"
```

통과 후 승인된 Commit·Push·Merge를 진행한다. CI/이미지 빌드 결과는 사용자가 확인한다. 현재는 UI·공급자 모듈 변경이므로 실제 통합 시 앱 이미지 게시 대상이며 문서-only 변경과 구분한다.

## 실패 62건 후속 보완

홈 문구 검사에는 현재 승인된 기대 수익·부동산 평가액·은행 예수금/예적금·보험 설명을 적용했다. 과거 위치만 찾던 검사는 현재 순자산 슬롯/sector 렌더 호출을 검사하고 동일 요약 공식은 실제 owner model에서 읽도록 했다. IPO 월 선택기 검사는 실제 소유자인 ipo-schedule-controller를 함께 읽으며 통계 조회는 dashboard-controller를 검사한다. 검사를 제거하지 않고 현재 책임 소유자로 옮겼다.

분류: UTF-8/VM 기본 제공 객체는 실행 환경/fixture 문제, FormValues 등 의존성 누락과 이동된 함수 경계는 이번 분리와 관련된 검사 로더 문제다. 홈·IPO·bootstrap 위치/문구는 main 코드에도 현재 소유자와 문구가 존재하는 정적 근거가 있지만 baseline 동적 실행을 하지 않아 기존 실패 확정으로 기록하지 않는다. 62건 각각의 사용자 재실행 결과는 PENDING이다. Chrome 완료 결과도 아직 없다. 전체 해결·신규 회귀 0건을 주장하지 않으며 통합하지 않는다.
