# UI AND PORTFOLIO

## 화면 디자인 설정

공통 색상표의 부채는 자산 분류에 표시한다. 기존 금융 의미의 부채색을 그대로 읽고 저장하므로 부동산과 포트폴리오에도 동일하게 적용된다. 전략 버킷 색상은 실제 버킷 목록을 조회해 표시하며 기존 버킷 저장 API를 사용한다. 미저장 버킷 편집이 있으면 먼저 저장하거나 다시 불러와야 한다. [합성 화면 캡처](mockups/palette-bucket-settings/desktop.png).

배당·이자에서 이자, 분리과세 대상 배당금, 일반 배당금 색상을 개별 저장할 수 있다. 복원하면 배당 기본색에서 파생한 색으로 돌아간다. 실제·예상 요약과 실제 배당 상세의 확인된 구분에 적용하며 세금 분류와 계산은 변경하지 않는다.

설정의 화면 디자인 탭은 기존 색상 설정 API와 테마 전환을 공유한다. 색상은 항목별로 저장하며 제목·일반 글·숫자와 금액의 글꼴·크기·굵기, 일반 글 줄 간격과 숫자 폭 통일을 각각 `/api/display-preferences`에 저장한다. 기존 단일 설정은 두 항목에 동일하게 적용해 읽는다. 테마는 기존처럼 브라우저에 저장한다. 글자 크기는 공통 CSS 배율을 사용하고 아이콘 글꼴은 별도로 유지한다. 금융 데이터와 계산은 변경하지 않는다. [화면 목업](mockups/display-settings/preview.png).


## 통합한 기술 기록

각 절은 원문 계약과 작성 당시 결과를 보존한다. 현재 적용 상태는 PROJECT_STATE, 남은 계획은 ROADMAP을 따른다. 과거 명령과 버전은 현재 서버와 대조한 뒤 사용한다.

## 원문 SHARED_DATE_SCOPE.md

# 공통 조회 날짜 선택기

## 변경 내용

- 실현손익, 실제 배당·이자, 가계부, 매매일지가 `wealth-date-scope.js`의 날짜 선택기를 사용한다.
- 기본값은 한국시간 당일이다. 일간·주간·월간은 좌우 화살표로 이동하고 기간 선택은 시작일과 종료일을 적용한다. 주간은 월요일부터 일요일까지이며 주 표시는 해당 주 목요일이 속한 월을 기준으로 한다.
- 매매일지의 연간·전체 조회도 공통 선택기에서 유지한다. 실현손익·배당·가계부 차트의 일간·주간·월간 버튼은 조회 선택과 연결한다. 차트 연간·전체 집계는 기존 기능을 유지한다.
- 예상 배당은 기존 월 선택기를 유지한다. 실제 배당으로 돌아오면 공통 선택기가 다시 표시된다.
- 리밸런싱 납입예정금액 입력에 기존 `wealth-money-input.js`의 원화 읽기 표시를 연결했다. 예를 들어 20000000은 20,000,000원 · 2천만 원으로 표시한다.
- 주요지수의 3년·5년·10년·최대 드롭다운을 공통 기간 선택기로 교체했다. 일간·주간·월간·연간·전체 버튼을 유지하고 원하는 시작일과 종료일을 조회할 수 있다.

## 설계와 이유

날짜 경계와 이동, 범위 검증, 선택 UI를 한곳에서 관리한다. 기존 API와 금융 저장 계약은 유지한다. 매매일지는 선택 범위를 기존 조회 API에 전달한다. 가계부는 기존 월별 API를 필요한 월에만 호출하고 선택 기간의 거래로 요약을 계산한다. 같은 월 안에서 이동하면 이미 읽은 월 자료를 재사용한다. 실현손익과 실제 배당은 기존 연도 조회 결과에서 선택 기간을 적용하고 연도 경계를 넘으면 전체 연도를 조회한다.

변경 파일은 공통 선택기와 CSS, 각 화면 컨트롤러, 가계부 자료 계산, 차트 연결, 리밸런싱 화면과 정적 파일 로더다. 조회 중 이전 응답은 기존 요청 세대 검증으로 제외한다. 긴 가계부 기간은 월별 요청 수가 늘어날 수 있다.

주요지수의 기본 기간은 기존 지표 계산을 사용한다. 사용자 지정 기간은 기존 시장 스냅샷과 별도로 요청한 일봉의 첫 값과 마지막 값으로 변동을 계산한다. 기간에 거래일 자료가 없으면 해당 지수를 미확인으로 표시한다. 금리와 공포탐욕 지수는 과거 기간 자료가 없어 지정 기간에서 제외한다.

## 목업

[PC 1280px](archive/visual-evidence/shared-date-scope/desktop.png) · [모바일 412px](archive/visual-evidence/shared-date-scope/mobile.png) · [목업 원본](archive/visual-evidence/shared-date-scope/layout.html)

합성 예시 자료를 사용한 화면 배치 목업이다. 실제 로그인 화면의 동작 검증 결과는 아니다.

## 검증

JS·Python 구문과 변경 공백을 확인했다. 날짜 경계·윤년·연도 변경·가계부 합계 계약 테스트를 추가했다. 사용자가 공통 날짜 선택기, 주요지수 기간, 기본 기간, 시계열, 가계부, 매매일지, 리밸런싱, 배당 Chrome 회귀를 실행해 87건 통과를 확인했다. 최초 4건 실패 중 1건은 차트 스크립트 버전 검사값이 오래된 것이었고 3건은 배당 요약의 기간 합계와 연간 합계 범위가 섞인 문제였다. 검사값과 합계 계산을 수정하고 다시 실행한 결과다. 실제 운영 화면과 사용자 지정 기간의 외부 시세 응답은 아직 확인되지 않았다. 화면에서 날짜 이동, 기간 역전, 차트 기간 선택, 증권사 필터, 예상 배당 전환, 모바일 잘림과 납입금 표시를 확인한다.


## 원문 SHARED_PERIOD_HEADER.md

# 공통 기간 선택

구성원 선택 아래에 기간 버튼을 항상 표시한다. 순자산 추이, 주요지수, 주식기록과 머니 로그의 기간 조회 화면에서 선택을 적용한다. 기간을 사용하지 않는 화면에서는 선택 상태를 유지한다.

`wealth-period-header.js`는 기존 기간 버튼의 선택과 이벤트를 연결한다. 사용자 지정 기간 입력은 상단 버튼 옆에 표시한다. 날짜별 이동은 기존 화면에 유지한다. 히트맵의 전체는 기존 진입 기준인 매입단가 대비 수익률을 표시하며 사용자 지정 기간 조회는 지원하지 않는다. 가계부 전체 기간은 거래가 있는 월을 확인한 뒤 해당 월만 조회한다.

