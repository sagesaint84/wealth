# M130~M144 1차 사용자 검증과 후속 수정

## 실제 결과

사용자 첨부 로그를 확인했다. 일반 검사는 **23 FAIL / 110 PASS / 21 subtests PASS**, 브라우저는 **13 FAIL / 12 PASS / 경고 2건**이다. 전체 저장소 테스트 결과는 아니다. 에이전트가 pytest·Node 동적 검사·Chrome를 실행한 결과가 아니다.

[36개 실패 node ID와 실행 요약](../../validation/m130-144-first-run-failures.json)을 보존했다. 브라우저 로그는 공통 wait/evaluate helper 경로를 첫 스택으로 출력하므로 색상 8건은 실제 테스트 파일 `test_color_preferences_chrome.py`로 구분해 기록했다. 원본 로그는 사용자 첨부 일반 `37a556f3-8335-4ae8-9fe8-5ff6fd7acaa2`, 브라우저 `d3ff1fc0-c816-48a8-975d-5057151cb70f`가 근거다.

## 원인 분류와 수정

| 범위 | 건수 | 원인과 기준 main 대조 | 수정 |
| --- | ---: | --- | --- |
| 신규 캐시 계약 검사 | 1 | 새 Node fixture에서 `document` 누락 | 화면을 만들지 않는 fixture에 최소 document 제공. 숨겨진 view 빌드 금지 assertion 유지 |
| startup | 7 | 기존 CustomEvent mock이 options.detail을 버림. 새 인증 listener가 이를 소비하면서 예외 발생. main에도 같은 mock 존재 | mock이 실제 CustomEvent처럼 detail 보존. 제품 listener도 명시적 authenticated=false에만 초기화하도록 방어. 무자료 이벤트로 유효 snapshot을 지우지 않는 검사 추가 |
| 금액/비중 helper | 11 | formatter가 실제 WealthFormat을 사용하지만 VM sandbox에 window/format 없음. main도 빈 sandbox와 window 기반 formatter 조합 | 실제 wealth-format.js를 로드. 비정상·음수·0·큰 수·반올림 assertion 유지 |
| 금융소득 라우트 | 1 | main 파일 문자열을 찾지만 실제 소유자는 routers/financial_income.py. 기준 main에도 router 존재 | 실제 route decorator·인증·no-store와 main 등록 연결을 확인 |
| 은행 계산 | 2 | account feature wrapper에서 계산 문자열을 찾음. 기준 main의 실제 소유자는 banking list model과 view | 실제 계산/출력 파일을 읽어 기존 부채·마이너스 중복 제외 요구 유지 |
| 문서 버전 | 1 | 현재 상태/로드맵에 과거 릴리스 전체를 요구. 이력은 PR #493에서 archive에 보존 | 현재 문서는 계획/보존 링크, 과거 릴리스·SHA·작업 번호는 보존본에서 동일하게 확인 |
| 초기 화면 | 4 | 이미 없는 classificationList와 외부에 노출되지 않은 investmentRenderedData를 사용. 기준 main HTML에도 classificationList 없음 | 실제 sectorDonutWrap과 엄마 종목 표시/아빠 종목 제외로 검사. 숨겨진 쓰기 금지와 재진입 중복 출력 금지 유지 |
| 계좌 순서 연결 | 1 | wrapper에 rendered('banking')를 요구. 실제 banking list controller로 이동되어 있음 | 은행/증권 실제 렌더 controller와 reorder 연결 확인 |
| 색상 화면 | 8 | 삭제된 wealthMixLegend·classification-row·SVG circle 등을 요구. 기준 main은 공통 portfolio donut을 사용 | 현재 마커·범례 막대·도넛 gradient의 색상, 저장/실패/취소/복원·keyboard/행 필터·금융 원본 불변·theme/폭 검사 유지 |

기준 main `d74e9ff`는 **소스만 대조**했고 baseline 테스트는 재실행하지 않았다. 따라서 baseline PASS/FAIL 개수나 신규 제품 회귀 0건을 확정하지 않는다. 신규 fixture/새 연결이 드러낸 실패와 기존 경로/DOM 불일치를 구분한 결과다. 수정 후 실제 통과 수치는 사용자 재실행 전이라 PENDING이다.

## 함께 보완한 제품 경로

