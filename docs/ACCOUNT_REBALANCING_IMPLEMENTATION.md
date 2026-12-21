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

- [납입 없음](mockups/account-rebalancing/unified-no-deposit.png)
- [납입 10만원 + 매도·매수](mockups/account-rebalancing/unified-deposit-with-sales.png)
- [납입 20만원 + 매수만](mockups/account-rebalancing/unified-buy-only.png)
- [750px 모바일/펼친 화면](mockups/account-rebalancing/unified-mobile.png)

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