검증은 `tests/test_period_header_chrome.py`의 화면 전환 검사와 `tests/test_shared_date_scope.py`, `tests/test_market_date_range.py`를 사용한다.

[화면 목업](archive/visual-evidence/shared-period-header/desktop.png)


## 원문 shared-color-system.md

# Shared Color System

`wealth-color-picker.js` exports `window.WealthColorPicker` in the browser and the same model via CommonJS for Node tests. It has no bucket IDs, financial calculations, persistence calls, or surface-specific defaults.

## Model and rendering API

- `normalizeHexColor(value)`: trims an opaque six-digit HEX string, returns uppercase `#RRGGBB`, or `null`. Short HEX, alpha, named colors and invalid values are rejected.
- `isValidHexColor(value)` / compatibility alias `valid(value)`.
- `getFallbackColor(value, fallback)`: returns a valid normalized color, the caller's valid fallback, or the first recommended color. Reads never migrate stored data.
- `getRecommendedPalette()`: a fresh array, safe for independent consumers.
- `hexToHsv(value)` / `hsvToHex(h, s, v)`: opaque color conversion; HSV saturation/value use 0..1.
- `renderColorPreview({value, label, className})`: accessible theme-neutral color dot. Suitable for badges, legends, tables and card accents; text keeps its theme color.
- `getPickerMode(viewportWidth)`: advanced at 768px and above, palette below that breakpoint.
- `create({value, label, onChange})`: returns a control node. `onChange` receives canonical opaque HEX only after a swatch choice or explicit advanced Apply/Enter. Escape/outside click discards an unfinished draft. The node's `dataset.color` holds the last confirmed selection.

## Behavior

Desktop includes recommended swatches, a two-axis saturation/value plane, Hue range, preview and HEX input. Left/right arrows adjust saturation, up/down adjust brightness; Shift increases the step. Swatch arrows traverse the palette. Tab stays in the open panel, Escape restores trigger focus. Resize closes the panel; outer scrolling repositions it without discarding keyboard focus.

Mobile exposes only recommended swatches plus the current custom color, preserving desktop colors without forcing dense controls. The panel is clamped to the viewport and can scroll locally on short screens.

## Current consumers and persistence

`wealth-planning.js` retains semantic legacy/preset/hash fallbacks, account/holding assignment and cash-bucket rules. Bucket editor and target/current legend controls reuse the picker. Inline Save uses the existing planning mutation/revision path; dirty drafts block an inline save and conflict failures restore persisted colors. Cash classification remains fixed independently of editable cash-bucket colors. System-only unclassified/unallocated entries retain their fallbacks.

`wealth-color-preferences.js` owns visualization preference load/resolve/register and PATCH persistence, while editing occurs at calendar legends and asset/stock markers. There is no central settings color list. Overrides live in `portfolio.json.settings.visualization_colors` under `calendar_event_colors`, `asset_category_colors` and `stock_category_colors`; strategy colors remain in `bucket.color`.

Calendar has seven keys: `ipo_subscription`, `ipo_listing`, `profit`, `loss`, `dividend`, `income`, `expense`. Interest is a display alias for `dividend`, not a separate saved key. Calendar grid pills and legend labels use the selected event color; detail body text keeps its theme color. Asset/stock donuts, legends, markers and bars resolve the same category key; color-marker clicks remain separate from row filtering. Draft changes do not PATCH until Save; reset removes the visualization override with `color=null`.

The fixed eight recommended colors are `#FF5A5F`, `#FF9F1C`, `#FFD60A`, `#2ECF73`, `#22C7B8`, `#4D96FF`, `#7C6CFF`, `#FF5FA2`, laid out as two rows of four. Desktop keeps SV/Hue spectrum/HEX; mobile keeps the compact palette. Do not introduce alpha into stored values.


## 원문 ACCOUNT_REBALANCING_IMPLEMENTATION.md

# 계좌 리밸런싱 통합 구현 기록

## main 통합 결과

후속 사용자 보고: 이미지 빌드 성공 확인 완료. `codex/account-rebalancing`은 origin/main 포함 확인 후 로컬·원격 정리했다. 시스템 업데이트의 완료/권한 오류 공존과 실제 계좌 인수 확인은 별도이며 [다음 진행 계획](archive/planning-history/POST_REBALANCING_MODULARIZATION_PLAN.md)에 기록했다. 아래 CI/빌드 대기 문구는 당시 이력이다.