- 신규 인증 listener의 잘못된 event payload 방어: dashboard/layout.
- 숨겨진 주식 페이지에서도 wealth:colors가 섹터 차트를 그리는 기존 경로를 확인했다. 색상 무효화만 보관하고 주식 페이지 진입 시 최신 색상을 반영한다. 데이터가 같으면 색상만 반영하며 보유종목을 불필요하게 재생성하지 않는다.
- 공통 portfolio 범례에서 미저장 색상 편집 중 행/이름을 선택했을 때도 기존 취소·필터·포커스 계약이 이어지도록 색상 editor의 관련 행 인식을 확장했다. legacy 행 지원은 유지했다.
- record_property/xunit2 경고는 stdout 기록으로 바꾸고 JUnit system-out 보존 옵션으로 측정값을 기록한다. assertion/시간 제한을 느슨하게 하지 않았다.

앱 버전은 2.2.2 유지, 후보 정적 리비전은 `2.2.2-dataflow2`. 새 금융 계산·저장 정책·레이아웃 변경은 없다. 새로운 디자인 PNG는 필요하지 않은 내부 처리 수정이다.

## 상태

후속 정적 결과: JS 17파일 `node --check` PASS, Python 13파일 AST PASS, 의존/실패 목록 JSON 2파일 파싱 PASS, 색상 BOOT/SETUP과 formatter fixture의 내장 JS 구문 PASS, `git diff --check` PASS. 이는 소스를 실행한 동적 테스트 PASS가 아니다.

변경 JS/Python 구문·JSON·diff 검사는 에이전트가 정적으로 확인한다. 동적 재검증은 사용자가 [최종 PowerShell 묶음](../../SECURITIES_PERFORMANCE_REVIEW.md#최종-powershell-검증-묶음)을 실행한다. 재실행 로그 파일명은 `*-retest`로 구분해 첫 결과를 덮어쓰지 않는다. Commit·Push·Merge, CI·이미지 빌드·운영 배포는 진행하지 않았다.

## 2차 사용자 검증 및 수정

일반 회귀 133 PASS·21 subtests PASS. Chrome 20 PASS·5 FAIL(120.40초). 색상 3건은 Chrome이 비활성 도넛 구간의 반투명 색을 rgba로 직렬화하여 발생했다. RGB와 활성 상태에 따른 alpha를 함께 검사하도록 수정했다. 마커·막대·행 색상 검사도 유지했다.

나머지 2건은 공통 범례 이름의 Enter 활성화 이후 종목 필터가 적용되지 않았다. 범례 이름에 Enter·Space 활성화를 명시적으로 연결해 클릭과 동일한 필터 경로를 사용한다. 실제 Chrome 결과는 재검증 대기다. 정적 캐시 리비전은 2.2.2-dataflow3이다.

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
$env:PYTHONIOENCODING = 'utf-8'
python -m pytest -q tests/test_color_preferences_chrome.py --tb=short -rs -o junit_logging=system-out --junitxml="$env:TEMP\wealth-colors-final.xml" 2>&1 | Tee-Object "$env:TEMP\wealth-colors-final.log"
```

이번 수정은 범례 키보드 연결과 색상 검사의 표현 해석에 한정된다. 일반 133건과 통과한 다른 Chrome 파일은 이번 수정만으로 재실행하지 않는다.
### 3차 사용자 검증

색상 Chrome 7 PASS·1 FAIL(98.02초). 남은 데스크톱 실패는 색상 미리보기 팝업을 연 상태에서 범례 행의 클릭 좌표를 찾지 못했다. 테스트의 고정 9개 좌표 대신 스크롤 위치별 실제 노출 영역을 hit-test하도록 보완했다. 필터 토글·편집 취소·포커스·저장색 검사는 유지했다. Chrome 재검증은 대기 중이다.

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
$env:PYTHONIOENCODING = 'utf-8'
python -m pytest -q tests/test_color_preferences_chrome.py::test_inline_color_cancel_error_and_keyboard_keep_persisted_color --tb=short -rs 2>&1 | Tee-Object "$env:TEMP\wealth-colors-keyboard.log"
```
### 최종 키보드 재검증

사용자 실행 결과 키보드 Chrome 2 PASS(10.39초). 앞선 색상 검사에서 통과한 7건과 중복되는 모바일 1건을 제외하면 이전 실패 1건이 해소됐다. 일반 회귀 133 PASS·21 subtests PASS와 다른 Chrome 항목은 앞선 실행 결과를 유지한다. 전체 Chrome 묶음을 수정 후 한 번에 재실행한 결과는 없다.