- PR: [#491](https://github.com/sagesaint84/wealth/pull/491)
- 구현 커밋: `98616a63f04a77ce73ad6ff151b23be20b8ee5ef`
- 병합 SHA: `c9d92b7f509bba1d6e39aca153a9e22ab7e14fe3`
- 사용자 회귀 68 PASS·하위 검사 10 PASS, Chrome 9 PASS를 근거로 Commit·Push·Merge 완료.
- CI·이미지 빌드 결과는 사용자 확인 대기이며 조회하지 않았다. 앱 변경 main push는 기존 이미지 게시 workflow 대상이고 후속 문서-only 결과 기록은 빌드 대상이 아니다.
- 운영 배포는 수행하지 않았다. 사용자가 이미지 빌드 확인 후 Wealth에서 앱 업데이트·실계좌 화면 확인을 진행한다. Host updater 갱신은 필요 없다.

아래 구현·검증 대기 문구는 작업 당시 이력이며 현재 상태는 이 절이 우선한다.

## 사용자 확정 동작

주식 투자에 `리밸런싱` 탭을 추가했다. 매도·매수/추가 납입을 선택하는 모드 버튼은 없다. 추가 납입금과 기존 예수금을 입력하면 매수만 후보와 매도·매수 후보를 함께 계산한다. 편차가 동등하면 매도를 피하고, 더 정확한 목표 조정에 필요한 경우 매도·매수를 함께 표시한다. 납입금 0원도 예수금이 충분하면 매수만 가능하다.

합성 기준: 1번 70주·2번 30주, 각각 10,000원, 목표 60:40, 비용/현금 0.

| 납입금 | 예상 결과 |
| --- | --- |
| 0원 | 1번 10주 매도, 2번 10주 매수 → 60주/40주 |
| 100,000원 | 1번 4주 매도, 2번 14주 매수 → 66주/44주 |
| 200,000원 | 1번 2주·2번 18주 매수, 매도 없음 → 72주/48주 |

## 변경 파일과 책임

| 파일 | 책임·재사용 |
| --- | --- |
| `app/services/rebalancing_calculator.py` | Decimal 금액·정수 수량·두 후보·비용·예산·남은 편차의 순수 계산 |
| `app/services/account_rebalancing.py` | 계좌 범위/원화/스냅샷 검증, 기존 portfolio 금융 잠금·원자 저장으로 목표 보관 |
| `app/routers/planning.py` | 기존 인증 런타임과 router 등록 재사용, 조회/목표 저장/계산 API. 계산·저장은 threadpool 실행 |
| `wealth-rebalancing-controller.js` | 계좌·세션·요청 세대·목표 저장·계산·입력 변경 후 결과 무효화 |
| `wealth-rebalancing-view.js` | 기존 SelectOptionsView·WealthFormat·OperationFeedback과 UI 클래스 사용, 목표/결과 표 표현 |
| `wealth-rebalancing.css` | 기존 테마 변수·반응형 입력·키보드 접근 가능한 표 스크롤·비중 막대 |
| `wealth-planning.js`, `wealth-invest-tab-state.js` | 기존 투자 탭 등록·가족 조회/잔고 이벤트·미저장 목표 보호와 연결 |
| `index.html`, `sw.js` | 모듈 로드 순서, 정적 리비전 `2.2.2-rebalancing1` |
| `tests/ui_preview.py` | 기존 합성 미리보기의 정적 자산 허용 목록에 새 부품만 추가 |

APP_VERSION은 2.2.2 유지, 기능 배포 버전 확정은 별도다. 새 대형 파일에 계산·저장·렌더링·이벤트를 모으지 않았다. 기존 전략 버킷의 목표와 계좌별 종목 목표는 별도 의미로 유지한다.

## 금융·데이터 계약

- 서버는 인증된 사용자의 `get_full_dashboard_for_user(record_snapshots=False)`에서 계좌·보유수량·가격을 읽는다. 클라이언트가 보내는 평가액/가격을 신뢰하지 않는다.
- 조회 시 snapshot_token은 계좌·현금·보유수량·가격·매도 가능 수량·시세 시각에 연결된다. 계산 직전 값이 달라졌으면 409로 재조회 요구한다.
- 목표는 기존 `settings.wealth_planning.account_rebalancing[account_id]` 아래 저장한다. 계좌별 revision 충돌 검사와 기존 portfolio write lock을 사용한다.
- 기존 금융 저장의 planning 보존 계약을 그대로 활용해, 이전 잔고 사본 저장이 새 목표를 덮어쓰지 않도록 했다. 계좌/보유수량/실제 거래·원장은 변경하지 않는다.
- 신규 API: GET `/api/rebalancing/{account_id}`, POST `/api/rebalancing/targets`, POST `/api/rebalancing/calculate`.
- 전체 계좌 종목의 목표 합계는 Decimal 기준 정확히 100%여야 한다. 현금 목표는 0%이며 사용 불가/최소 유지 현금은 실제 잔여 현금에 포함한다.
- 주문 가능 현금은 계좌 예수금보다 클 수 없다. 추가금은 현재 잔고에 포함되지 않은 예정 납입금이다. 예수금/시세/가능 수량 확인이 필요하며, 매도가 계산되면 매도대금 사용 가능 확인도 요구한다.
- 매수/매도 비용률은 사용자 추정값이다. 비용은 각 측 거래 합계에서 원 단위 올림한다. 비용 미입력은 미반영으로 표시한다.
- 후보는 정수 내림·예산 조정·유한 국소 탐색으로 계산한다. 전체 편차를 먼저 비교하고 동률이면 매도를 줄이는 후보를 택한다. 전역 최적해나 실제 주문 체결을 보장하지 않으며 결과에 근사 여부를 기록한다.
- 실제 주문 API나 금융 외부 쓰기는 추가하지 않았다.

## 현재 지원 범위와 제한

- 원화 자산만 있는 단일 계좌, 기존 보유종목 1~40개, 1주 단위 수량을 지원한다.
- 해외/다중 통화·소수점 보유는 명시적으로 거절한다. 미보유 새 종목 검색·추가는 이번 범위에 넣지 않았다.
- 가격 누락/비정상 값, 현금 미확인, 잘못된 목표, 예산·최소 현금 제약 위반을 차단한다.
- 시세 시각이 없으면 화면에 미확인으로 표시하고 사용자가 확인한 추정 계산으로 진행한다. 오래된 시세의 자동 판별/거래 정지·미체결 주문의 실시간 주문 가능 조회는 아직 없다.
- 매도 가능 수량이 공급자 자료에 있으면 적용한다. 없는 경우 현재 수량을 상한으로 하는 시뮬레이션이며 사용자 확인이 필요하다.
- IRP/연금 계좌의 상품/위험자산 규제를 자동 적합 판정하지 않는다. 실제 주문 전 별도 확인 안내를 결과에 둔다.

## 디자인 기록

실제 view 모듈을 독립 HTML에 올린 비식별 합성 PNG를 저장했다. 계산 결과는 목업용 고정 예시이며 이 이미지 생성 자체는 서버 알고리즘/운영 화면 검증이 아니다.

- [납입 없음](archive/visual-evidence/account-rebalancing/unified-no-deposit.png)
- [납입 10만원 + 매도·매수](archive/visual-evidence/account-rebalancing/unified-deposit-with-sales.png)
- [납입 20만원 + 매수만](archive/visual-evidence/account-rebalancing/unified-buy-only.png)
- [750px 모바일/펼친 화면](archive/visual-evidence/account-rebalancing/unified-mobile.png)

초기 두 모드 PNG는 이력으로 보관한다. Pretendard와 기존 Tossface 이름을 사용했다. 앱의 반응형 동작은 최종 Chrome 검사로 별도 확인해야 한다.

## 검증 상태와 최종 명령

### 최종 사용자 검증 통과 및 통합 승인

사용자 재실행 결과: **68 PASS / 0 FAIL / 하위 검사 10 PASS**, 경고 1건. 앞서 실행한 신규 Chrome **9 PASS**를 유지한다. 경고는 Starlette TestClient의 httpx 사용 중단 예고다. 수정한 제목 검사가 통과했으며 테스트 삭제·skip·assertion 완화는 하지 않았다. 사용자가 리밸런싱 변경사항의 Commit·Push·Merge와 문서 기록을 승인했다. CI·이미지 빌드 결과는 사용자가 확인하며 에이전트는 실행 요청·성공 조회를 하지 않는다. 아래 실패·대기 기록은 수정 전 이력이다.

### 사용자 실행 결과 및 후속 수정

사용자 보고: 서버/기존 회귀 묶음은 **67 PASS / 1 FAIL / 하위 검사 10 PASS**, 신규 리밸런싱 Chrome은 **9 PASS**(412px·750px·1280px × 납입 3조건)다. 경고 1건은 FastAPI/Starlette TestClient의 httpx 사용 중단 예고이며 이번 실패 원인은 아니다.

실패 ID는 `tests/test_invest_period_hotfix.py::test_legacy_summary_producers_and_fixed_dates_physically_absent`다. 기존 테스트는 `주식 기대수익` 등 과거 문구를 요구했지만 HEAD에서도 화면 제목은 이미 `기대 수익`·`실현 손익`·`배당 이자`다. git blame상 과거 문구 검사는 `979fa9cd`에서 유래했고 이번 index.html diff에는 요약 카드 문구 변경이 없다. 이번 기능의 화면 회귀가 아니라 오래된 테스트 문구 계약 불일치로 분류한다.

제품 문구·금융 계산은 유지했다. 테스트의 여섯 제목 검사를 현재 승인된 제목으로 갱신하고 HTMLParser로 실제 strong 제목을 검사하게 하여 주석만으로 통과하던 허점을 제거했다. 기존 레거시 요소 제거·고정 날짜 금지·초기 금액 미표시·금융 요약 검사도 유지한다. skip/assertion 삭제 없이 수정했으며 사용자 재실행 전에는 통과로 기록하지 않는다. 변경 Python AST와 diff 정합성만 로컬 확인했다.

재실행은 아래 첫 번째 pytest 묶음만 필요하다. 변경하지 않은 Chrome 9건은 재실행을 요구하지 않는다.

실행 완료: 변경 Python AST, 변경 JS의 `node --check`, git diff --check. PNG 로컬 렌더링/잘림 확인. pytest·금융 계산 동적 실행·전체 Chrome·CI·이미지 빌드는 에이전트가 실행하지 않았다.

작성한 회귀: 자동 후보 선택의 0/10만/20만/예수금 사례, 정수/비용/자산 수지·예약 현금, 매도 불가, 잘못된 입력, 스냅샷 변경, 계좌/사용자 격리·revision 충돌·stale 금융 저장, 인증된 API 경로. Chromium은 412/750/1280px에서 단일 탭/납입별 수량/입력 변경 시 결과 무효화를 합성 API로 확인하도록 작성했다.

사용자 최종 PowerShell(단계별 전체 반복 없이 아래 묶음):

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
python -m pytest -q tests/test_account_rebalancing.py tests/test_planning_regression.py tests/test_invest_period_hotfix.py tests/test_release_version.py tests/test_dashboard_owner_fx_conversion.py --tb=short -rs --junitxml="$env:TEMP\wealth-rebalancing.xml" 2>&1 | Tee-Object "$env:TEMP\wealth-rebalancing.log"
python -m pytest -q tests/test_rebalancing_chrome.py --tb=short -rs --junitxml="$env:TEMP\wealth-rebalancing-chrome.xml" 2>&1 | Tee-Object "$env:TEMP\wealth-rebalancing-chrome.log"
```

사용자 실행 결과를 기다린다. 실패는 skip이나 assertion 약화로 숨기지 않고 수정한다. 통과 후 별도 승인된 범위에서 Git 작업·앱 배포·실계좌 화면 확인으로 진행한다. CI·이미지 빌드 결과는 사용자가 확인한다. Host updater 변경은 필요 없다.


## 원문 HOLDINGS_JOURNAL_LAYOUT.md

# 보유종목·리밸런싱 및 매매일지 화면 정리

## 변경 목적

- 보유종목의 필터, 표, 편집 기능을 유지하고 바로 아래에 기존 계좌 리밸런싱을 배치한다.
- 주식 투자에서 리밸런싱과 매매일지 탭을 제거한다. 매매일지는 머니 로그에서 조회한다.
- 기간 조회 시 상세 거래 전체를 한 번에 DOM으로 만들던 부담을 줄인다.

## 구현

- `wealth-invest-tab-state.js`, `wealth-planning.js`, `wealth-rebalancing-view.js`에서 보유종목 하단을 리밸런싱의 표시 위치로 사용한다. 목표 저장과 계산 API는 유지한다.
- `wealth-layout.js`, `wealth-income-tabs-controller.js`, `wealth.js`, `index.html`에서 머니 로그의 매매일지 경로와 표시 상태를 연결한다. `#trades`로 직접 접근할 수 있다.
- `wealth-trade-journal.js`에서 상세 목록을 50건씩 표시한다. 기간·검색·정렬 변경 시 첫 페이지로 돌아간다. 합계와 도넛 및 전체 선택은 조회 조건에 맞는 전체 거래를 기준으로 한다.
- 해외 거래 환율 갱신에 따른 화면 재생성을 최대 초당 한 번으로 제한하고 마지막 변경을 반영한다. `wealth-trade-journal-view.js`에서는 계획 조회에 ID 인덱스를 사용한다.
- 기간 조회 API는 여전히 해당 기간 전체를 반환한다. 서버 전송량, 전체 합계 계산, 도넛 항목 수에 따른 지연은 실측 후 별도로 판단한다.

## 목업

화면 배치 예시는 [주식 투자](archive/visual-evidence/holdings-journal-layout/stocks.png)와 [머니 로그](archive/visual-evidence/holdings-journal-layout/money.png)를 참고한다. 예시 데이터와 축약된 표를 사용한 배치 목업이다. 실제 보유종목 표는 기존 화면을 유지한다.

## 확인 계획

- 보유종목 표 유지, 하단 리밸런싱 표시, 목표 저장·계산·입력 변경 시 결과 무효화
- `#trades` 직접 접근과 머니 로그 탭 전환, 기간별 합계·도넛, 상세 페이지 이동 및 선택
- 실제 데이터가 많은 기간에서 응답 시간, DOM 수, 환율 반영 중 화면 반응 측정

검증 결과는 사용자 PowerShell 실행 결과 수신 후 기록한다. 운영 데이터는 변경하지 않았다.

## 계좌 연동 및 비중 표시 후속 변경

- 보유종목 계좌 선택을 리밸런싱에 공유한다. 계좌 선택 입력과 중복 추가 납입금 요약을 제거했다.
- 매매일지 종목·섹터 이름을 왼쪽 정렬하고 도넛 색상과 같은 비중 막대를 표시한다.
- [수정 목업](archive/visual-evidence/account-linked-rebalance-journal/stocks.png) · [매매일지 목업](archive/visual-evidence/account-linked-rebalance-journal/journal.png)
- 계좌 변경, 미저장 목표 확인, 전체 계좌 선택 및 모바일 비중 표시 검증은 대기 중이다.
- 첫 사용자 검증은 9 실패, 27 통과였다. 리밸런싱 Chrome 예시에서 보유종목 렌더러가 선택지를 다시 구성하면서 임시 계좌가 사라지는 경로를 확인하고 예시 대시보드 계좌를 함께 설정하도록 수정했다. 재검증 대기 중이다.
- 사용자 재검증에서 36건 통과, Starlette 사용 중단 예정 경고 1건을 확인했다. 운영 데이터 성능은 미측정이다.

## 검증 결과

- 사용자 PowerShell 실행에서 관련 Chrome·리밸런싱·매매일지 정밀도 검사 총 36건 통과.
- Starlette의 httpx 테스트 클라이언트 사용 중 사용 중단 예정 경고 1건이 발생했다.
- 실제 운영 데이터의 장기간 조회 속도는 아직 측정하지 않았다.

## 현금 목표와 해외 종목 환산

- 리밸런싱 상단은 현재 금액, 납입예정금액 입력, 총 금액의 세 카드로 정리했다. 현금은 표 마지막 행에서 목표 비중을 입력하며 종목과 현금의 합계가 100%여야 한다.
- 계좌 조회 어댑터에서 대시보드의 USD/KRW 환율로 달러 종목 가격과 달러 예수금을 환산한다. 계산기는 원화 기준 가격과 현금으로 동일한 정수 주수 계산을 수행한다.
- 환율 미확인 시 계산을 차단한다. 잔고·가격·환율이 바뀌면 기존 조회 결과를 다시 불러오도록 한다. 환전 비용과 통화별 주문 가능 금액은 모의 계산에 반영하지 않는다.
- 기존 저장 목표는 현금 0%로 읽는다. 현금 목표는 기존 계좌별 목표 설정에 함께 저장한다.
- 매매일지 종목·섹터 이름을 왼쪽에 정렬하고 기존 비중 막대를 유지한다.
- 운영 화면에서는 이름이 여전히 가운데에 표시됐다. 범례 버튼이 내용 너비만 차지해 정렬 선언의 효과가 보이지 않았고, 매매일지 CSS의 이전 캐시 버전도 유지되고 있었다. 버튼을 그리드 칸 너비로 늘리고 CSS 주소의 버전을 갱신했다. 운영 화면 재확인이 필요하다.
- [수정된 범례 배치 목업](archive/visual-evidence/journal-legend-left/desktop.png) · [목업 원본](archive/visual-evidence/journal-legend-left/layout.html)
- [PC 목업](archive/visual-evidence/rebalance-cash-fx/desktop.png) · [모바일 목업](archive/visual-evidence/rebalance-cash-fx/mobile.png) · [목업 원본](archive/visual-evidence/rebalance-cash-fx/layout.html)

### 확인 범위

Python AST, JavaScript 구문 및 변경 공백을 확인했다. 합성 데이터 테스트에서 환율 변경, 환율 누락, 현금 목표 저장과 합계를 검증하도록 추가했다.

사용자 PowerShell 검증에서 리밸런싱·보유종목·매매일지 관련 39건이 통과했다. Starlette의 httpx 사용 중단 예정 경고 1건이 발생했다. 운영 계좌의 환전 및 주문 가능 금액은 검증하지 않았다.


## 원문 PORTFOLIO_DISPLAY_ALIGNMENT.md

# 자산 구성 표시 정리

## 계획

1. 상단 설정 링크를 제거하고 좌측 하단 설정을 유지한다.
2. 홈 구성 헤더에 순자산을 표시한다. 도넛과 비중은 부채를 제외한 양의 자산 평가액 합계를 기준으로 유지하고 기준을 표시한다. 순자산은 총자산에서 부채를 차감한 값이다.
3. 공통 도넛 범례에서 이름 옆에 수익률, 금액 옆에 비중을 배치한다. 홈과 주식 구성에 함께 적용한다.
4. 홈 상세보기 링크와 주식 전체 계좌 수 문구를 제거한다. 색상 선택과 주식 분류 선택은 유지한다.
5. PNG 목업을 남기고 관련 PowerShell 회귀 검사를 안내한다.

## 검증

순자산과 자산 합계가 다른 경우, 수익률 결측, 좁은 화면, 색상 선택 및 범례 선택을 확인한다.

## 구현 결과

홈과 주식 화면은 기존 WealthDonutChart 범례를 공유한다. 히트맵의 이름·수익률, 금액·비중 읽기 순서를 범례에 적용했다. 히트맵 카드 자체는 카드별 배경과 선택 동작이 달라 그대로 대체하지 않았다.

홈 헤더는 순자산을 표시한다. 도넛과 비중은 부채 제외 자산의 합계를 사용한다. 부채를 개별 자산 비중에 배분하면 항목 합계가 왜곡되므로 두 기준을 캡션과 도넛 중앙에 구분했다. 수익률이 없는 항목은 대시로 표시한다.

상단 설정, 홈 상세보기, 주식 전체 계좌 수 표시를 제거했다. 하단 설정과 색상 변경 및 주식 범례 선택은 유지한다.

## 목업과 검증

[PNG 목업](archive/visual-evidence/portfolio-display-alignment.png)은 예시 데이터로 그린 배치 참고 자료다. 실제 브라우저 캡처는 아니다.

JS 구문과 diff 검사를 실행한다. 사용자 PowerShell에서 아래 관련 회귀 및 Chrome 검사를 실행한다. 동적 검증 결과는 아직 확인하지 않았다.

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
python -m pytest -q tests/test_portfolio_display_alignment.py tests/test_layout_contract.py tests/test_v1015_information_architecture.py tests/test_stock_donut_interaction_frontend.py tests/test_kftc_retired_ui_chrome.py --tb=short -rs
```

사용자 검증에서 34 PASS·1 FAIL·21 하위 검사 PASS였다. 도넛 이벤트 테스트의 가상 DOM에 실제 행의 querySelector와 키 이벤트 target이 없어 실패하는 경로를 보완했다. Node 오류 메시지도 실패 출력에 포함한다. 재검증은 사용자 실행 대기다.
도넛 상호작용 재검증은 사용자 실행으로 1 PASS였다. 앞선 묶음의 나머지 34건과 21 하위 검사는 PASS였다.


## 원문 STOCK_NETWORTH_SNAPSHOT_DATE.md

# 주식기록과 순자산 기록의 날짜 기준

2026-12-22 운영 화면에서 순자산 기록은 22일, 주식기록은 21일까지 표시됐다. 접속 시 가격 갱신에 성공하면 대시보드 조회가 주식기록을 저장하고, 이어 순자산 기록을 저장한다. 주식기록은 서버 로컬 날짜를 사용했고 순자산 기록은 한국시간 날짜를 사용했다. 서버가 UTC일 때 한국시간 자정부터 오전 9시 전까지 날짜가 달라진다.

`app/services/snapshot_date.py`에 한국시간 기준 시각과 날짜를 모았다. 주식기록의 자동 저장과 기록 생성 기본 날짜, 순자산 기록 저장이 이 모듈을 사용한다. 시각이 명시된 예약 기록도 한국시간으로 변환한다. 기존 저장 구조와 계산식은 유지한다. 다음 정상 접속의 가격 갱신 또는 주식기록 저장 버튼으로 해당 날짜 기록을 생성할 수 있다. 과거 날짜를 추정해 소급 생성하지 않는다.

UTC 2026-12-21 15:30이 한국시간 2026-12-22 00:30으로 저장되는 경계 검사를 추가했다. 구문과 변경 공백을 확인했다. 사용자가 `test_snapshot_date.py`, `test_session_dedup.py`, `test_manual_history.py`를 실행해 76건과 하위 검사 11건 통과를 확인했다. 운영 기록은 아직 확인되지 않았다. 이번 변경은 화면 배치에 영향을 주지 않아 PNG 목업은 추가하지 않았다.


## 원문 STRATEGY_BUCKET_COMPARISON.md

# 전략 버킷 비교 화면

목표 비중과 현재 비중은 같은 순서와 높이로 표시한다. 두 도넛 옆에는 버킷별 비중 막대를 둔다. 현재 비중의 도넛 조각이나 항목을 선택하면 해당 버킷의 구성 내역을 보여준다. 다시 선택하면 전체 내역으로 돌아간다.

목표 비중 옆의 추가 버튼은 목표 도넛 아래에서 추천 버킷과 사용자 정의 버킷 추가 양식을 연다. 목표 비중의 이름이나 비율을 선택하면 그 자리에서 버킷 이름과 목표 비중을 수정할 수 있다. 원형 색상 버튼은 기존 색상 선택기를 연다. 저장 시 이름 중복, 비중 범위와 목표 합계를 검사하고 기존 버킷 저장 API를 사용한다.

계좌별 종목 기본 버킷은 두 도넛과 버킷 구성 내역 아래에 항상 표시한다.

화면 검증은 `tests/test_bucket_comparison_layout_chrome.py`, `tests/test_bucket_legend_color_chrome.py`, `tests/test_asset_bucket_chrome.py`에서 수행한다.

[화면 목업](archive/visual-evidence/strategy-bucket-compare/desktop.png)


## 원문 SECURITIES_PERFORMANCE_REVIEW.md

# 증권 화면 지연 우선 점검

## 확인 범위

사용자가 증권 화면 체류 중 심한 지연을 보고했다. 기준 main `d74e9ff` 소스를 정적으로 조사하고 아래 반복 작업을 수정했다. 운영 브라우저의 CPU·Network·Performance 기록은 확보하지 않았으므로 운영 지연의 단일 근본 원인과 체감 개선 성공은 미확정이다. 금융 계산·저장·계좌 식별 정책은 변경하지 않았다.

## 정적 확인 결과

| 항목 | 근거 | 판단 |
| --- | --- | --- |
| 초기 JS | `app/static/index.html` 외부 script 태그 166개, 고유 로컬 파일 166개, 원본 합계 1,711,149 bytes | 동적 추가 파일·압축·캐시·실제 전송량 제외. 초기 비용 요인이지만 체류 중 지연 원인으로 단정 불가 |
| 전체 화면 렌더 | `wealth-dashboard-controller.js`의 `render()`가 증권·은행·보험·부동산·투자 렌더를 함께 호출 | 비활성 화면까지 호출되는 경로 확인. 각 하위 함수의 실제 작업량과 발생 빈도 측정 필요 |
| 색상 감시 | `wealth-color-preferences.js`가 body 하위 childList 변경마다 microtask로 `bindControls()`를 예약, 여러 전체 문서 선택자 실행 | 같은 배치 합치기는 있지만 관련 없는 계좌 변경도 전역 탐색 유발 |
| 세금 배치 감시 | `wealth-family-financial-income-risk.js`가 body 하위 childList 변경마다 배치·What-if 표시 동기화 | 비활성 도구도 관련 없는 변경에 반응. `getClientRects()`를 읽는 경로 포함 |
| 차트 감시 | timeseries aggregation owner·panzoom·interaction 모듈이 body 하위 변경 감시 | 일부 가시성·중복 보호가 있음. 여러 감시기의 누적 탐색 비용 측정 필요 |
| 계좌 보조 감시 | `wealth-layout.js`가 accountsPanel 전체의 삭제 버튼·은행 셀 탐색, account-section-summary가 accountList 변경 후 요약 예약 | 감시 범위가 넓음. 요약은 80ms debounce 및 동일 markup 보호가 있음 |
| 계좌 정렬 | `wealth-account-reorder.js`는 렌더·순서 로드·저장 시 호출 | 자체 MutationObserver나 반복 타이머 없음. 정렬 무한 루프는 정적 조사에서 확인되지 않음 |
| 리밸런싱 | portfolio 이벤트에서 holdings를 fingerprint로 직렬화하고 계좌 선택지를 갱신 | 비활성 시 계산 API 재조회는 하지 않음. 직렬화 비용은 자료 크기에 비례 |

## 다음 조치와 판정 기준

1. 우선 증권의 의미를 구분해 주식 투자와 종합자산 > 증권에서 각각 진입·정지·스크롤 시 Performance와 Network를 비교한다. 개인 금융 응답 본문은 수집하지 않는다.
2. 정지 상태에서 계속 발생하는 DOM 변경·스크립트 호출·API 반복이 있는지 확인하고 실제 시간을 차지하는 함수부터 수정한다. 전송 지연·JS CPU·레이아웃 비용을 분리한다.
3. 관련 없는 DOM 변경을 전역 감시하지 않도록 범위를 줄이고, 동일 값·동일 배치에는 DOM을 다시 쓰지 않는다. 비활성 화면은 데이터 갱신 상태를 보존한 뒤 활성화 시 필요한 렌더만 수행하는 방안을 검토한다.
4. 파일을 무조건 합치거나 모듈화를 되돌리지 않는다. 초기 전송이 실제 병목이면 의존 순서와 초기 화면 계약을 확인한 뒤 지연 로딩을 검토한다.
5. 수정 전후 같은 계좌 수·소유자·화면 폭으로 비교한다. 순서 편집·이름 수정·금액·세금·리밸런싱 연결을 보존한다. 동적 테스트는 사용자가 실행한다.

실제 성능 원인 확인과 수정은 일반 모듈화보다 우선한다. 브라우저 측정 없이 무한 루프·서버 장애·개선 완료로 기록하지 않는다.

## 구현 내용 — 사용자 검증 대기

최신 구현은 [M130~M144 데이터·계산·출력 모듈화 기록](MODULARIZATION.md)을 기준으로 한다. 앞선 성능 수정을 보존하면서 snapshot 발행, 명시적 feature 데이터 교체, 세 곳의 공통 렌더 queue까지 확장했다. 계좌 요약의 DOM 감시는 제거했다. 아래 표는 첫 성능 수정의 동작 설명이며 최종 호출 경계는 해당 구현 기록에 정리했다.

작업 브랜치는 `codex/securities-render-performance`다. Commit·Push·Merge와 CI·이미지 빌드는 아직 하지 않았다. 앱 버전은 2.2.2를 유지하고 수정된 정적 파일과 SW 캐시 리비전만 `2.2.2-dataflow2`로 갱신했다.

| 변경 파일 | 수정과 이유 | 보존한 동작 |
| --- | --- | --- |
| wealth-dashboard-controller.js / wealth.js | 자산 카테고리별 최신 렌더를 보관하고 실제 표시 시 실행. 화면 진입·카테고리 전환·초기 로드 완료 시 미처리 작업만 실행 | 소유자 변경은 최신 작업으로 교체. 로그아웃 시 대기 작업 폐기, 오래된 인증 세션에서는 실행 차단. portfolio 이벤트·요약 계산 유지 |
| wealth-banking-list-controller.js | 원본 은행·예적금·대출 배열 갱신과 DOM 출력 분리 | 숨겨져도 계산·편집에 쓰는 자료 갱신. 기존 직접 렌더 호출은 기본값으로 즉시 출력 |
| wealth-insurance-pension-feature-controller.js / wealth-real-estate-feature-controller.js | 원본 자료 갱신 후 숨겨진 화면의 DOM 출력만 생략 | 보험 원본·매도 부동산 후보 계산 유지. 세금 탭은 최신 원본으로 별도 갱신 |
| wealth-layout.js | 계좌 보조 처리는 추가된 최상위 하위 트리만 탐색. 같은 배치의 중첩 노드는 중복 처리하지 않음 | 삭제 메뉴 감싸기, 은행 표 모바일 라벨 유지. 이미 같은 라벨이면 재기록 안 함 |
| wealth-layout.js | 홈 포트폴리오가 숨겨지면 요약만 보관하고 진입 시 출력. 변경 없는 재진입은 재출력 안 함 | 최신 요약·색상 반영, 로그아웃 시 보관한 요약 폐기 |
| wealth-color-preferences.js | 무관한 계좌 DOM 변경은 전체 색상 컨트롤 재탐색을 예약하지 않음 | 관련 컨트롤의 추가·재생성 및 색상 변경 이벤트는 계속 처리. body 관찰 자체는 유지하되 대상 선별 |
| wealth-family-financial-income-risk.js | body 전체 대신 dividendPanel·catPanelTax만 관찰 | 늦게 생성된 배당/세금 도구의 이동, 세금 탭 표시 동기화 유지 |

증권 계좌 정렬 자체는 변경하지 않았다. 투자 화면은 이미 주식 페이지 가시성/동일 데이터 보호가 있어 이번에 새 렌더러로 교체하지 않았다. 모든 MutationObserver나 모든 비활성 계산을 제거한 것은 아니다. 부동산 매도 후보 정리와 요약 계산 등 자료 계약에 필요한 연산은 유지했다. 디자인·글꼴·배치는 바꾸지 않아 별도 디자인 PNG는 만들지 않았다.

## 검증 현황과 범위

1차 사용자 결과와 실패 수정은 [재검증 기록](MODULARIZATION.md)에 남겼다. 일반 23 FAIL/110 PASS/21 subtests PASS, 브라우저 13 FAIL/12 PASS/경고 2건이며 수정 후 결과는 PENDING이다.

- 정적 확인: 수정 JS/SW의 `node --check`, 수정/신규 Python 테스트의 AST 파싱, `git diff --check`를 실행한다. 최종 실행 결과는 현재 상태 문서에 기록한다.
- `test_securities_render_scheduling.py`: 실제 컨트롤러를 로드해 숨겨진 원본 갱신, 최신 소유자/자료 반영, 변경 없는 재진입의 무출력, 세금 갱신, 인증 세션/로그아웃 보호를 검증한다.
- `test_securities_performance_chrome.py`: 실제 HTML/JS와 기존 합성 HTTP fixture로 412/1280px를 검증한다. 무관한 계좌 DOM 변경 35회 후 전역 색상 탐색·accountsPanel 전체 탐색·숨겨진 홈 출력이 없는지 확인하고 settleMs를 JUnit에 기록한다. 정해진 시간보다 빠르다는 임의 기준은 두지 않는다.
- 기존 `test_tax_workspace_relocation.py`의 body 감시 문자열 요구는 실제 두 패널 감시 요구로 교체하고 body 감시 금지 확인을 추가했다. 기능 검사 삭제·skip/xfail·timeout 증가는 하지 않았다.
- 동적 테스트·실제 성능 측정은 사용자 실행 대기다. 아직 PASS 수치나 개선율을 제시할 수 없다.

## 최종 PowerShell 검증 묶음

기존 Chrome/Node/pytest 환경에서 실행한다. Chrome 테스트는 기존 합성 서버/자료를 사용하며 운영 서버에 접속하지 않는다. SKIP이 있으면 실제 검증 완료로 간주하지 않는다.

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
$env:WEALTH_DISABLE_ENV_FILE = '1'
$env:PYTHONIOENCODING = 'utf-8'

$general = @(
    'tests/test_dashboard_dataflow.py'
    'tests/test_securities_render_scheduling.py'
    'tests/test_initial_asset_load.py'
    'tests/test_owner_filter_loads.py'
    'tests/test_startup_performance_p0.py'
    'tests/test_dashboard_owner_fx_conversion.py'
    'tests/test_home_dashboard_batch2.py'
    'tests/test_notification_asset_details.py::test_investment_shares_display_contract'
    'tests/test_tax_workspace_relocation.py'
    'tests/test_family_financial_income_risk_static.py'
    'tests/test_account_section_summary_10_6b_frontend.py'
    'tests/test_layout_contract.py'
    'tests/test_release_version.py'
)
python -m pytest -q @general --tb=short -rs --junitxml="$env:TEMP\wealth-securities-general-retest.xml" 2>&1 |
    Tee-Object "$env:TEMP\wealth-securities-general-retest.log"

$browser = @(
    'tests/test_securities_performance_chrome.py'
    'tests/test_view_initial_work_chrome.py'
    'tests/test_account_reorder_runtime.py'
    'tests/test_color_preferences_chrome.py'
    'tests/test_dividend_income_route_chrome.py::test_dividend_mode_dashboard_visibility_and_tax_restore'
)
python -m pytest -q @browser --tb=short -rs -o junit_logging=system-out --junitxml="$env:TEMP\wealth-securities-chrome-retest.xml" 2>&1 |
    Tee-Object "$env:TEMP\wealth-securities-chrome-retest.log"
```

## 실제 성능 확인

같은 계좌·소유자·화면 폭·캐시 조건에서 수정 전후 각각 확인한다. 본 코드가 반영된 앱인지 정적 리비전도 확인한다. 운영 적용 전이면 체감 개선 완료로 기록하지 않는다.

1. Chrome DevTools Performance에서 종합자산 > 증권 진입 후 정지 10초, 스크롤, 은행/보험/부동산/증권 전환을 한 번의 기록으로 측정한다. 주식 투자 화면에서도 같은 방식으로 구분 확인한다.
2. Main의 Scripting/Rendering 시간, 긴 작업, 동일 함수의 연속 호출을 비교한다. 수정 전 기록이 없으면 개선율을 계산하지 않고 수정 후 관찰값만 남긴다.
3. Network에서 정지 상태의 반복 요청·실패·재시도를 확인한다. 이 수정은 네트워크 성능이나 초기 166개 파일을 줄인 변경이 아니다.
4. 숨겨진 동안 소유자를 바꾸거나 시세를 갱신한 후 탭에 진입해 최신 금액·목록을 확인한다. 이름 수정, 계좌 순서 편집, 삭제 메뉴, 은행 모바일 라벨, 세금 도구 이동과 리밸런싱 연결을 확인한다.
5. 자료 변경 없이 탭을 재방문했을 때 불필요한 재생성과 지속적인 렉이 남는지 확인한다. 남으면 해당 기록의 함수/시간을 기준으로 다음 병목을 수정한다. 개인 금융 응답 본문·인증정보를 로그로 공유하지 않는다.

## 계좌 표시와 식별 조사

리밸런싱 선택지는 portfolio의 `accounts` 배열 순서와 `name`을 사용한다. 종합자산 증권 화면은 별도 `settings.account_display_order`의 기관/계좌 ID 순서로 DOM을 정렬한다. 따라서 이름 원본은 같지만 표시 순서는 현재 자동 공유되지 않는다. 성능 문제 확인 후 표시 순서의 공통 적용을 검토한다.

계좌 선택·리밸런싱 목표는 내부 계좌 ID를 사용한다. 동기화 매칭은 공급자별로 다르다. 나무는 동일 증권사 내 전체 번호 일치, account_key, 이름 후보를 순서대로 확인하며 토스는 accountSeq 기반 key와 유일한 번호 끝자리 후보 등을 확인한다. 복수 후보는 검증 실패로 처리한다. 계좌번호 입력만으로 모든 공급자의 연결을 보장하지 않으며 같은 끝자리나 연금 공제/비공제 계좌를 임의 병합하면 안 된다. 운영 자료에서 실제 연결 상태는 확인하지 않았다.


## 공통 금액 입력 표시

`wealth-money-input.js`가 금액 판별, 쉼표 편집, 커서 복원, 한글 금액과 달러 환산 안내를 소유한다. `wealth-ui-density.css`가 입력과 오른쪽 안내의 배치를 담당한다. 국민연금 납부 이력도 같은 `groupAmount` 함수를 사용한다.

순자산·주식기록, 보유종목의 평균매입가·현재가, 리밸런싱 납입예정금액, 증권계좌 예수금과 연금 납입액, 은행·예적금·대출, 보험·연금 및 기존 금액 표시 대상에 공통 적용한다. 수량·연도·기간·비율·환율은 금액으로 판별하지 않는다. 국내 금액에는 한글 독음, USD 금액에는 포트폴리오 환율을 사용한 원화 환산을 오른쪽에 표시한다. 빈 값과 0에는 안내를 표시하지 않는다.

기존 이름·ID·number 타입의 원본 입력은 숫자값을 보유하고 이름이 없는 편집 입력이 쉼표를 표시한다. 편집 이벤트는 원본 입력에 전달하므로 기존 Number·FormData·저장 API 계약을 유지한다. 소수점 문자열과 음수를 유지하며 한글 안내에서만 기존 반올림 규칙을 사용한다. 입력 제약·필수값·범위는 원본 입력에서 검사하고 표시 입력으로 오류를 안내한다. 새 화면에서는 금액 입력에 `data-korean-currency` 또는 `data-auto-usd-preview`를 사용하고 별도 쉼표 저장 파서를 만들지 않는다. 외부 코드가 값을 변경하면 기존 input/change 이벤트나 `WealthMoneyInput.scan(form)`으로 표시를 갱신한다.

600px 이하에서는 모달의 금액 항목을 한 행 너비로 넓힌다. 자유입출금 통장의 현재 잔고와 메모는 각각 독립된 행으로 표시한다. 합성 브라우저 예시는 [은행 PC](mockups/shared-money-inline/bank-1280.png), [은행 모바일](mockups/shared-money-inline/bank-412.png), [보험·연금 PC](mockups/shared-money-inline/insurance-1280.png), [보험·연금 모바일](mockups/shared-money-inline/insurance-412.png)에 보관한다. 실제 개인 금융자료는 사용하지 않았다.

금액 안내는 만·억·조 단위로 구분하고 각 묶음은 숫자로 표시한다. 예를 들어 111,111,111원은 1억 1,111만 1,111원이다. 달러 환산에도 같은 형식을 사용한다.

금액 안내는 입력과 안내가 함께 들어갈 너비가 있으면 오른쪽에 배치하고, 부족하면 다음 줄로 이동한다. 순자산·주식기록 폼은 PC 2열, 600px 이하 1열을 사용하고 메모는 전체 너비로 표시한다.

세금 화면은 국민연금 연도별 납부 이력을 누적 납입액에 반영한다. 절세액은 확인된 세금 자료가 있는 경우에만 표시한다. 연도 선택기는 공통 Select 테마를 사용한다.
