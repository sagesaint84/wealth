# 모듈화 구조와 완료 기록

M1~M219의 원문은 archive와 modularization 폴더에 보존한다. M220~M239 실현손익, M240~M249 부동산, M250~M259 배당 분석 분리는 main에 통합된 기록이다. 완료 기록을 향후 계획과 구분한다. 배당의 현재 책임은 WTS 전송(toss_wts_annual_report_source.py), 응답 투영(toss_wts_dividend_report.py), 계좌 결합·환산(wealth-toss-dividend-reconciliation.js), 일정 계산(wealth-dividend-forecast-model.js), 화면 제어(wealth-dividend-feature-controller.js), 공개 이력(dividend_history_projection.py)로 나뉜다. 원본 API 계약과 실제 장부 저장 경로는 보존한다.

## 과거 결정 및 상세 기록

아래 절은 원문의 내용을 보존한다. 현재 우선순위는 ROADMAP, 적용 상태는 PROJECT_STATE를 따른다.

## 원문 M220_239_MODULARIZATION_PLAN.md

### M220~M239 실현손익 화면 모듈화 계획

#### 목적과 범위

PR #527 이후 다음 후보는 매도 실현손익 화면이다. wealth-realized-pnl-feature-controller.js의 조회·표시·입력·저장 책임을 점검한다. 기존 wealth-realized-pnl-view.js, wealth-pnl-asset-form.js, wealth-pnl-year-intent.js 및 공통 소득 모듈을 우선 재사용한다.

아래는 구현 계획이다. 중복이 확인된 책임만 분리한다. 금융 계산, API·저장 형식, 가족 범위, 세무 의미와 화면 디자인은 유지한다.

#### 20단계

1. **M220 책임 목록** — 공개 함수, 상태, 이벤트, API와 기존 모듈 호출을 정리한다.
2. **M221 조회 계약** — 소유자·연도·매도 유형별 요청과 응답 적용 조건을 정리한다.
3. **M222 요청 경합** — 공통 소득 조회 세대 관리와 연결해 늦은 응답이 현재 화면을 덮지 않는지 확인한다.
4. **M223 기간 선택** — 공통 날짜 범위와 연·월 선택 상태 전환을 정리한다.
5. **M224 연도 표시** — 기존 연도 의도·선택 옵션 모듈로 연도 옵션과 드릴다운 동기화를 점검한다.
6. **M225 행 필터** — 주식·부동산 구분과 기간 필터를 기존 뷰·공통 모델에 맞춘다.
7. **M226 요약 집계** — 전체 요약과 선택 기간 집계의 사용 조건을 한 곳에서 결정한다.
8. **M227 요약 표시** — 이익·손실·건수·승률을 기존 요약 뷰로 전달하고 빈 결과를 확인한다.
9. **M228 차트 연결** — 공통 시계열과 구형 차트의 렌더 조건을 분리해 중복 표시를 방지한다.
10. **M229 상세 목록** — 월별 상세, 정렬, 선택 상태를 기존 뷰에 연결한다.
11. **M230 폼 초기화** — 신규·수정의 날짜, 소유자, 계좌, 자산 유형 초기값을 정리한다.
12. **M231 종목 입력** — 종목 코드·이름 자동 채움과 조회 실패 처리를 공통 소득 입력과 대조한다.
13. **M232 환율 입력** — 과거 환율 비동기 응답과 통화 변경 시점의 적용 조건을 정리한다.
14. **M233 부동산 입력** — 기존 자산 폼의 필드 표시·손익 계산 호출을 정리한다.
15. **M234 저장 값 구성** — 주식·공모주·부동산 payload 변환과 검증을 분리한다.
16. **M235 저장 조정** — 공통 저장 잠금과 성공·실패 피드백, 재조회 순서를 검증한다.
17. **M236 삭제·일괄 삭제** — 확인 대화상자와 권한 범위, 실패 후 상태 보존을 점검한다.
18. **M237 가져오기** — 기존 소득 가져오기 모듈을 재사용하고 완료 후 갱신을 연결한다.
19. **M238 이벤트 연결** — 폼·기간·정렬 이벤트 중복과 로그아웃 후 상태 잔존을 확인한다.
20. **M239 검증·정리** — 공개 호출과 스크립트 순서를 확인하고 변경 범위 테스트 및 문서를 갱신한다.

#### 검증 기준

- 합성 데이터로 주식·공모주·부동산, KRW·USD, 빈 결과, 미확인 환율을 확인한다.
- 기간·가족 전환, 오래된 응답, 수정·삭제 취소, 저장 중 중복 제출을 검사한다.
- PC 1280px와 모바일 412·750px의 입력·상세·차트 표시를 확인한다.
- 변경 범위 검사를 우선한다. 공통 금융 계약이 바뀌면 영향 범위를 재평가하고 전체 검증을 별도 진행한다.
- 서버 배포는 사용자 담당이다. Git 통합은 검증과 승인 범위에 맞춰 진행한다.


## 원문 M220_239_REALIZED_PNL_PROGRESS.md

### M220~M239 실현손익 화면 모듈화 진행 기록

[계획](../../MODULARIZATION.md) · [프로젝트 상태](../../PROJECT_STATE.md)

#### 변경

기존 화면 디자인과 API·금융 계산·저장 필드를 유지하는 내부 분리다.

- M220~M224 — 기능 컨트롤러의 공개 호출, 소득 조회 세대 검사, 기간·연도 옵션 연결을 확인했다. 기존 공통 조회와 기간 모듈을 유지했다.
- M225~M229 — `wealth-realized-pnl-model.js`로 주식·기간 선택과 전체·선택 요약 결정 책임을 이동했다. 기존 뷰가 요약·구형 차트·상세 표를 계속 표시하며 공통 시계열 연결을 유지한다.
- M230~M233 — `wealth-realized-pnl-form-controller.js`로 신규·수정 초기화, 종목 입력, 환율 응답 적용, 기존 부동산 폼 호출과 입력 이벤트를 이동했다. 날짜 변경 시 기존 날짜·통화 확인을 유지한다.
- M234~M235 — `wealth-realized-pnl-payload.js`로 저장 필드 구성을 이동했다. 검증, 공통 저장 잠금·피드백과 재조회 순서는 폼 컨트롤러에 유지했다.
- M236~M238 — 삭제·일괄 삭제·가져오기는 기존 공통 확인·가져오기 모듈을 사용한다. 기간·정렬·공개 상태는 기능 컨트롤러에 유지했다.
- M239 — index 스크립트 의존 순서와 테스트 번들 목록을 갱신하고 모델 계약 테스트를 추가했다.

#### 검증

JS 구문 검사와 변경 파일 diff 공백 검사를 실행했다. 사용자가 변경 범위 pytest 33건 통과(3.57초)를 확인했다. 합성 데이터 Chromium 검사에서 실현손익 저장·삭제 경계 2건, 화면 폭 1건, 소득 차트·상세 겹침 검사 2건이 통과했다. 실제 운영 계좌와 사용자 수동 화면 확인은 수행하지 않았다. 운영 배포와 Git 통합은 수행하지 않았다.

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
python -m pytest -q tests/test_realized_pnl_model_contract.py tests/test_foreign_realized_pnl_frontend.py tests/test_broker_realized_date_canonicalization.py tests/test_money_log_month_navigation_frontend.py --tb=short -rs
```

#### 추가 브라우저 검증

- `test_dialog_system_chrome.py`의 실현손익 저장·삭제 경계 2건 통과
- `test_realized_pnl_viewport.py` 1건 통과
- `test_income_chart_detail_overlap.py` 2건 통과


## 원문 M240_249_REAL_ESTATE_PLAN.md

### M240~M249 부동산 화면 모듈화 계획

#### 범위

`wealth-real-estate-feature-controller.js`의 소유자별 표시, 입력과 조회 책임을 점검한다. 기존 `wealth-real-estate-data-model.js`, `wealth-real-estate-calculation.js`, `wealth-real-estate-view.js`, `wealth-real-estate-sale-controller.js`를 우선 재사용한다. 공동명의 지분·대출 연결·매도손익·API 계약은 유지한다.

#### 단계

1. M240 공개 함수·상태·호출자 목록 작성
2. M241 보유·매도 데이터 갱신 경계 확인
3. M242 소유자별 지분 선택 로직 점검
4. M243 평가액·보증금·연결 대출 집계 책임 검토
5. M244 요약 표시와 기존 계산 모듈 연결 정리
6. M245 보유·매도 카드 표시 책임 분리
7. M246 공동명의 입력과 지분 검증 연결 정리
8. M247 시세 조회의 응답 적용·실패 처리 점검
9. M248 저장·삭제·매도 흐름과 이벤트 연결 정리
10. M249 변경 범위 검사와 화면 확인 및 문서 갱신

#### 검증

가상 데이터로 자가·임대·임차·매도, 단독·공동명의, 연결 대출과 빈 결과를 확인한다. 화면 디자인 변경이 생기면 PC·모바일 브라우저 비교를 진행한다. 운영 배포는 사용자 담당이다.

구현과 변경 범위 검증 결과는 [진행 기록](../../MODULARIZATION.md)을 참고한다.


## 원문 M240_249_REAL_ESTATE_PROGRESS.md

### M240~M249 부동산 모듈화 진행 기록

[계획](../../MODULARIZATION.md) · [프로젝트 상태](../../PROJECT_STATE.md)

#### 구현

- M240~M241 — 기능 컨트롤러의 공개 함수와 보유·매도 갱신 경계를 유지했다.
- M242~M244 — `wealth-real-estate-screen-model.js`로 소유자 지분, 평가액·보증금·대출·매도손익 집계와 탭 선택을 이동했다.
- M245 — `wealth-real-estate-card-renderer.js`로 보유·매도 카드 표시를 이동했다. 기존 뷰를 재사용한다.
- M246 — `wealth-real-estate-form-controller.js`와 폼 이벤트 모듈로 공동명의 입력·지분 표시를 분리했다.
- M247 — `wealth-real-estate-market-controller.js`로 KB 조회를 분리하고 입력 변경·대화상자 닫힘 뒤 오래된 응답을 무시한다.
- M248 — `wealth-real-estate-form-payload.js`로 저장 값 구성을 분리했다. 기존 공통 저장·삭제와 매도 컨트롤러를 유지한다.
- M249 — 스크립트 순서와 테스트 번들을 갱신했다. 지분·대출·매도 집계, 폼 요청 구성, 시세 응답 경합 계약을 검사했다.

#### 검증

JS 구문 검사와 diff 공백 검사를 수행했다. 변경 범위 pytest 9건, Chromium 대화상자 검사 2건, 추가 부동산 계약 검사 3건이 통과했다. 추가 검사에는 앞서 실행한 집계 검사 1건이 포함된다. 브라우저 검사는 합성 데이터 기준이다. 전체 회귀 검사와 운영 계좌 검증은 수행하지 않았다.


## 원문 M250_259_DIVIDEND_INTELLIGENCE_PLAN.md

### M250~M259 배당 분석 서비스 모듈화 계획

#### 선정 이유

`app/services/dividend_intelligence.py`는 약 700줄로, 배당 근거 평가와 계좌별 배분, 정확도 요약, 알림 생성·발송·중복 상태 저장을 함께 담당한다. 공식 자료 조회는 `dividend_official_sources.py`, 비동기 알림은 `dividend_intelligence_async.py`에 이미 분리되어 있다. 이 두 모듈의 계약을 유지하면서 분석과 알림의 책임을 분리한다.

#### 범위

| 단계 | 작업 |
| --- | --- |
| M250 | 공개 함수, 호출자, 테스트에서 참조하는 내부 함수와 응답 계약을 정리한다. |
| M251 | 배당 근거 정규화와 최선 근거 선택을 분리한다. |
| M252 | 종목별 그룹과 계좌별 보유 수량 배분을 분리한다. |
| M253 | 종목 화면 자료와 신뢰도 요약 구성을 분리한다. |
| M254 | 과거 예측 정확도 요약을 분리하고 기존 결과를 유지한다. |
| M255 | 알림 전송 이력 읽기·쓰기와 사용자별 경로를 분리한다. |
| M256 | 공시·확정 배당 및 개인별 금융소득 알림 생성 책임을 분리한다. |
| M257 | 발송 결과 처리와 중복 방지를 분리하고 기존 공개 진입점을 연결한다. |
| M258 | 공식 자료 조회와 예약·비동기 호출 경로를 점검하고 회귀 검사를 실행한다. |
| M259 | 변경 범위 검증 결과와 남은 운영 확인을 문서화한다. |

#### 보존할 계약

- `build_dividend_intelligence_summary`와 두 공개 알림 함수의 입력·출력 및 예외 동작을 유지한다.
- 실제 지급액, 세후 스크리닝, 기준일, 계좌 귀속과 가족 개인별 기준을 변경하지 않는다.
- 알림은 기존 동의 설정과 이벤트 키를 사용한다. 사용자별 전송 이력 파일 형식과 보존 한도를 유지한다.
- 기존 테스트의 패치 대상과 호출자를 확인해 필요한 경우 실제 새 책임 위치에 맞춰 전환한다.
- 이 단계에서는 공식 자료 공급자 확대, 금융 계산식 변경, 운영 배포를 계획하지 않는다.

#### 검증 순서

기존 `test_dividend_intelligence.py`, `test_dividend_intelligence_alert_dedup.py`, `test_dividend_intelligence_async_retention.py`와 공식 배당 근거·고배당 자격 관련 계약 검사를 사용한다. 분리 전후 결과, 사용자별 이력 격리, 중복 발송 방지, 예약 경로를 확인한다. 화면 변경이 생기면 해당 합성 화면 검사도 포함한다.

#### 상태

분석 책임을 `dividend_intelligence_evidence.py`, `dividend_intelligence_views.py`,
`dividend_intelligence_accuracy.py`로 분리했다. 알림 이력은
`dividend_intelligence_alert_state.py`, 생성·발송은
`dividend_intelligence_alerts.py`로 이동했다. 기존 공개 진입점은 유지했다.

기존 알림 테스트의 패치 대상을 실제 책임 모듈로 전환했다.
배당 분석·알림 중복·비동기 유지·공식 자료·향후 예상·스냅샷·고배당 자격
검사 157건과 하위 검사 76건을 통과했다. 배당 화면의 차트·글꼴과 모드 전환
Chrome 검사 5건을 통과했다. Oracle 운영 화면 확인은 남아 있다.



## 초기 단계 및 M130~M219 기록

단계별 원문과 후속 구현 기록을 아래에 통합했다. 각 기록은 당시 상태이며 현재 상태는 PROJECT_STATE를 따른다.

## 원문 M146_159_PROGRESS.md

# M146~M159 진행 기록

## 순서별 적용 범위

1. M146~M148은 저장 환율의 유효성 및 대체 출처, 공통 폼 환율 검증, 대시보드 환산을 정리했다.
2. M149~M150은 기존 리밸런싱의 버전 검사와 화면 무효화를 유지하고 매도 가능 수량 미확인 및 탐색 한도 경고를 추가했다.
3. M151~M154는 배당 응답의 소유자·기간 검사를 분리하고 배당 기간 필터와 실현손익 집계를 공통 모델에 연결했다. 배당·실현손익 차트 구성을 각 뷰로 이동했다. 두 소득 저장 경로는 공통 JSON 요청과 기존 저장 보호 기능을 사용한다.
4. M155~M156은 실현손익 집계를 대시보드 모델로 분리하고 히트맵 렌더링을 히트맵 뷰로 이동했다.
5. M157~M159는 새 파일의 HTML 순서, 테스트 의존 목록, 미리보기 허용 목록을 갱신했다. 최종 검증 결과는 아래에 기록한다.

## 적용한 변경

- M146, M148에서 저장된 USD 환율, 환율 정보, 별도 저장 환율 순으로 유효한 값을 확인한다. 값이 없으면 기존 호환 대체값 1385를 적용하고 대시보드에 추정 출처를 표시한다. 실시간 조회 실패 시 기존 저장 환율은 유지된다.
- M147에서 배당·실현손익 폼이 사용하는 환율 입력 검증을 공통화했다.
- M155의 실현손익 집계에 이익·손실 금액을 추가하고 실현손익 화면의 기간별 집계를 공통 모델로 연결했다.

## 검증 결과

리밸런싱, 배당, 실현손익, 대시보드, 매매일지 정밀도, 화면 계약의 최종 통합 검사에서 103건과 하위 검사 21건이 통과했다. Starlette 사용 중단 예정 경고 1건이 발생했다. JS 구문 및 변경 공백 검사도 통과했다. 운영 설치와 실계좌 확인은 별도다.

PR #507 병합 커밋 `c006b0411485b653af8fea71e36739f21cf04e6b`의 [이미지 빌드·게시 작업](https://github.com/sagesaint84/wealth/actions/runs/50868793474)이 성공했다. 운영 서버의 설치 SHA와 실제 계좌 화면은 아직 확인되지 않았다.


## 원문 M160_165_MODULARIZATION_PLAN.md

# M160~M165 모듈화 계획

## 범위 결정

M146~M159 이후에는 최근 변경이 집중된 전략 버킷과 공통 기간 선택을 우선 검토한다. `wealth-planning-buckets.js`에는 편집 양식, 저장, 색상 선택, 도넛과 구성 내역 처리가 함께 있다. `wealth-period-header.js`는 화면별 기간 선택을 연결한다. 아래 순서로 책임을 분리하고 기존 저장 및 조회 동작을 유지한다.

## 진행 순서

1. **M160 버킷 편집 상태** 이름, 비중, 색상과 변경 여부를 관리하는 코드를 분리한다. 변경 없는 저장은 양식을 닫는다.
2. **M161 버킷 저장** 버전 검사와 중복 이름, 목표 합계 검증, 저장 실패 처리를 한 경로로 정리한다.
3. **M162 버킷 화면** 목표·현재 도넛, 비중 막대와 구성 내역 표시를 분리한다. 선택과 키보드 조작을 유지한다.
4. **M163 계좌 기본 분류** 계좌별 기본 버킷과 개별 종목 분류의 화면 처리를 분리하고 예수금 현금 분류를 유지한다.
5. **M164 기간 연결** 상단 기간 선택의 화면 전환과 히트맵 전체 표시 변환을 분리한다. 사용자 지정 기간 입력 위치를 유지한다.
6. **M165 통합 검증** 관련 화면과 저장 계약 검사를 실행하고 결과 및 문서 연결을 정리한다.

## 검증 범위

전략 버킷 화면, 색상 선택, 분류 저장과 공통 기간 선택의 기존 검사를 사용한다. 저장 실패와 변경 없는 저장, 가족 범위 전환을 확인한다. 서버 API와 저장 형식 변경은 현재 계획에 포함하지 않는다.

## 보류

매매일지 추가 성능 작업은 지연이 다시 확인되면 검토한다. OCR 대량 저장과 AI 계좌 상담은 기존 보류 상태를 유지한다.

구현과 관련 검사 결과는 [M160~M165 진행 기록](../../MODULARIZATION.md)에 정리했다. [이전 진행 기록](../../MODULARIZATION.md)


## 원문 M160_165_PROGRESS.md

# M160~M165 진행 기록

## 구현

1. M160 `wealth-bucket-editor-model.js`에 목표 비중 검증과 편집 검증을 옮겼다. `wealth-planning-buckets.js`의 목록 편집과 편집 창이 호출한다.
2. M161 같은 모듈의 `payload`로 버킷 저장 요청을 구성한다. 삭제한 버킷의 분류 참조를 정리하고 기존 버전 검사와 오류 처리를 유지한다.
3. M162 `wealth-bucket-legend-view.js`로 도넛 패널과 범례 생성을 옮겼다. 현재 선택 상태는 호출자가 전달한다.
4. M163 `wealth-bucket-assignment-view.js`로 계좌 기본 분류 선택 표시를 옮겼다. 편집 모델은 종목 분류 요청과 선택 항목을 구성한다.
5. M164 `wealth-period-selection.js`로 기간 이름과 히트맵 기간 변환을 옮겼다. 상단 기간 선택기가 호출한다.
6. M165 HTML 로딩 순서와 미리보기 목록을 갱신하고 관련 구문 및 화면 검사를 실행한다.

## 계약

기존 API, 버킷 저장 형식, 현금 분류와 화면 디자인을 유지한다. 변경 없는 저장은 양식을 닫고 저장 실패 시 입력을 보존한다.

## 검증

JS 구문과 변경 공백 검사를 통과했다. 버킷 비교, 색상, 기간 선택, 계좌 분류와 전략 버킷 계약 검사에서 33건이 통과했다. 초기 검사에서 계좌 분류 변경 상태와 저장 후 양식 닫기를 확인하는 테스트를 수정하고 재검증했다. 운영 화면은 확인하지 않았다.

색상 저장 추가 검사 8건이 통과했다. PR #511 병합 SHA `38c97aec8ae7b46c5227c3995e2710d83feff257`의 [이미지 빌드·게시](https://github.com/sagesaint84/wealth/actions/runs/50961061470)가 성공했다. 운영 설치는 별도 확인한다.


## 원문 M166_171_PROGRESS.md

# M166~M171 구현 기록

1. M166 `wealth-ledger-reads.js`로 조회 범위, 중복 요청과 오래된 응답 무시를 분리했다. 기능 컨트롤러가 기간과 렌더링 함수를 전달한다.
2. M167 `wealth-ledger-data.js`의 `loadSelection`이 월별·연간·지정 기간 조회를 조정한다. 기존 월별 조회와 집계를 재사용한다.
3. M168 `wealth-ledger-transactions-model.js`에 거래 요청 데이터 구성을 옮기고 `wealth-ledger-transaction-actions.js`에서 호출한다. 금액·내용 검증도 모델에서 처리하며 결제 선택은 거래 동작에 남긴다.
4. M169 `wealth-ledger-writes.js`로 공통 저장 및 성공·오류 처리를 옮겼다. 거래 삭제는 거래 동작에서 기존 확인 처리를 사용한다.
5. M170 반복 거래와 파일·텍스트 가져오기를 각각 `wealth-ledger-recurring-actions.js`, `wealth-ledger-import-actions.js`로 분리했다. 카드 컨트롤러도 기존 공통 저장을 재사용한다.
6. M171 HTML 로딩 순서와 기능 컨트롤러 연결을 갱신했다.

## 계약과 검증

화면 디자인, API 경로, 거래 요청 필드, 계좌 연동과 가져오기 방식을 유지한다. 변경 JS 구문 검사와 git diff --check를 통과했다. 초기 회귀에서 Chrome 8건이 실패했다. 공통 기간 선택으로 숨겨진 구형 버튼을 참조하던 검사를 현재 UI에 맞췄다. 관련 pytest 재실행 결과 250건이 통과했다. 운영 서버 업데이트는 사용자 담당이다.

PR #512를 main 6cd303로 병합했다. [이미지 빌드·게시](https://github.com/sagesaint84/wealth/actions/runs/50985463482)가 성공했다. 운영 설치는 사용자 담당이다.


## 원문 M172_177_PROGRESS.md

# M172~M177 구현 기록

1. M172 출처 이름, 링크 검증, 계산 상태와 월 미정 사유를 wealth-dividend-presentation-model.js로 분리했다.
2. M173 지급월 정규화와 통화별 종목 키를 같은 모델에서 제공한다.
3. M174 기존 세후 월별 귀속 계산을 모델로 이동했다. 연간 합계, 미귀속 금액과 반올림 규칙을 유지했다.
4. M175 wealth-dividend-intelligence-view.js가 출처 배너, 현금흐름과 계좌별 상세를 표시한다.
5. M176 wealth-dividend-preferences.js로 월 목표 저장과 알림 설정 조회·저장을 옮겼다. 기존 저장 키와 API를 유지했다.
6. M177 기존 renderDividends 연결과 HTML 로딩 순서를 정리하고 정적 검사와 Chrome 미리보기의 모듈 연결을 갱신했다.

## 검증

관련 회귀 최초 82건 통과·1건 실패. 기존 ETF 표시 검사에서 분리 이전 파일을 참조하던 부분을 실제 공급자 파일로 수정했다. 정적 검사 재실행 48건 통과, 앞서 Chrome 검사 35건 통과. JS 구문 및 git diff --check 통과.

금융 계산식과 화면 디자인은 유지했다. 운영 서버 업데이트는 사용자 담당이다.


## 원문 M178_183_PROGRESS.md

# M178~M183 금융소득 시나리오 구현

1. M178 고배당·현금흐름·투자 입력 구성을 모델로 분리했다.
2. M179 요청 조합과 입력 검증을 모델에 모았다.
3. M180 API 요청을 분리하고 기존 응답 순서·가족 범위 보호를 유지했다.
4. M181 결과와 혜택 카드 표시를 뷰로 분리했다.
5. M182 공식 혜택 조회와 선택 상태를 별도 모듈로 분리했다.
6. M183 화면 연결과 스크립트 순서를 정리했다.

## 검증

관련 정적 검사 37건과 하위 검사 11건, Chrome 시나리오·혜택 검사 7건 통과.
Chrome 검사에서 결과 뷰의 입력값 참조 누락을 수정한 후 재검증했다.
서버 계산과 저장 계약은 유지했다. 운영 업데이트는 사용자 담당이다.


## 원문 M184_189_PROGRESS.md

# M184~M189 배당 세후 화면 모듈화

1. M184 기존 배당 표시 책임과 모델·설정 호출을 확인했다.
2. M185 종목·계좌별 근거 행과 계좌 상세를 evidence 뷰로 이동했다.
3. M186 출처 배너, 공식 자격, 예측 정확도 표시를 분리했다. 기존 표시 모델과 공통 포맷을 사용한다.
4. M187 세후 요약과 월별 현금흐름 표시를 각각 분리했다.
5. M188 기존 목표 저장·알림 설정 연결과 예상 모드 전환을 유지했다.
6. M189 HTML 및 미리보기 로딩 순서와 정적 검사 소스 목록을 갱신했다.

## 검증

JS 구문과 변경 공백을 확인했다. 화면과 금융 계산·API·저장 계약은 유지했다.
운영 업데이트는 사용자 담당이다.

관련 정적 pytest 43건과 Chrome 화면 검사 8건이 통과했다. JS 구문 검사와 `git diff --check`도 통과했다.


## 원문 M190_195_MODULARIZATION_PLAN.md

# M190~M195 보험·연금 화면 모듈화 계획

1. M190 국민연금 납부 이력 검증과 연도별 표시 자료를 분리한다.
2. M191 납부 이력 카드와 편집 행을 전용 뷰로 이동한다.
3. M192 이력 편집 상태, 저장 요청과 이벤트를 전용 컨트롤러로 이동한다.
4. M193 보험·연금 상품 입력의 저장 데이터 구성을 기존 폼 모델에 모은다.
5. M194 노란우산 연도별 공제 표시 계산을 모델로 분리하고 기존 표 뷰를 재사용한다.
6. M195 로딩 순서와 호출을 연결하고 관련 검사 및 전체 테스트를 확인한다.

기존 API, 납부 이력 충돌 검증, 세금 계산식과 화면 디자인을 유지한다. 운영 배포는 사용자가 진행한다.


## 원문 M190_195_PROGRESS.md

# M190~M195 보험·연금 화면 모듈화

1. M190 국민연금 이력 입력 검증을 `wealth-national-pension-history-model.js`로 분리했다.
2. M191 이력 카드와 편집 행을 `wealth-national-pension-history-view.js`로 이동했다.
3. M192 편집 상태, 저장 요청과 이벤트를 `wealth-national-pension-history-controller.js`로 이동했다.
4. M193 상품 저장 데이터 구성을 기존 보험 폼 모델로 이동했다.
5. M194 노란우산 한도와 연도별 표시 계산을 폼 모델로 옮기고 기존 표 뷰를 재사용했다.
6. M195 기존 보험 컨트롤러, HTML과 미리보기의 로딩 순서를 연결했다.

## 검증

- 관련 보험·연금 검사 130건 통과, 국민연금 Chrome 3건은 기존 코드에서도 실패했다. 테스트의 가족 선택을 실제 선택 경로로 연결한 뒤 3건 통과했다. 하위 검사 15건 통과.
- JS 구문과 변경 공백 확인 완료.
- 전체 pytest는 초기 13%에서 여러 실패를 확인해 중단했다. 실패 재검사에서 30건 실패·64건 통과가 발생했다. KIS/KB 동기화 검증, 기존 파일 위치를 참조하는 정적 검사, 시장·설정 화면 검사 등이 포함된다.
- 전체 통과 조건 미충족으로 커밋·푸시·병합은 보류했다. 전체 검사 완료 및 기존 실패 원인 확인이 남았다.
- 기존 금융 계산·API·저장 계약과 화면 디자인은 유지했다.

## 추가 재검사
- KIS 응답 종료 헤더와 KB 기존 보유종목 시장 정보가 없는 테스트 fixture를 보완했다. 금융 보호 로직은 유지했다.
- 계좌 마스킹 및 일간 지표 검사의 모듈 소유 경로, 금융 잠금 검사 범위, CNN 화면 테스트의 시장 상태 참조를 현재 구조에 맞췄다.
- 관련 63건과 하위 검사 4건 통과.
- 비 Chrome 검사에서 1,329건 통과 후 10건 실패로 중단했다. 배당 호출 위치, 도넛 Node 검사, 금융소득 경로, 기간 선택 검사 등이 남았다.
- Chrome 재검사에서도 기본계좌·대화상자 검사 실패가 남았다. 전체 통과가 확인되지 않아 커밋·푸시·병합하지 않았다.
- 노란우산 연도 입력 개선은 [별도 계획](../implementation-history/YELLOW_UMBRELLA_YEAR_INPUT_PLAN.md)에 정리했다.

## 리밸런싱 표시 간소화
- 정상 목표 합계 문구와 계산 결과 하단의 안내 문구를 제거했다.
- 목표 합계가 잘못된 경우의 입력 안내와 실제 계산 결과는 유지했다. API 경고 및 계산 계약은 변경하지 않았다.
- 리밸런싱 화면 회귀 검사와 문구 표시 검사를 통과했다.

## 병합 전 전체 검사
- 전체 검사 첫 실패에서 중단했다. 670건 통과 후 기본계좌 Chrome 테스트가 실패했다.
- 테스트가 브라우저에 캐시된 기본값을 서버 값 변경만으로 갱신된다고 가정했다. 계좌가 목록에서 사라지는 상황으로 fixture를 수정하고 해당 4건을 통과했다.
- 전체 검사 재통과는 아직 확인되지 않았다. 커밋·푸시·병합은 보류했다.

## 빠른 변경 검증

- `test-current-changes.ps1`에 M190~M195, 노란우산 연도 입력, 계좌 리밸런싱에 직접 연결된 5개 테스트 파일을 묶었다.
- 해당 검사 56건이 60.24초에 통과했다. 전체 테스트를 반복 실행하는 대신 변경 작업 중 이 검사를 사용한다.
- 전체 테스트의 기존 실패는 이 검사로 해소되지 않는다. 사용자가 변경 범위 검사 통과 후 우선 병합을 승인했으며, 기존 실패는 별도 테스트 정리 작업으로 추적한다.

## 최종 상태

M190~M195는 PR #516으로 병합했다. 후속 테스트 정리는 PR #522로 병합했으며 전체 검사 실패·오류 0건을 확인했다. 다음 단계는 [M196~M201 계획](../../ROADMAP.md)을 참고한다.


## 원문 M196_201_PROGRESS.md

# M196~M201 배당 화면 컨트롤러 정리

1. M196 조회·기간·요약·입력의 호출 경로를 확인했다. 기존 읽기와 뷰 모듈은 유지했다.
2. M197 실제 배당의 준비된 응답 검증을 기존 `preparedActualDividendResponse` 호출로 통일했다. 사용자·연도·모드·세대·기간 검증을 유지한다.
3. M198 기간 연도와 재조회 판단을 `wealth-dividend-screen-model.js`로 이동했다. 상태 변경과 요청 실행은 컨트롤러가 담당한다.
4. M199 실제 배당 요약 계산과 표시 문구 구성을 같은 모델로 이동했다. 화면 출력은 기존 요약 뷰를 사용한다.
5. M200 예상 배당 요약과 상세 항목 구성을 같은 모델로 이동했다. 기존 입력·가져오기·저장 중복 방지는 유지했다.
6. M201 HTML 로딩 순서, 미리보기 허용 목록, 정적 검사 의존성을 갱신했다.

## 검증

- 관련 7개 테스트 파일에서 96건과 하위 검사 27건 통과.
- 변경 JS 구문과 `git diff --check` 확인.
- 금융 계산 API, 저장 형식, 화면 디자인은 유지했다. 전체 테스트와 운영 배포는 이번 변경에서 실행하지 않았다.


## 원문 M202_207_PROGRESS.md

# M202~M207 투자 화면 주식기록 책임 분리

1. M202 투자 컨트롤러와 기존 보유종목·히트맵·주식기록 모듈의 책임을 확인했다. 기존 전용 뷰는 유지했다.
2. M203 주식기록 조회를 `wealth-asset-records-data-controller.js`로 이동했다.
3. M204 소유자 필터와 조회 세대·세션 검증을 조회 모듈에 모았다. 전체 범위의 기존 기록 선택 규칙을 유지했다.
4. M205 주식기록 저장 값의 호환 필드와 숫자 정리를 `buildPayload`로 이동했다.
5. M206 저장 이벤트와 저장 후 재조회를 조회 모듈에 연결했다. 기존 API와 화면 호출은 유지했다.
6. M207 HTML·미리보기 로딩과 테스트 의존성을 갱신했다. 소유자 변경 중 이전 응답 무시와 저장 값 검사를 추가했다.

## 검증

- 관련 검사 68건, 하위 검사 21건 통과.
- Chrome 화면·초기화 검사 30건 통과.
- JS 구문과 `git diff --check` 확인.
- 스냅샷 API, 금융 계산과 저장 형식, 화면 디자인은 유지했다. 전체 테스트와 운영 배포는 실행하지 않았다.


## 원문 M208_213_PROGRESS.md

# M208~M213 보유종목 편집·가져오기 정리

1. M208 기존 계좌 모델, 보유종목 대화상자, 저장·가져오기 이벤트를 확인했다.
2. M209 계좌 선택과 소유자 변경 이벤트를 `wealth-holding-form-controller.js`로 이동했다.
3. M210 보유종목 저장 값의 숫자 변환과 섹터 변경 여부 처리를 `buildPayload`로 모았다.
4. M211 종목 검색 보완과 보유종목 저장 요청을 같은 컨트롤러에 연결했다.
5. M212 파일 가져오기 제출과 완료 후 대시보드 갱신 연결을 이동했다.
6. M213 HTML·미리보기 로딩과 정적 검사 의존성을 갱신하고 폼 계약 검사를 추가했다.

## 검증

- 관련 검사 118건, 하위 검사 33건 통과.
- FastAPI의 Starlette 테스트 클라이언트 사용 중단 예정 경고 1건이 있었다.
- JS 구문과 `git diff --check` 확인.
- 기존 계좌 검증, API·저장 형식 및 화면 디자인을 유지했다. 전체 테스트와 운영 배포는 실행하지 않았다.


## 원문 M214_219_HEATMAP_PROGRESS.md

# M214~M219 히트맵 표시 정리

기존 모델과 뷰의 책임을 유지하면서 기간 수익률 계산을 통합했다.

1. M214 모델·뷰·컨트롤러의 기간 선택과 범례 경로를 대조했다.
2. M215 선택 기간 수익률을 모델의 selectedRate로 모았다.
3. M216 자동 색상 범위도 같은 수익률을 사용해 0%와 누락 값의 처리 기준을 맞췄다.
4. M217 면적형 뷰의 중복 기간 계산과 비중 변경을 제거했다.
5. M218 카드·면적형·툴팁에 공통 함수를 연결하고 전체 기간 표기를 정리했다.
6. M219 기간별 값·0%·누락·자동 및 고정 범위 검사를 추가했다.

## 검증

공통 모델·기간 헤더·투자 기간 검사 29건, 합성 Chromium 카드·면적형 표시 검사 2건 통과. 412·1280px에서 확인했다. 화면 배치와 금융 저장 계약은 유지했다.


## 원문 MODULARIZATION_130_144_IMPLEMENTATION.md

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

1차 사용자 결과는 일반 23 FAIL/110 PASS/21 subtests PASS, 브라우저 13 FAIL/12 PASS/경고 2건이다. [실패별 분류·기준 소스 대조·후속 수정](../../MODULARIZATION.md)을 기록했다. 수정 후 사용자 재검증은 아직 PENDING이며 아래 최초 정적 PASS와 구분한다.

정적 검증은 변경 JS 및 신규 공통 모듈의 `node --check`, 변경/신규 Python의 AST 파싱, 의존 JSON 파싱, `git diff --check`다. 동적 테스트는 실행하지 않았다.

실행 결과: **JS 16파일 구문 PASS, Python 8파일 AST PASS, 의존 JSON 파싱 PASS, diff 공백 검사 PASS**. index script는 169개/고유 169개이며 누락 파일 0개다. 새 계획·구현·원본 보존본의 로컬 링크 대상 누락도 0개다. 늘어난 세 파일은 실제로 공유하는 작은 책임 모듈이며 초기 파일 수 감소를 성과로 제시하지 않는다. 이 정적 결과는 pytest/Chrome PASS가 아니다.

- 새 tests는 숨겨진 원본 갱신·소유자 변경·세션 무효화·legacy 이벤트 보존·데이터 반영과 이벤트 순서·queue 실패/재시도·개별 key 격리·순수 매도 후보 규칙·실제 자산 순서를 확인한다.
- 기존 startup VM helper는 실제 의존 bundle을 읽도록 갱신했다. 계좌 요약의 옛 DOM 감시 문자열 요구는 데이터 이벤트/공통 queue/DOM 감시 금지 계약으로 바꿨다. 테스트 삭제·skip/xfail 추가·timeout 증가는 없다.
- 신규 Node fixture는 긴 소스를 `-e` 인자가 아닌 stdin으로 전달해 Windows 명령줄 길이 제한을 피한다. 숫자 형식 helper의 기존 검사는 view 초기화까지 잘라 실행하지 않도록 추출 범위만 좁혔고 계산 assertion은 유지했다.
- Chrome는 기존 합성 서버만 사용한다. 계좌 DOM 변경 35회에 전역 색상 탐색·accountsPanel 전체 탐색·숨겨진 홈 출력이 없는지와 최신 자료의 지연 출력, 변경 없는 재진입을 검증하고 settleMs를 기록한다. 시간 임계값으로 임의 통과시키지 않는다.

**최종 PowerShell 명령과 실제 Performance 측정 순서는 [성능 점검 문서](../../UI_AND_PORTFOLIO.md)에 한 묶음으로 관리한다.** 이번 구현 결과와 과거 369 PASS/144 subtests는 별개다. 사용자 결과 확인 후 실패 원인별로 수정하고 승인된 Git 통합을 진행한다.


## 원문 MODULARIZATION_130_144_RETEST.md

# M130~M144 1차 사용자 검증과 후속 수정

## 실제 결과

사용자 첨부 로그를 확인했다. 일반 검사는 **23 FAIL / 110 PASS / 21 subtests PASS**, 브라우저는 **13 FAIL / 12 PASS / 경고 2건**이다. 전체 저장소 테스트 결과는 아니다. 에이전트가 pytest·Node 동적 검사·Chrome를 실행한 결과가 아니다.

[36개 실패 node ID와 실행 요약](../validation/m130-144-first-run-failures.json)을 보존했다. 브라우저 로그는 공통 wait/evaluate helper 경로를 첫 스택으로 출력하므로 색상 8건은 실제 테스트 파일 `test_color_preferences_chrome.py`로 구분해 기록했다. 원본 로그는 사용자 첨부 일반 `37a556f3-8335-4ae8-9fe8-5ff6fd7acaa2`, 브라우저 `d3ff1fc0-c816-48a8-975d-5057151cb70f`가 근거다.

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

변경 JS/Python 구문·JSON·diff 검사는 에이전트가 정적으로 확인한다. 동적 재검증은 사용자가 [최종 PowerShell 묶음](../../UI_AND_PORTFOLIO.md)을 실행한다. 재실행 로그 파일명은 `*-retest`로 구분해 첫 결과를 덮어쓰지 않는다. Commit·Push·Merge, CI·이미지 빌드·운영 배포는 진행하지 않았다.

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


## 원문 01.md

# 01 공통 화면과 기간 선택

## 변경

실현손익·배당의 기간 선택 갱신을 공통화하고 가계부 제목을 공통 헤더에 연결했다. 좁은 화면에서 제목과 작업 버튼이 줄바꿈된다.

## 관련 코드

app/static/wealth-income-feature-controller.js · wealth-ui-density.css

## 목업

![화면 목업](../visual-evidence/modules-2/desktop.png)

![모바일 목업](../visual-evidence/modules-2/mobile.png)

목업은 예시 자료를 사용한 배치 참고 화면이다. 내부 계산·저장 변경의 실행 증거로 사용하지 않는다.

## 검증 및 남은 확인

PC·모바일 합성 헤더 확인. 실제 입력 상태와 키보드 조작은 운영 확인 대기.


## 원문 02.md

# 02 매매일지와 환율

## 변경

정밀 소수 계산은 WealthDecimal을 사용한다. 일별 환율 차트 병합을 공통 함수로 분리해 비동기·기존 동기 조회가 재사용한다. 토스 기준환율 우선순위와 저장 정책은 유지한다.

## 관련 코드

app/static/wealth-decimal.js · app/services/historical_fx.py · journal_toss_fx.py

## 목업

![화면 목업](../visual-evidence/modules-2/stage-2.png)

목업은 예시 자료를 사용한 배치 참고 화면이다. 내부 계산·저장 변경의 실행 증거로 사용하지 않는다.

## 검증 및 남은 확인

JS 구문·Python AST 확인. 실제 체결 시각 환율 조회는 PENDING.


## 원문 03.md

# 03 증권사 실현손익 가져오기

## 변경

실현손익 조회 표의 행 선택 이벤트를 기존 WealthBrokerUI에 위임했다. 기존 미리보기·귀속·저장 경로는 유지한다.

## 관련 코드

app/static/wealth-broker-realized-screen-controller.js · wealth-broker-ui.js

## 목업

![화면 목업](../visual-evidence/modules-2/stage-3.png)

목업은 예시 자료를 사용한 배치 참고 화면이다. 내부 계산·저장 변경의 실행 증거로 사용하지 않는다.

## 검증 및 남은 확인

JS 구문 확인. 실제 증권사 조회·가져오기·중복 확인은 PENDING.


## 원문 04.md

# 04 보유종목 동기화 범위

## 변경

검증된 계좌·시장 범위를 벗어난 보유종목 검사를 별도 함수로 분리했다. 기존 보유종목 변경 전에 검증하는 순서를 유지한다.

## 관련 코드

app/services/broker_holdings_sync.py

## 목업

![화면 목업](../visual-evidence/modules-2/stage-4.png)

목업은 예시 자료를 사용한 배치 참고 화면이다. 내부 계산·저장 변경의 실행 증거로 사용하지 않는다.

## 검증 및 남은 확인

Python AST 확인. 빈 응답·부분 실패·계좌 범위의 격리 검증은 PENDING.


## 원문 05.md

# 05 주식 화면 정렬

## 변경

일반·절세계좌 보유종목의 정렬 방향을 공통 표 모듈로 이동했다. 선택 상태는 각 화면에서 유지한다.

## 관련 코드

app/static/wealth-sortable-table-view.js · wealth-investment-feature-controller.js

## 목업

![화면 목업](../visual-evidence/modules-2/stage-5.png)

목업은 예시 자료를 사용한 배치 참고 화면이다. 내부 계산·저장 변경의 실행 증거로 사용하지 않는다.

## 검증 및 남은 확인

JS 구문 확인. 실제 계좌 전환과 정렬 화면 확인은 PENDING.


## 원문 06.md

# 06 서비스 책임 분리

## 변경

종목 섹터 분류, 가계부 가져오기 식별·중복 경고, 시장 기간별 지표를 각각 별도 모듈로 이동했다. 기존 서비스의 공개 이름은 재노출한다.

## 관련 코드

app/services/stock_sectors.py · ledger_import_identity.py · market_period_metrics.py

## 목업

![화면 목업](../visual-evidence/modules-2/stage-6.png)

목업은 예시 자료를 사용한 배치 참고 화면이다. 내부 계산·저장 변경의 실행 증거로 사용하지 않는다.

## 검증 및 남은 확인

Python AST 확인. 금융 저장·수익률 회귀 검증은 PENDING.


## 원문 07.md

# 07 잔여 화면 공통 부품

## 변경

공통 헤더·버튼·아이콘·표 정렬 사용처를 연결했다. 화면별 선택 상태와 접근성 이름은 유지한다. 나머지 대화상자·차트의 전환 범위는 추가 조사 대상이다.

## 관련 코드

app/static/wealth-ui-density.css · wealth-sortable-table-view.js

## 목업

![화면 목업](../visual-evidence/modules-2/stage-7.png)

목업은 예시 자료를 사용한 배치 참고 화면이다. 내부 계산·저장 변경의 실행 증거로 사용하지 않는다.

## 검증 및 남은 확인

PC·모바일 합성 헤더 확인. 전체 화면과 키보드 회귀는 PENDING.


## 원문 08.md

# 08 대형 파일 책임 분리

## 변경과 이유

- ledger_document_validation.py로 가계부 문서 거래 검증과 정규화를 분리했다. 저장·잔액 반영은 기존 ledger 서비스가 담당한다. 기존 호출은 기본 분류를 전달하는 래퍼를 사용한다.
- trade_journal_precision.py로 체결가·금액의 소수 비교 정책과 차이 표시를 분리했다. 수수료·세금 제외 정책과 허용 한계는 유지했다. 주문 확인·계좌 검증·저장은 기존 서비스에 남겼다.
- web_finance.py의 기존 배당 예측 함수를 명시적인 legacy 이름으로 정리했다. 공식 자료 보강 진입점은 유지한다.
- stock_sectors.py, ledger_import_identity.py, market_period_metrics.py는 각각 분류·가져오기 식별·시장 지표 계산의 소유자다. 기존 서비스에서 사용하던 이름을 재노출해 호출 계약을 유지한다.

파일 길이 자체보다 변경 이유가 다른 책임을 분리했다. 금융 저장과 인증 경로의 재설계는 별도 검증이 필요하다.

## 화면

[기존 화면 배치 참고](../visual-evidence/modules-2/stage-6.png). 이 단계의 추가 분리는 화면 배치를 변경하지 않는다.

## 검증

Python AST와 변경 검사 통과. 금융 비교 경계값, 저장·재조회, 기존 호출자 회귀는 PENDING이다.


## 원문 09.md

# 09 시장 범위 보호와 환율 출처

기준은 PR #475 병합 이후 로컬 후보다. 앱 버전은 2.2.1을 유지하고 정적 자산 리비전은 `2.2.1-scope-fx4`로 갱신했다.

## 변경과 이유

- 보유종목 동기화의 시장 분류를 `holding_market_group`에 모았다. 국내·해외 범위 교체 시 기존 동일 계좌·공급자의 시장을 분류할 수 없으면 교체 전에 보류한다. 알 수 없는 시장을 해외로 간주해 삭제할 위험을 줄인다.
- 증권사 동기화 결과에 범위 확인 필요 상태와 기존 자료 보존 안내를 전달한다.
- 가계부 문서 중복 경고는 경제적 핵심 키를 한 번 색인한다. 기존 거래와 후보 간 비교 순서와 경고 정책을 유지한다.
- 배당·실현손익 환율 조회 응답에 기준일과 출처를 추가했다. 기준일 미확인 대체값은 입력 화면에 표시한다. 날짜 변경 중 늦게 도착한 응답은 현재 날짜와 대조한다. 기존 환율 계산·저장 정책은 유지한다.

## 확인

- Python AST·JS 구문·diff 검사 PASS.
- 시장 분류·기존 자료 보존·문서 중복 경고 격리 테스트를 추가했다. 동적 실행은 PENDING이다.
- [화면 예시](../visual-evidence/scope-fx4/preview.png)는 합성 목업이다. 실제 브라우저 전후 비교와 금융 검증은 PENDING이다.
- 실제 금융 자료 저장, Git 통합, 배포는 이 단계에서 진행하지 않았다.

## 다음

과거 환율의 엄격한 조회와 대체값 사용 범위를 별도로 검토한다. 체결 정밀도 경계와 증권사 귀속 변경 시 오래된 선택 폐기를 검증한다.


## 원문 10.md

# 10 공통 컬러 이모티콘

- 본문 글꼴은 Pretendard를 유지한다. 이모티콘은 토스페이스 원본 웹폰트를 사용한다.
- 기존 `wealth-ui-icon`과 `data-icon` 이름을 유지하고 [공통 이모티콘 스타일](../../../app/static/wealth-emoji.css)에 이름별 그림을 모았다. 주식 탭과 버튼, 주요 메뉴에서 같은 부품을 사용한다.
- 단색 마스크 정의를 제거했다. 토스페이스 웹폰트의 원본 Unicode 범위를 적용하고 공식 웹폰트 12개 조각을 로컬에서 제공한다. 폰트 파일은 수정하지 않았다.
- 원본 출처는 [toss/tossface](https://github.com/toss/tossface/tree/37720aa5cf2ec9a853a9787f29e39002c58cc2e7)이며 라이선스는 `app/static/fonts/tossface/37720aa5/LICENSE`에 있다.
- 정적 자산 및 서비스 워커 리비전은 `2.2.1-tossface1`이다. 앱 버전은 2.2.1이다.

## 화면 확인

[PC](../visual-evidence/tossface1/desktop.png) · [모바일](../visual-evidence/tossface1/mobile.png)

실제 공통 CSS와 로컬 폰트를 사용한 합성 미리보기다. 운영 계정 화면 확인은 PENDING이다.


## 원문 100.md

# 100단계 회귀 기준과 검증

## 변경과 이유

기존 금융 회귀를 격리 환경에서 실행하고 화면 테스트를 HEAD와 비교했다.

원장·자동화·IPO·인증·환율·화면 계약의 기준을 확보한다.

## 검증

대상 357건 PASS, 5건 SKIP, 하위 44건 PASS. 화면 확대 검사 56건 FAIL은 HEAD에서도 동일했다.

## 남은 범위

전체 운영 계좌와 브라우저 검증은 PENDING이다.

화면 배치와 시각 디자인 변경은 없어 신규 PNG 목업은 작성하지 않았다.


## 원문 101.md

# 101단계 환율 출처와 실패 보호

## 변경과 이유

fx_validation.py를 추가하고 web_finance.py, portfolio_price_refresh.py, dividend_records.py에 연결했다.

잘못된 시세를 실시간 값으로 저장하지 않고 공급자 원화 금액과 과거 기록을 보존한다.

## 검증

비정상 환율 및 정상 갱신, 배당 과거 환율 보호 10건 PASS.

## 남은 범위

수동 입력의 레거시 대체 환율과 전체 공급자 원본 대조는 후속 점검 대상이다.

화면 배치와 시각 디자인 변경은 없어 신규 PNG 목업은 작성하지 않았다.


## 원문 102.md

# 102단계 예수금 계산 공통화

## 변경과 이유

wealth-dashboard-owner-model.js의 accountCashKrw를 계좌 목록과 절세계좌 계산에 연결했다.

확인된 0과 미확인을 구별하고 서버의 원화 합계를 우선 사용한다.

## 검증

관련 예수금 회귀 PASS. 실제 가족 화면 대조는 PENDING이다.

## 남은 범위

미확인 계좌를 합계에서 제외할 때 화면에 부분 합계를 명시하는 작업이 남았다.

화면 배치와 시각 디자인 변경은 없어 신규 PNG 목업은 작성하지 않았다.


## 원문 103.md

# 103단계 원장 거래 저장 분리

## 변경과 이유

ledger_transactions.py로 거래 저장·수정을 옮기고 ledger.py에 잠금 진입점을 유지했다.

원장과 포트폴리오의 동시 변경 보호를 유지하며 거래 책임을 분리한다.

## 검증

원장 저장·잔액 부족 회귀 PASS.

## 남은 범위

파일 가져오기 진입점은 기존 facade에 남아 있다.

화면 배치와 시각 디자인 변경은 없어 신규 PNG 목업은 작성하지 않았다.


## 원문 104.md

# 104단계 카드와 반복 차감 분리

## 변경과 이유

ledger_cards.py와 ledger_recurring.py로 정산 및 반복 차감을 분리했다.

재실행과 부분 실패의 책임을 개별적으로 검토할 수 있게 한다.

## 검증

원장·자동화 대상 회귀 PASS.

## 남은 범위

실제 카드사 자료와 운영 재실행은 PENDING이다.

화면 배치와 시각 디자인 변경은 없어 신규 PNG 목업은 작성하지 않았다.


## 원문 105.md

# 105단계 자동화 실행 계획 분리

## 변경과 이유

schedule_resolution.py와 retry_resolution.py로 일정·재시도 판단을 분리했다.

dispatcher.py에서 실행과 계획 판단을 구분한다.

## 검증

자동화 실행 상태·dispatcher·신뢰성 회귀 PASS.

## 남은 범위

실제 알림 전달과 장기 실행은 PENDING이다.

화면 배치와 시각 디자인 변경은 없어 신규 PNG 목업은 작성하지 않았다.


## 원문 106.md

# 106단계 IPO 실행 단계 분리

## 변경과 이유

daily_pipeline.py와 daily_pipeline_finalize.py로 실행 및 마감 처리를 분리했다.

공식 근거 처리 흐름을 호출 가능한 기존 진입점에서 분리한다.

## 검증

IPO 회귀 PASS. 오래된 내부 함수명을 기대하던 테스트를 현재 잠금 기반 갱신 계약에 맞췄다.

## 남은 범위

외부 제공자 실조회와 관찰 적용의 추가 분리는 남았다.

화면 배치와 시각 디자인 변경은 없어 신규 PNG 목업은 작성하지 않았다.


## 원문 107.md

# 107단계 토스 인증 시작 분리

## 변경과 이유

toss_wts_auth_start.py로 인증 시작을 옮기고 기존 로그인 진입점과 프로세스 계약을 유지했다.

사용자별 경로·인자·표준 스트림 보호를 한곳에서 검토한다.

## 검증

인증 프로세스·확인 회귀 PASS, 플랫폼별 5건 SKIP. 구조 검사 대상을 새 구현으로 변경했다.

## 남은 범위

실제 인증과 Linux 프로세스 회수 운영 확인은 PENDING이다.

화면 배치와 시각 디자인 변경은 없어 신규 PNG 목업은 작성하지 않았다.


## 원문 108.md

# 108단계 종목 검색과 시장 조회 분리

## 변경과 이유

stock_master_search.py와 web_market_overview.py로 검색·시장 조회 책임을 분리했다.

종목 식별과 시세 출처 처리의 변경 범위를 줄인다.

## 검증

종목 검색·환율 관련 회귀 PASS.

## 남은 범위

외부 시세 지연과 손상 캐시의 운영 재현은 PENDING이다.

화면 배치와 시각 디자인 변경은 없어 신규 PNG 목업은 작성하지 않았다.


## 원문 109.md

# 109단계 손익과 배당 입력 공통화

## 변경과 이유

wealth-realized-pnl-view.js의 주식 손익 판별을 재사용하고 wealth-dividend-record-fields.js로 세금 입력 변환을 분리했다.

중복 판별과 입력 변환이 화면마다 달라지는 것을 줄인다.

## 검증

실현손익·배당 관련 대상 회귀 PASS. 추가 화면 테스트의 기존 실패는 114단계 참조.

## 남은 범위

전체 조회·저장 제어기의 추가 분리는 남았다.

화면 배치와 시각 디자인 변경은 없어 신규 PNG 목업은 작성하지 않았다.


## 원문 11.md

# 11 과거 환율 조회 책임 분리

## 변경과 이유

- `historical_fx_lookup.py`에 날짜 검증과 기준일 이전 환율 선택을 모았다. 네트워크와 파일 없이 같은 규칙을 검토할 수 있다.
- `historical_fx.py`는 기존 공개 함수를 유지하며 캐시를 읽어 순수 조회 모듈에 전달한다. 매매일지·배당·실현손익 호출 계약을 유지한다.
- 기준일 이전 환율이 없으면 엄격 조회는 미확인을 반환한다. 기존 일반 조회의 최초 환율·기본값 대체 정책은 그대로 유지했다. 해당 정책의 금융 영향은 별도 검토 대상이다.

## 검증

- 날짜 일치·휴일·최초 기록 이전·잘못된 값·빈 입력 테스트를 추가했다. 동적 실행은 PENDING이다.
- 화면 변경은 없어 기존 [환율 표시 목업](../visual-evidence/scope-fx4/preview.png)을 참고한다.
- Python AST와 diff 검사를 수행한다. 실제 금융 자료와 운영 배포는 변경하지 않는다.

## 대체값 경로 검토

| 경로 | 현재 동작 | 후속 검토 |
|---|---|---|
| 엄격 조회 | 기준일 당일 또는 이전의 유효 환율만 반환한다. 없으면 미확인이다. | 휴일·최초 기록 이전·잘못된 값 경계를 검증한다. |
| 일반 조회 | 이전 값이 없으면 캐시의 가장 이른 날짜를 반환할 수 있다. 캐시가 없으면 호출자가 준 값 또는 기본 1385를 사용한다. | 미래 환율과 기본값을 구별할 출처를 정의하고 화면·저장 영향부터 검토한다. |
| 배당 등록·파일 가져오기 | 입력 환율 또는 일반 조회를 사용한다. 배당 재계산은 USD 기록의 환율과 원화 금액을 갱신한다. | 원본 제공 환율·수동 입력·과거 환율의 우선순위와 재계산 대상을 확인한다. |
| 실현손익 | 수동·파일 경로는 일반 조회를 사용할 수 있다. 일부 증권사 자료와 재계산은 엄격 조회 및 출처 제한을 사용한다. | 증권사 원본 원화 금액 보존과 환차손익 포함 여부를 격리 검증한다. |

위 내용은 코드 경로 검토 결과다. 금융 계산 정책 변경은 이번 단계에 포함하지 않았다.

## 다음

일반 조회의 대체값 출처와 적용 범위를 검토하고 체결 정밀도 경계를 격리 검증한다.


## 원문 110.md

# 110단계 금융소득 계산 책임 분리

## 변경과 이유

tax/financial_income_projection.py로 금융소득 전망 계산을 분리하고 기존 진입점을 유지했다.

세금 전망 계산의 호출 계약을 유지하면서 계산 책임을 분리한다.

## 검증

금융소득 전망 회귀 PASS.

## 남은 범위

화면 상태의 추가 분리와 실사용 시나리오 비교는 남았다.

화면 배치와 시각 디자인 변경은 없어 신규 PNG 목업은 작성하지 않았다.


## 원문 111.md

# 111단계 투자 목록과 필터 연결

## 변경과 이유

wealth-heatmap-model.js로 보유종목 그룹화를 옮기고 기존 계좌 집계 모델을 연결했다.

목록과 화면 제어기에서 중복 계산을 줄인다.

## 검증

관련 대상 회귀와 JS 구문 검사로 확인한다.

## 남은 범위

자산·보험·연금 편집 연결의 전체 공통화는 후속 범위다.

화면 배치와 시각 디자인 변경은 없어 신규 PNG 목업은 작성하지 않았다.


## 원문 112.md

# 112단계 스타일과 정적 로딩 정리

## 변경과 이유

wealth-overrides-theme-finance.css를 분리하고 import 순서와 스크립트·PWA 리비전을 갱신했다.

테마 규칙의 소유권을 나누고 변경된 스크립트를 최신으로 로드한다.

## 검증

CSS 순서·정적 참조와 구문을 점검했다.

## 남은 범위

HTML 페이지·모달 분할 및 실제 테마 화면 비교는 PENDING이다.

화면 배치와 시각 디자인 변경은 없어 신규 PNG 목업은 작성하지 않았다.


## 원문 113.md

# 113단계 캘린더 집계 분리

## 변경과 이유

wealth-calendar-model.js에 날짜별 그룹과 일별 합계를 분리하고 캘린더 및 테스트 로더에 연결했다.

조회 결과의 집계와 DOM 렌더링을 분리한다.

## 검증

캘린더 프런트엔드 회귀 PASS.

## 남은 범위

실제 브라우저 응답 지연과 성능 측정은 PENDING이다.

화면 배치와 시각 디자인 변경은 없어 신규 PNG 목업은 작성하지 않았다.


## 원문 114.md

# 114단계 누적 검증과 잔여 범위

## 변경과 이유

대상 회귀와 추가 화면 검사 및 원본 HEAD 비교를 수행했다.

기존 실패와 신규 변경의 영향을 구분해 후속 우선순위를 정한다.

## 검증

대상 368 PASS, 5 SKIP, 하위 44 PASS. 신규 보호 테스트 10건과 공통 화면 모델 테스트 1건을 포함한다. 추가 검사 56 FAIL은 HEAD에서도 동일, 33 PASS 및 하위 23 PASS. 변경 Python AST와 JS 구문 검사 및 git diff --check PASS.

## 남은 범위

전체 화면 계약 테스트 정비, 운영 금융 대조, 브라우저·성능·배포는 PENDING이다.

화면 배치와 시각 디자인 변경은 없어 신규 PNG 목업은 작성하지 않았다.


## 원문 115.md

# M115 — 업데이트 권한 오류 상태 분리

상태: 구현/연결 완료, 사용자 동적 검증 PENDING. 운영 서버·실계좌 확인은 완료로 간주하지 않는다.

- 변경 전후/대상: `wealth-system-update.js → wealth-update-feedback-state.js`
- 작업 이유와 계약: 권한 조회 성공 시 permission 오류만 제거한다. session/operation 오류와 정리 실패는 유지한다. 재연결 중 설치 버튼을 차단하고 새 권한/토큰 조회 후 진행한다.
- 검증: 변경 Python AST·JS 구문·diff 점검. pytest/Node 동적 회귀는 사용자 최종 실행 대기다.
- 디자인 기록: [복구 후](../visual-evidence/m115-update-feedback/recovered.png), [재연결 중](../visual-evidence/m115-update-feedback/reconnecting.png). 실제 DOM/CSS 기반 합성 예시다.
- 전체 변경 및 최종 명령: [M115~M129 통합 기록](../implementation-history/MODULARIZATION_115_129_IMPLEMENTATION.md).


## 원문 116.md

# M116 — 업데이트 재연결 회귀 준비

상태: 구현/연결 완료, 사용자 동적 검증 PENDING. 운영 서버·실계좌 확인은 완료로 간주하지 않는다.

- 변경 전후/대상: `tests/test_update_permission_recovery_chrome.py`
- 작업 이유와 계약: 503·네트워크 실패 후 복구, 정리 실패 유지, 설치 오류 유지, 401 재로그인 검사를 추가했다. 운영 서버 요청 실패의 실제 HTTP 원인은 미확인이다.
- 검증: 변경 Python AST·JS 구문·diff 점검. pytest/Node 동적 회귀는 사용자 최종 실행 대기다.
- 디자인 기록: [복구 후](../visual-evidence/m115-update-feedback/recovered.png), [재연결 중](../visual-evidence/m115-update-feedback/reconnecting.png). 실제 DOM/CSS 기반 합성 예시다.
- 전체 변경 및 최종 명령: [M115~M129 통합 기록](../implementation-history/MODULARIZATION_115_129_IMPLEMENTATION.md).


## 원문 117.md

# M117 — 리밸런싱 화면 공통 부품 적용

상태: 구현/연결 완료, 사용자 동적 검증 PENDING. 운영 서버·실계좌 확인은 완료로 간주하지 않는다.

- 변경 전후/대상: `wealth-rebalancing-view.js / wealth-layout-shared-controls.css`
- 작업 이유와 계약: 숫자 입력에 기존 wealth-ui-input/data-ui 계약을 적용했다. 두 안내문과 확인 체크를 제거했다. 비용 설정을 작게 표시하고 요약 카드·목표 표·결과 목록과 비중 막대로 정리했다. 실제 계좌 인수 확인은 사용자 대기다.
- 검증: 변경 Python AST·JS 구문·diff 점검. pytest/Node 동적 회귀는 사용자 최종 실행 대기다.
- 디자인 기록: [PC](../visual-evidence/m117-rebalancing-polish/desktop.png), [412px](../visual-evidence/m117-rebalancing-polish/mobile-412.png), [750px](../visual-evidence/m117-rebalancing-polish/fold-750.png). 실제 view/CSS 기반 합성 예시다.
- 전체 변경 및 최종 명령: [M115~M129 통합 기록](../implementation-history/MODULARIZATION_115_129_IMPLEMENTATION.md).


## 원문 118.md

# M118 — 모의 계산과 제약 보존

상태: 구현/연결 완료, 사용자 동적 검증 PENDING. 운영 서버·실계좌 확인은 완료로 간주하지 않는다.

- 변경 전후/대상: `account_rebalancing.py / wealth-rebalancing-result-view.js`
- 작업 이유와 계약: 모의 계산에 불필요한 수동 확인 플래그를 제거했다. 인증·계좌 범위·스냅샷·목표 revision·예산·매도 가능 수량 검증은 유지한다. 원화 기존 보유종목/정수 수량 범위와 실제 주문 없음도 유지한다. 결과 표현을 별도 부품으로 분리했다.
- 검증: 변경 Python AST·JS 구문·diff 점검. pytest/Node 동적 회귀는 사용자 최종 실행 대기다.
- 디자인 기록: [PC](../visual-evidence/m117-rebalancing-polish/desktop.png), [412px](../visual-evidence/m117-rebalancing-polish/mobile-412.png), [750px](../visual-evidence/m117-rebalancing-polish/fold-750.png). 실제 view/CSS 기반 합성 예시다.
- 전체 변경 및 최종 명령: [M115~M129 통합 기록](../implementation-history/MODULARIZATION_115_129_IMPLEMENTATION.md).


## 원문 119.md

# M119 — 매매일지 읽기 요청 분리

상태: 구현/연결 완료, 사용자 동적 검증 PENDING. 운영 서버·실계좌 확인은 완료로 간주하지 않는다.

- 변경 전후/대상: `wealth-trade-journal.js → wealth-trade-journal-read-transport.js`
- 작업 이유와 계약: AbortSignal·요청 세대·가족/세션 확인은 호출자가 소유하고 응답 해석·429·권한 오류 처리는 transport가 담당한다. 늦은 응답은 원래처럼 상태를 변경하지 않는다.
- 검증: 변경 Python AST·JS 구문·diff 점검. pytest/Node 동적 회귀는 사용자 최종 실행 대기다.
- 디자인: 내부 책임 분리이며 기존 화면의 의도된 디자인 변경은 없다.
- 전체 변경 및 최종 명령: [M115~M129 통합 기록](../implementation-history/MODULARIZATION_115_129_IMPLEMENTATION.md).


## 원문 12.md

# 12 체결 정밀도 경계 검토

## 검토 결과

- 자동 수락은 주문 식별·상태 등 비교 필드가 일치하고 양쪽 단가와 금액이 유효한 경우에 적용한다. 수량과 계좌는 허용오차 대상이 아니다.
- USD는 0.005 미만, KRW는 0.5 미만의 추가 허용 범위를 사용한다. 같은 최소 통화 단위로 반올림되거나 표시 자릿수의 반올림·절삭이 일치하는 경우에는 기존 정밀도 규칙이 먼저 적용된다.
- 수수료와 세금은 일치 판단에서 제외한다. 기존 기록은 목록·상세·저장값의 비교를 통과하면 저장 표현을 유지한다.
- [경계 테스트](../../../tests/test_trade_journal_precision_boundaries.py)를 추가했다. 계산·저장 정책은 변경하지 않았다.

## 확인

Python AST와 diff 검사를 수행한다. 금융 동적 테스트와 실제 계좌 확인은 PENDING이다.

## 다음

증권사 재조회·귀속 계좌 변경 시 이전 선택과 미리보기 폐기를 검토한다.


## 원문 120.md

# M120 — 매매일지 동기화와 보류 검토 분리

상태: 구현/연결 완료, 사용자 동적 검증 PENDING. 운영 서버·실계좌 확인은 완료로 간주하지 않는다.

- 변경 전후/대상: `wealth-trade-journal-sync-controller.js / wealth-trade-journal-review-controller.js`
- 작업 이유와 계약: 예약 상태·동기화·계좌 동기화 후 처리와 검토/확인 저장을 별도 controller로 이동했다. 상태는 getter/setter로 실행 시점에 읽어 이전 revision/가족 범위를 캡처하지 않는다. 수수료/세금 차이 정책과 서버 API는 변경하지 않았다.
- 검증: 변경 Python AST·JS 구문·diff 점검. pytest/Node 동적 회귀는 사용자 최종 실행 대기다.
- 디자인: 내부 책임 분리이며 기존 화면의 의도된 디자인 변경은 없다.
- 전체 변경 및 최종 명령: [M115~M129 통합 기록](../implementation-history/MODULARIZATION_115_129_IMPLEMENTATION.md).


## 원문 121.md

# M121 — 매매일지 편집·계획·삭제 분리

상태: 구현/연결 완료, 사용자 동적 검증 PENDING. 운영 서버·실계좌 확인은 완료로 간주하지 않는다.

- 변경 전후/대상: `wealth-trade-journal-edit-controller.js / record-mutations.js / plan-model.js`
- 작업 이유와 계약: 편집/연결/삭제 Dialog 흐름, 저장 후 재조회 검증, 보유종목 계획 후보 계산의 책임을 나눴다. persisted/ids/revision/저장 값 재검증과 중복 작성 방지를 유지했다.
- 검증: 변경 Python AST·JS 구문·diff 점검. pytest/Node 동적 회귀는 사용자 최종 실행 대기다.
- 디자인: 내부 책임 분리이며 기존 화면의 의도된 디자인 변경은 없다.
- 전체 변경 및 최종 명령: [M115~M129 통합 기록](../implementation-history/MODULARIZATION_115_129_IMPLEMENTATION.md).


## 원문 122.md

# M122 — 실현손익 자산별 폼 분리

상태: 구현/연결 완료, 사용자 동적 검증 PENDING. 운영 서버·실계좌 확인은 완료로 간주하지 않는다.

- 변경 전후/대상: `wealth-realized-pnl-feature-controller.js → wealth-pnl-asset-form.js`
- 작업 이유와 계약: 부동산 손익 입력·종목 선택·공모주 필드 전환을 전용 폼 부품으로 이동했다. 금융 계산식과 기존 공개 핸들러 계약을 유지한다.
- 검증: 변경 Python AST·JS 구문·diff 점검. pytest/Node 동적 회귀는 사용자 최종 실행 대기다.
- 디자인: 내부 책임 분리이며 기존 화면의 의도된 디자인 변경은 없다.
- 전체 변경 및 최종 명령: [M115~M129 통합 기록](../implementation-history/MODULARIZATION_115_129_IMPLEMENTATION.md).


## 원문 123.md

# M123 — 배당 폼과 세금 미리보기 분리

상태: 구현/연결 완료, 사용자 동적 검증 PENDING. 운영 서버·실계좌 확인은 완료로 간주하지 않는다.

- 변경 전후/대상: `wealth-dividend-feature-controller.js → wealth-dividend-record-form.js`
- 작업 이유와 계약: 폼 환산·세금 미리보기 timer/revision을 폼 부품이 소유한다. Dialog 재개 시 invalidate로 이전 예약을 무효화한다. 기존 실제 입금 원화 금액 보존 조건을 유지했다.
- 검증: 변경 Python AST·JS 구문·diff 점검. pytest/Node 동적 회귀는 사용자 최종 실행 대기다.
- 디자인: 내부 책임 분리이며 기존 화면의 의도된 디자인 변경은 없다.
- 전체 변경 및 최종 명령: [M115~M129 통합 기록](../implementation-history/MODULARIZATION_115_129_IMPLEMENTATION.md).


## 원문 124.md

# M124 — 배당·실현손익 입력 환산 공통화

상태: 구현/연결 완료, 사용자 동적 검증 PENDING. 운영 서버·실계좌 확인은 완료로 간주하지 않는다.

- 변경 전후/대상: `wealth-income-record-currency.js`
- 작업 이유와 계약: 두 폼의 기존 환율 선택·원화 반올림·외화 필드 표시를 같은 모듈로 연결했다. 공급자 원화 금액 보존/거래일 환율 경로는 변경하지 않았다. 기존 폼의 1385 대체값은 호환성으로 유지하며 실제 환율이라고 새로 주장하지 않는다. 이 대체값 정책 개선은 별도 검증 과제다.
- 검증: 변경 Python AST·JS 구문·diff 점검. pytest/Node 동적 회귀는 사용자 최종 실행 대기다.
- 디자인: 내부 책임 분리이며 기존 화면의 의도된 디자인 변경은 없다.
- 전체 변경 및 최종 명령: [M115~M129 통합 기록](../implementation-history/MODULARIZATION_115_129_IMPLEMENTATION.md).


## 원문 125.md

# M125 — 대시보드 계좌 범위 모델 분리

상태: 구현/연결 완료, 사용자 동적 검증 PENDING. 운영 서버·실계좌 확인은 완료로 간주하지 않는다.

- 변경 전후/대상: `wealth-dashboard-owner-model.js → wealth-dashboard-account-scope.js`
- 작업 이유와 계약: 소유자별 계좌/보유내역 선택·예수금 결측과 0원·환율 및 부동산 지분 계산을 순수 모델로 이동했다. 기존 외부 owner model API와 집계 공식은 유지한다.
- 검증: 변경 Python AST·JS 구문·diff 점검. pytest/Node 동적 회귀는 사용자 최종 실행 대기다.
- 디자인: 내부 책임 분리이며 기존 화면의 의도된 디자인 변경은 없다.
- 전체 변경 및 최종 명령: [M115~M129 통합 기록](../implementation-history/MODULARIZATION_115_129_IMPLEMENTATION.md).


## 원문 126.md

# M126 — 보유종목 계좌 선택 부품 분리

상태: 구현/연결 완료, 사용자 동적 검증 PENDING. 운영 서버·실계좌 확인은 완료로 간주하지 않는다.

- 변경 전후/대상: `wealth-investment-feature-controller.js → wealth-holding-account-model.js`
- 작업 이유와 계약: 등록 가능 계좌·계좌 옵션 조합·기존 연결 계좌 해석을 분리했다. 기존 HoldingAccountOptionsView를 그대로 사용하고 가족/계좌 귀속 조건을 보존했다.
- 검증: 변경 Python AST·JS 구문·diff 점검. pytest/Node 동적 회귀는 사용자 최종 실행 대기다.
- 디자인: 내부 책임 분리이며 기존 화면의 의도된 디자인 변경은 없다.
- 전체 변경 및 최종 명령: [M115~M129 통합 기록](../implementation-history/MODULARIZATION_115_129_IMPLEMENTATION.md).


## 원문 127.md

# M127 — 시계열 원본 읽기·시뮬레이션 입력 분리

상태: 구현/연결 완료, 사용자 동적 검증 PENDING. 운영 서버·실계좌 확인은 완료로 간주하지 않는다.

- 변경 전후/대상: `wealth-timeseries-legacy-reader.js / wealth-form-values.js`
- 작업 이유와 계약: 기존 순자산 DOM 읽기를 차트 기간/렌더링과 분리했다. 시나리오 숫자/체크 읽기와 리밸런싱 원문 값 읽기는 공통 FormValues를 사용한다. 입력 원문을 보존해 Decimal 서버 검증을 우회하지 않는다.
- 검증: 변경 Python AST·JS 구문·diff 점검. pytest/Node 동적 회귀는 사용자 최종 실행 대기다.
- 디자인: 내부 책임 분리이며 기존 화면의 의도된 디자인 변경은 없다.
- 전체 변경 및 최종 명령: [M115~M129 통합 기록](../implementation-history/MODULARIZATION_115_129_IMPLEMENTATION.md).


## 원문 128.md

# M128 — 공급자 중복 호환 파서 공통화

상태: 구현/연결 완료, 사용자 동적 검증 PENDING. 운영 서버·실계좌 확인은 완료로 간주하지 않는다.

- 변경 전후/대상: `broker_holdings_sync.py / toss_openapi.py / kb_openapi.py / kis_openapi.py / nhplug_openapi.py`
- 작업 이유와 계약: 완전히 동일한 as_float 구현을 기존 공통 소유자로 이동하고 네 공급자의 실제 호출을 alias로 연결했다. required_finite_number의 엄격한 결측/비정상 값 검증은 그대로다. 페이지 처리·인증·API 한도는 변경하지 않았다. Kiwoom의 별도 strip 구현은 이번 범위에서 유지했다.
- 검증: 변경 Python AST·JS 구문·diff 점검. pytest/Node 동적 회귀는 사용자 최종 실행 대기다.
- 디자인: 내부 책임 분리이며 기존 화면의 의도된 디자인 변경은 없다.
- 전체 변경 및 최종 명령: [M115~M129 통합 기록](../implementation-history/MODULARIZATION_115_129_IMPLEMENTATION.md).


## 원문 129.md

# M129 — 최종 연결·문서·사용자 검증 준비

상태: 구현/연결 완료, 사용자 동적 검증 PENDING. 운영 서버·실계좌 확인은 완료로 간주하지 않는다.

- 변경 전후/대상: `index.html / sw.js / tests/static_asset_source.py / tests/static-asset-source.cjs`
- 작업 이유와 계약: 새 부품을 소비자보다 먼저 로드하고 lazy 시계열 URL·CSS import·정적 리비전을 2.2.2-modules11로 갱신했다. 단일 파일만 읽던 기존 테스트는 실제 의존 파일을 함께 읽도록 조정했다. assertion 삭제/skip/xfail 추가 없이 유지한다. 동적 테스트와 통합·배포는 아직 대기다.
- 검증: 변경 Python AST·JS 구문·diff 점검. pytest/Node 동적 회귀는 사용자 최종 실행 대기다.
- 디자인: 내부 책임 분리이며 기존 화면의 의도된 디자인 변경은 없다.
- 전체 변경 및 최종 명령: [M115~M129 통합 기록](../implementation-history/MODULARIZATION_115_129_IMPLEMENTATION.md).


## 원문 13.md

# 13 증권사 재조회와 계좌 변경 상태 보호

## 변경과 이유

- NH·키움·KB OpenAPI 공통 조회에서 새 조회를 시작하면 이전 행·선택 토큰·선택·가져오기 미리보기를 초기화한다.
- 원본 계좌 변경과 상태 확인 중 자동 계좌 변경에도 같은 초기화를 적용한다. 이전 조회 시장과 건수 표시도 비운다.
- 조회마다 변경 번호를 부여해 늦게 도착한 응답을 무시한다. 미리보기는 원본 계좌·귀속 계좌·시장·선택 항목이 요청 시점과 같은지 확인한다.
- 기존 서버의 미리보기 티켓 검증과 금융 저장 계약은 유지한다.

## 화면

기존 버튼·표·모달의 모양은 유지한다. 계좌 변경 후 표와 선택 건수가 초기화되고 새 조회를 기다리는 동작이다. 시각 변경이 없어 별도 목업은 만들지 않았다.

## 확인

정적 회귀 검사 항목을 추가했다. JavaScript 구문과 diff 검사를 수행한다. 실제 계좌 변경·동시 요청·금융 저장 검증은 PENDING이다. KIS·토스의 별도 조회 경로는 이번 변경 대상에서 제외했다.

## 다음

KIS·토스 실현손익과 토스 배당·이자에서 재조회 및 귀속 계좌 변경 시 미리보기 무효화 경로를 검토한다.


## 원문 14.md

# 14 KIS·토스 가져오기 상태 보호

## 변경과 이유

- KIS 실현손익, 토스 WTS 실현손익·배당·이자의 재조회 시작 시 이전 행·선택 토큰·미리보기 티켓을 초기화한다. 조회 실패 후에도 이전 자료를 실수로 가져오지 않도록 한다.
- 공통 피드 초기화와 미리보기 요청 보호를 NH·키움·KB 및 KIS·토스에 연결한다.
- 귀속 계좌가 바뀌면 미리보기를 닫고 티켓을 폐기한다. 요청 중 선택이나 계좌가 바뀌면 이전 응답을 무시한다.
- 조회와 미리보기의 변경 번호를 비교해 늦은 응답이 새 상태를 덮어쓰지 않도록 한다. 기존 금융 계산·서버 티켓 검증은 유지한다.

## 화면과 검증

버튼·표·모달 디자인은 유지한다. 재조회 중 기존 선택이 사라지고 새 조회 결과를 선택할 수 있다. 시각 변경이 없어 별도 목업은 만들지 않았다.

JS 구문·Python AST·diff 검사를 수행한다. 실제 계좌, 동시 응답 및 금융 저장 검증은 PENDING이다.

## 다음

가져오기 중 선택 변경과 저장 완료 후 표시 상태를 검토한다.


## 원문 15.md

# 15 증권사 저장 완료 상태

## 변경과 이유

- 저장 시작 시 조회와 선택의 변경 번호 및 선택 인덱스를 기록한다. 저장 응답은 제출 당시 행에 연결한다.
- 서버가 모든 선택 행을 신규 또는 이미 가져옴으로 확인한 경우에만 일괄 완료 표시한다. 일부 제외 응답에서는 행별 결과를 추측하지 않고 다시 선택 가능하게 둔다.
- 토스 실현손익·배당의 저장 중 중복 요청을 막고, KIS·OpenAPI도 재조회와 저장 상태를 연계한다.

## 검증

정적 구문·diff 검사 및 호출 경로 검토 대상이다. 실제 금융·브라우저 동적 검증과 Git 통합은 PENDING이다. 화면 디자인 변경이 없어 기존 화면을 사용한다.


## 원문 16.md

# 16 미리보기 취소와 재계산 상태

## 변경과 이유

- 미리보기 닫기 시 요청의 선택 변경 번호를 갱신한다. 대기 중 재계산은 모달이 열려 있고 동일한 선택 상태인 경우에만 실행한다.
- 토스 화면에서 다른 모듈의 지역 변수에 접근하던 참조를 제거했다. 공통 티켓 무효화와 각 화면의 상태 소유자를 사용한다.
- KIS 상태 확인 결과 원본계좌가 변경되면 이전 조회를 초기화한다.

## 검증

정적 구문·diff 검사 및 호출 경로 검토 대상이다. 실제 금융·브라우저 동적 검증과 Git 통합은 PENDING이다. 화면 디자인 변경이 없어 기존 화면을 사용한다.


## 원문 17.md

# 17 과거 환율 캐시 저장

## 변경과 이유

- 공통 원자적 JSON 쓰기를 연결해 쓰기 도중 기존 환율 파일이 손상되는 위험을 줄인다.
- 쓰기 성공 후 메모리 캐시를 갱신한다. 읽기에는 별도 복사본을 반환하고 같은 프로세스의 저장을 잠금으로 보호한다.
- 새로 받은 날짜만 기존 값과 병합한다. 저장 실패 시 기존 캐시를 유지한다. 날짜 선택과 환율 대체값 정책은 별도 검토 대상으로 유지한다.
- 여러 프로세스가 동시에 같은 환율 파일을 쓰는 운영 환경은 별도 검증이 필요하다.

## 검증

정적 구문·diff 검사 및 호출 경로 검토 대상이다. 실제 금융·브라우저 동적 검증과 Git 통합은 PENDING이다. 화면 디자인 변경이 없어 기존 화면을 사용한다.


## 원문 18.md

# 18 가계부 OCR 검토 상태

## 변경과 이유

- 서버의 가계부 문서 저장은 기존 revision, review_token, 사용자별 저장 잠금 및 재검토 계약을 사용한다.
- OCR 분석 중 중복 검토와 저장 버튼을 잠그고 실행 진입점에서도 확인한다. 분석 응답이 저장 중 초안을 변경할 수 있는 경로를 줄인다.
- 200행 처리 및 전체 OCR 운영 검증은 사용자 요청에 따라 보류한다. 기존 동시 저장·재검토 테스트의 실행도 남아 있다.

## 검증

정적 구문·diff 검사 및 호출 경로 검토 대상이다. 실제 금융·브라우저 동적 검증과 Git 통합은 PENDING이다. 화면 디자인 변경이 없어 기존 화면을 사용한다.


## 원문 19.md

# 19 매매일지 티켓 책임 분리

## 변경과 이유

- 서명, 사용자·세션 결합, 만료 및 검증을 trade_journal_tickets.py로 이동했다.
- trade_journal_import.py에서 동일 이름과 요청 크기 상수를 가져와 기존 라우터와 호출 계약을 유지한다. 티켓 salt, 만료 시간 및 오류 코드를 그대로 적용한다.

## 검증

정적 구문·diff 검사 및 호출 경로 검토 대상이다. 실제 금융·브라우저 동적 검증과 Git 통합은 PENDING이다. 화면 디자인 변경이 없어 기존 화면을 사용한다.


## 원문 20.md

# 20 포트폴리오 계좌 집계 분리

## 변경과 이유

- 계좌별 현금 원화 환산, 계좌 유형 및 기존 납입 자료의 기본값, 집계 초기화를 portfolio_account_dashboard.py로 이동했다.
- 기존 현금 귀속·환율·금액 계산 순서와 기존 납입 연도 호환 동작을 보존했다. 다른 자산 집계 분리는 회귀 사례와 함께 계속 검토한다.

## 검증

정적 구문·diff 검사 및 호출 경로 검토 대상이다. 실제 금융·브라우저 동적 검증과 Git 통합은 PENDING이다. 화면 디자인 변경이 없어 기존 화면을 사용한다.


## 원문 21.md

# 21 종목 검색 공통 파싱

동기·비동기 네이버 주식 검색에서 중복 응답 파싱과 기존 통화 구분을 stock_search_parser.py로 분리했다. 별칭·검색 순서·최대 표시 결과는 기존과 같다. 종목 캐시 파일 저장은 공통 원자적 JSON 쓰기를 사용한다. 공급자가 사용하는 통화·시장 식별의 정확성 검증과 검색 저장소 전체 분리는 후속 항목이다.

## 확인

정적 검증 대상이다. 동적 검증·Git 통합은 PENDING이다.


## 원문 22.md

# 22 포트폴리오 보유종목 평가 분리

portfolio_holding_dashboard.py가 보유종목 환율·평가·손익·기간별 시세를 계산하고 계좌별 합계에 반영한다. get_dashboard의 이후 집계 순서와 반환 구조를 유지한다. 다른 자산 합계와 전체 실제 금융 회귀는 후속 항목이다.

## 확인

정적 검증 대상이다. 동적 검증·Git 통합은 PENDING이다.


## 원문 23.md

# 23 증권사 동기화 응답 처리 분리

broker_sync_results.py가 다섯 증권사의 오류 분류·마스킹·보유종목 범위 확인·정상/빈 결과 상태를 담당한다. 런타임 바인딩과 기존 반환 계약을 보존한다. 공급자별 자료 변환과 저장 경로의 추가 분리는 후속 항목이다.

## 확인

정적 검증 대상이다. 동적 검증·Git 통합은 PENDING이다.


## 원문 24.md

# 24 투자 탭 선택 공통화

주식기록과 히트맵 보기 모드 탭을 기존 WealthIncomeTabsController의 선택 표현에 연결한다. 기존 이벤트, 로컬 설정 저장, 레이아웃을 유지한다. 더 큰 투자 화면 제어기 및 CSS 분리는 후속 항목으로 남긴다. 별도 디자인 변경이 없어 기존 목업을 참고한다.

## 확인

정적 검증 대상이다. 동적 검증·Git 통합은 PENDING이다.


## 원문 25.md

# 25 누적 변경 검증 및 다음 계획

13~24단계의 변경을 한 후보로 검토했다. JavaScript 구문, Python AST, Git 변경 검사와 이동 함수의 AST 비교를 수행한다. 테스트 코드의 실제 실행과 PC·모바일 화면 및 실제 계좌는 PENDING이다. 기존 01~12단계는 이미 main에 반영되어 있다. 현재 13~25단계는 로컬 후보이며 다음 Git 통합 시 함께 반영할 수 있다.

### 운영 확인 대상

- 증권사별 조회/재조회, 귀속 변경, 미리보기 취소, 중복 제외 및 저장 완료 확인
- 일별 환율 캐시 쓰기 실패·동시 갱신 및 기존 저장 금액 확인
- 가계부 중복 검토, 동시 저장 및 재조회. OCR 200행 전체 검증은 보류
- 주식 자산·계좌 합계, 기간별 등락 및 탭 전환 확인

### 추가 모듈화 후보

| 단계 | 범위 |
|---|---|
| 26 | 종목 마스터 검색 저장소와 시장/통화 식별 추가 분리 |
| 27 | 포트폴리오의 기타 자산·섹터·수익 집계 분리 |
| 28 | 증권사별 보유종목 변환 및 동기화 저장 경계 정리 |
| 29 | 투자 화면 이벤트와 공통 CSS의 책임 정리 |
| 30 | 실제 운영 검증과 릴리스 후보 문서 정리 |

26~30은 검토 후보이며 기존 금융 계약을 기준으로 필요한 변경을 선정한다.

## 확인

JS 구문·Python AST 12개 파일·git diff --check PASS. 티켓 함수 4개, 동기화 응답 함수 4개, 보유종목 평가 반복문의 이동 전후 AST 비교 PASS. 동적 검증·Git 통합은 PENDING이다.


## 원문 26.md

# 26 종목 마스터 사전과 저장소 분리

- `stock_master.py`에 포함된 국내·해외 종목 별칭 사전을 `stock_master_catalog.py`로 분리했다.
- 캐시 읽기·쓰기 및 기존 포트폴리오·배당·실현손익 자료 색인은 `stock_master_storage.py`로 이동했다. 기존 파일 경로, 색인 순서, 이름 정규화 및 공개 사전 이름을 유지한다.
- 기존 `stock_search_parser.py`와 조합하여 사전, 저장소, 검색 응답 파싱, 검색 진입점의 책임을 구분했다. 현재 시장/통화 판정과 검색 결과 계약은 유지하며 판정 정확성 개선은 별도 검토 대상이다.
- 통합 전 main 기준 원본 파일은 1,072줄에서 783줄로 줄었다. 사전 3종 AST 동일성 PASS.

## 화면 및 확인

내부 코드 분리 단계이며 디자인 변경은 없다. JS 구문·Python AST·diff 검사 PASS. 동적 금융 및 실제 화면 검증은 PENDING이다.


## 원문 27.md

# 27 포트폴리오 일별 손익과 자산 구성 집계 분리

- `portfolio.py`의 구성원별 일별 평가 비교와 시세 근거는 `portfolio_daily_metrics.py`로 이동했다.
- 통화·주식/ETF 분류와 섹터별 집계는 `portfolio_allocations.py`로 분리했다. 기존 섹터 공통 모듈을 계속 사용한다.
- 계좌와 보유종목 데이터는 기존 20·22단계 모듈과 연결한다. get_dashboard는 조립·기록 조회·반환을 담당한다.
- 누적 main 기준 원본 파일 877줄에서 518줄. 일별 손익, 통화/분류, 섹터 3개 집계 구문의 이동 전후 AST 비교 PASS.

## 화면 및 확인

내부 코드 분리 단계이며 디자인 변경은 없다. JS 구문·Python AST·diff 검사 PASS. 동적 금융 및 실제 화면 검증은 PENDING이다.


## 원문 28.md

# 28 증권사별 동기화 기능 분리

- `broker_portfolio_sync.py`의 다섯 증권사 기능을 `broker_sync_kb.py`, `broker_sync_toss.py`, `broker_sync_namoo.py`, `broker_sync_kis.py`, `broker_sync_kiwoom.py`로 분리했다.
- 통합 제어기는 공통 저장 및 계좌 확인, 증권사 실행 순서, 실행 잠금, 결과 집계를 담당한다. 각 공급자 모듈은 기존 조회·응답 처리·금융 저장 범위를 담당한다. 기존 런타임 바인딩을 그대로 연결한다.
- 누적 main 기준 원본 파일 692줄에서 158줄. 다섯 공급자 함수의 이동 전후 AST 비교 PASS.

## 화면 및 확인

내부 코드 분리 단계이며 디자인 변경은 없다. JS 구문·Python AST·diff 검사 PASS. 동적 금융 및 실제 화면 검증은 PENDING이다.


## 원문 29.md

# 29 절세계좌 보유종목 화면 분리

- 주식 투자 제어기 `wealth-investment-feature-controller.js`에서 절세계좌 보유종목 집계·필터·정렬·화면 구성 책임을 `wealth-tax-account-holdings-controller.js`로 이동했다.
- 기존 `wealth-tax-accounts-view.js`의 화면 부품과 `wealth-asset-records-screen-controller.js`를 재사용한다. 현재 선택과 정렬 상태는 기존 제어기에서 전달한다.
- 누적 main 기준 1,030줄에서 781줄. 기존 절세계좌 회귀 테스트가 신규 모듈을 직접 호출하도록 연결했다. 실화면 확인과 회귀 테스트 실행은 PENDING이다.
- 화면 텍스트·색상·아이콘·배치는 유지하는 내부 분리이므로 새 PNG 목업 작성 대상에 해당하지 않는다.

## 화면 및 확인

내부 코드 분리 단계이며 디자인 변경은 없다. JS 구문·Python AST·diff 검사 PASS. 동적 금융 및 실제 화면 검증은 PENDING이다.


## 원문 30.md

# 30 누적 모듈화 검증과 대형 파일 후속 계획

26~29단계의 개발 변경과 문서 정리를 완료했다. JS 구문, Python AST 24개 파일, Git 변경 검사와 이전 코드의 AST 비교를 수행했다. 실제 운영·금융·브라우저 동적 검증 및 Git 통합은 PENDING이다.

## 대형 파일 점검 및 다음 분리 순서

현재 로컬 후보의 소스 행 수를 확인했다. 다음은 행 수와 책임 혼재도를 함께 검토할 대상이다.

| 후속 단계 | 현재 주요 파일 | 행 수 | 기능별 작업 방향 |
|---|---|---:|---|
| 31 | wealth-overrides.css | 5,532 | 화면 및 공통 컴포넌트별 규칙 분리, 선택자·우선순위·캐스케이드 검토 |
| 32 | wealth-layout.css | 2,401 | 앱 구조, 반응형, 페이지 배치 규칙과 공통 부품 분리 |
| 33 | ipo/source_discovery.py | 1,817 | 공급자 탐색, 후보 평가, 검증·결과 조립 분리 |
| 34 | ledger.py | 1,402 | 원장 조회·입출금 처리·문서 가져오기와 저장 검증 책임 분리 |
| 35 | web_finance.py, dividend_official_sources.py | 1,028 / 977 | 시세·공식 배당 공급자 및 응답 변환 분리 |
| 36 | toss_wts_login.py, wealth-toss-wts-import-controller.js | 1,018 / 966 | 로그인·런타임 상태와 실현손익·배당 화면의 기능별 분리 |
| 37 | wealth-trade-journal.js, automation/dispatcher.py | 944 / 937 | 매매일지 이벤트·조회·검토 상태와 자동화 작업 실행·상태 보고 분리 |
| 38 | ipo/historical_backfill.py, wealth-financial-income-what-if.js | 930 / 907 | 과거 후보 수집·검증과 금융소득 시뮬레이션 입력·표시 모듈 검토 |
| 39 | 누적 화면 검증 및 릴리스 정리 | - | 변경 사항의 검증 결과·버전·운영 확인 정리 |

파일 행 수는 비교 목적으로 기록한 값이며 고정 분할 기준이 아니다. 화면 구성 변경이 있으면 PNG 목업을 단계별 폴더에 저장한다. CSS는 로딩 순서와 선택자 우선순위 및 화면 회귀를 특히 확인한다.

## 운영 검증

- 공급자별 조회·범위 확인·저장·재시도
- 포트폴리오 계좌와 종목 평가, 일별 손익, 섹터 구성의 일치
- 절세계좌 필터·정렬과 PC·모바일 화면
- 이전 13~25단계의 실제 운영 검증 항목


## 화면 및 확인

내부 코드 분리 단계이며 디자인 변경은 없다. JS 구문·Python AST·diff 검사 PASS. 동적 금융 및 실제 화면 검증은 PENDING이다.


## 원문 31.md

# 31 대형 화면 보정 CSS 분리

- `wealth-overrides.css` (5,532 → 9줄)를 홈·시장, 투자·계좌·소득, 다이얼로그·테마, 은행·부동산, 가계부, 절세계좌·주식·부동산, 설정·다이얼로그, 입력 부품의 여덟 모듈로 분리했다.
- 기존 entry에서 각 파일을 원래 순서로 import한다. 캐스케이드와 기존 규칙을 보존하고 화면별 책임을 쉽게 찾을 수 있게 했다.
- 줄바꿈 정규화 기준 기존 CSS와 모듈 연결 텍스트가 동일함을 확인했다. 정적 계약 테스트와 미리보기 허용 목록을 신규 구조에 연결했다.

## 디자인 및 검증

기존 화면 디자인을 유지하는 내부 분리다. 새 PNG 목업은 작성하지 않았다. 이동 범위 정적 검증을 수행했으며 동적 검증은 PENDING이다.


## 원문 32.md

# 32 공통 레이아웃 CSS 분리

- `wealth-layout.css` (2,401 → 9줄)를 앱 셸, 공통 컨트롤, 실현손익, 통합 캘린더, IPO, 토스 소득, 자산·설정, 포트폴리오·다이얼로그 단위로 분리했다.
- 기존 선택자·우선순위·반응형 조건·로드 순서를 유지한다. 기존 파일은 ordered import의 진입점이다.
- 기존 CSS와 연결 결과의 텍스트 동일성 PASS. 실제 412/750/1280px 화면과 로딩 지연 확인은 PENDING이다.

## 디자인 및 검증

기존 화면 디자인을 유지하는 내부 분리다. 새 PNG 목업은 작성하지 않았다. 이동 범위 정적 검증을 수행했으며 동적 검증은 PENDING이다.


## 원문 33.md

# 33 IPO 원본 자료 병합 책임 분리

- `source_discovery.py` (1,817 → 1,211줄)에서 증거 자료의 종목 식별, 일정 일치/변경 검토, 시장 검증·병합 규칙을 `source_observation.py`로 이동했다.
- 공급자 연결 및 발견 흐름은 기존 제어기에서 실행한다. 기존 호출 이름과 병합 규칙을 보존한다.
- 이동 함수 AST 동일성 확인. 공급자별 조회 어댑터 및 발견 orchestration의 추가 분리 후보는 남아 있다.

## 디자인 및 검증

기존 화면 디자인을 유지하는 내부 분리다. 새 PNG 목업은 작성하지 않았다. 이동 범위 정적 검증을 수행했으며 동적 검증은 PENDING이다.


## 원문 34.md

# 34 가계부 잔액 계산 및 복원 분리

- `ledger.py` (1,402 → 1,175줄)에서 계좌·마이너스통장 잔액 처리, 저장 메타데이터, 복구 가능 잔액 계산을 `ledger_balance.py`로 이동했다.
- 저장 잠금 데코레이터는 원래 함수와 함께 이동했다. 기존 원장과 포트폴리오 저장 orchestration은 ledger.py에서 수행한다.
- AST 동일성 확인. 가계부 문서 저장·계좌별 실제 잔액·동시 수정 회귀 검증은 PENDING이다.

## 디자인 및 검증

기존 화면 디자인을 유지하는 내부 분리다. 새 PNG 목업은 작성하지 않았다. 이동 범위 정적 검증을 수행했으며 동적 검증은 PENDING이다.


## 원문 35.md

# 35 시세 및 공식 배당 공급자 분리

- `web_finance.py` (1,028 → 912줄)의 네이버/야후 배당 조회를 `web_finance_dividend.py`, 공통 HTTP 헤더·숫자 변환을 `web_finance_values.py`로 이동했다.
- `dividend_official_sources.py` (977 → 678줄)에서 공식 자료 파싱은 `dividend_official_parsing.py`, 배당 예측 및 확정값 반영은 `dividend_official_projection.py`로 분리했다.
- 기존 공개 함수와 조회/계산 정책을 보존한다. 실제 공급자 장애·시세/배당 응답 검증은 PENDING이다.

## 디자인 및 검증

기존 화면 디자인을 유지하는 내부 분리다. 새 PNG 목업은 작성하지 않았다. 이동 범위 정적 검증을 수행했으며 동적 검증은 PENDING이다.


## 원문 36.md

# 36 토스 로그인 상태 및 배당·이자 화면 분리

- `toss_wts_login.py` (1,018 → 952줄)에서 공개 상태 응답 및 종료 경계 확인을 `toss_wts_login_state.py`, 프로세스 감시 레지스트리와 reaping 확인을 `toss_wts_login_watcher.py`에 분리했다. 기존 레지스트리와 잠금 참조를 유지한다.
- `wealth-toss-wts-import-controller.js` (919 → 604줄)의 배당·이자 조회/선택/미리보기/저장은 `wealth-toss-wts-income-controller.js`로 이동했다.
- 상태 확인·귀속 계좌·공통 가져오기 모듈은 실현손익 화면과 공유한다. 외부 로그인/실제 가져오기 검증은 PENDING이다.

## 디자인 및 검증

기존 화면 디자인을 유지하는 내부 분리다. 새 PNG 목업은 작성하지 않았다. 이동 범위 정적 검증을 수행했으며 동적 검증은 PENDING이다.


## 원문 37.md

# 37 매매일지 요약 및 자동화 실행 분리

- `wealth-trade-journal.js` (944 → 804줄)에서 매매일지 원화 환산·도넛·금액 요약은 `wealth-trade-journal-summary.js`, 포트폴리오 당일 매수·매도 조회와 출력은 `wealth-trade-journal-portfolio-today.js`로 이동했다.
- `automation/dispatcher.py` (937 → 690줄)의 단일 작업 실행을 `automation/job_executor.py`로 분리했다. 기존 런타임 의존성과 실행 진입점을 보존하며 스케줄 판단과 실행을 분리한다.
- 기존 실행 본체 AST 동일성 PASS. 실제 일정 실행 및 저장 상태는 PENDING이다.

## 디자인 및 검증

기존 화면 디자인을 유지하는 내부 분리다. 새 PNG 목업은 작성하지 않았다. 이동 범위 정적 검증을 수행했으며 동적 검증은 PENDING이다.


## 원문 38.md

# 38 공모주 과거 일정 및 금융소득 입력 화면 분리

- `ipo/historical_backfill.py` (930 → 840줄)에서 청약 일정 날짜 파싱과 검증을 `ipo/historical_schedule.py`로 분리했다.
- `wealth-financial-income-what-if.js` (907 → 689줄)에서 입력 폼 마크업을 `wealth-financial-income-what-if-form-view.js`로 분리했다.
- 입력 폼 구조와 마크업 함수는 이동 전과 동일하다. 실제 브라우저 입력·시뮬레이션 회귀는 PENDING이다.

## 디자인 및 검증

기존 화면 디자인을 유지하는 내부 분리다. 새 PNG 목업은 작성하지 않았다. 이동 범위 정적 검증을 수행했으며 동적 검증은 PENDING이다.


## 원문 39.md

# 39 누적 검증과 릴리스 후보 정리

## 진행 상태

31~38단계를 연속 진행했다. 13~39단계는 로컬 누적 후보다. 앱 버전은 2.2.1, 정적 자산 리비전은 2.2.1-modules5이며 Git 통합·태그·운영 배포는 PENDING이다.

## 검증 결과

| 검증 | 결과 |
|---|---|
| JavaScript 구문 검사 | PASS |
| Python AST 검사 79개 파일 | PASS |
| git diff --check | PASS |
| 두 CSS의 규칙과 연결 순서 비교 | PASS. 16개 파일을 원래 순서로 연결하면 기존 CSS와 텍스트가 동일하다 |
| Python 분리 함수·클래스 AST 비교 및 참조 검토 | PASS. 49개 |
| 자동화 작업 실행 본체 AST 비교 | PASS |
| 금융소득 입력 폼 마크업 비교 | PASS |
| 신규 JS 모듈 및 호출자 로딩 순서 | PASS |
| PC·모바일 실제 브라우저 및 금융 동적 테스트 | PENDING |
| 실제 증권사, IPO 공급자, OCR 및 업데이트 운영 확인 | PENDING |

가계부 잔액 변경 함수의 잠금 데코레이터 이동 누락을 AST 비교 중 발견하여 수정했다. 원래 함수에 있던 잠금 계약을 이동 후에도 확인했다.

## PNG 목업

이번 단계는 디자인 규칙을 바꾸지 않는 CSS·JS·서비스 분리다. CSS 모듈을 연결한 원문과 금융소득 입력 폼의 동일성을 확인했으므로 신규 PNG는 작성하지 않았다. 향후 디자인 변경 시 [개발 지침](../../../AGENTS.md)에 따라 PNG 목업을 작성하고 연결한다. 실제 화면 비교는 PENDING이다.

## 운영 확인 순서

1. 412·750·1280px에서 홈·설정·주식·머니로그·실현손익·배당·공모주 화면의 테마, 탭, 표, 버튼 및 모달 확인.
2. 가계부 잔액 변경과 취소, 토스 로그인 및 배당·이자 선택 저장, 매매일지 원화 요약 및 포트폴리오 일치 확인.
3. IPO 자료 병합 및 현재/과거 일정, 배당 공식 데이터 및 금융소득 시나리오 확인.
4. 자동화 실행 결과, 실패 및 재시도, 로그에 민감 정보가 포함되는지 확인.
5. Git 통합 후 이미지 빌드, 태그 및 Oracle 실제 운영 확인.

## 남은 대형 파일 책임

- IPO 발견 공급자별 네트워크 조회 및 과거 backfill의 저장·검증 어댑터
- 가계부 문서 가져오기와 원장 변경의 저장 orchestration
- web_finance의 시세·시장·차트 서비스 분리
- 토스 로그인 시도 및 프로세스 종료 흐름
- 투자 및 매매일지의 잔여 이벤트·화면 제어기
- CSS 통합 후 중복 선택자와 반응형 화면별 세부 개선. 실제 디자인 변경이 생기는 작업은 PNG 목업과 함께 진행한다.

기능별 분리는 이번 단계에서 해당 책임의 주요 부분을 이동했다. 위 잔여 영역은 추가 후보로 유지한다. 가계부 OCR 200행 실운영 검증은 기존 요청대로 보류한다.


## 원문 40.md

# 40 누적 검증 기준

## 작업 내용과 이유

PR #478 main bbc94b1 기준, 금융 귀속·원장 저장·증권사 가져오기·화면 로딩 순서의 검증 우선순위를 정했다.

## 검증 및 남은 작업

관련 기본 정적 검증은 [54단계](../../MODULARIZATION.md)에 기록했다. 13~39 실제 금융·브라우저 검증 PENDING. Docker #544 결과는 사용자 확인. 동적 검증 PENDING.

## 화면 기록

디자인 규칙의 변경 없이 진행했으므로 신규 PNG 목업은 없다. 실제 화면 검증은 PENDING이다.


## 원문 41.md

# 41 환율 출처와 캐시 갱신

## 작업 내용과 이유

historical_fx_lookup.py에 legacy_fx_quote, historical_fx.py에 get_historical_fx_quote를 추가했다. 기준일·미래 대체·기본 대체를 구별하며 기존 숫자 API의 계산 결과를 유지한다. 금융 파일 잠금으로 디스크 재조회 후 원자적으로 저장해 다른 작업자의 환율 누락을 막는다.

## 검증 및 남은 작업

관련 기본 정적 검증은 [54단계](../../MODULARIZATION.md)에 기록했다. 배당·실현손익 API 출처 필드, 미래/기본 대체 허용 정책과 동적 회귀는 후속. 실패·동시 쓰기 및 출처 테스트 추가. 동적 검증 PENDING.

## 화면 기록

디자인 규칙의 변경 없이 진행했으므로 신규 PNG 목업은 없다. 실제 화면 검증은 PENDING이다.


## 원문 42.md

# 42 토스 예수금 귀속

## 작업 내용과 이유

portfolio_account_dashboard.py에서 직접 계좌 값(0 포함), 과거 계좌 ID, 유일한 공급자 계좌 키로 귀속한다. 다계좌 상태에서 임의의 첫 예수금 값을 반복 적용하지 않으며 cash_source로 근거를 제공한다.

## 검증 및 남은 작업

관련 기본 정적 검증은 [54단계](../../MODULARIZATION.md)에 기록했다. 매핑이 불명확하면 합계가 낮아질 수 있어 실제 계좌별 비교 필요. 화면 배지는 후속. 합성 다계좌 테스트 추가. 동적 검증 PENDING.

## 화면 기록

디자인 규칙의 변경 없이 진행했으므로 신규 PNG 목업은 없다. 실제 화면 검증은 PENDING이다.


## 원문 43.md

# 43 증권사 가져오기 행별 결과

## 작업 내용과 이유

broker_realized.py, toss_wts_feed.py의 KIS·NH·키움·KB·토스 실현손익과 토스 배당·이자 응답에 completed_indices를 추가했다. 저장 완료·이미 저장된 제출 위치를 반환하며 실현손익·토스 배당/이자 공통 컨트롤러가 원래 행과 연결한다. 포함 승인된 중복 후보 카운트도 정정했다.

## 검증 및 남은 작업

관련 기본 정적 검증은 [54단계](../../MODULARIZATION.md)에 기록했다. 기존 미리보기·확인·계좌 매핑 유지. 구버전 응답은 전체 완료 합계 사용. 일부 제외·계좌 전환·실패 재조회, 토스 배당 화면 회귀는 후속. 동적 검증 PENDING.

## 화면 기록

디자인 규칙의 변경 없이 진행했으므로 신규 PNG 목업은 없다. 실제 화면 검증은 PENDING이다.


## 원문 44.md

# 44 가계부 문서 저장 분리

## 작업 내용과 이유

ledger.py의 문서 경로·원장 리비전·중복 검토·확정 저장을 ledger_document_commit.py로 이동했다. OCR 읽기 전용 ledger_document_import.py와 기존 원장 기본값·저장 책임을 유지한다. review_token과 두 파일 잠금 및 단일 파일 교체를 보존했다.

## 검증 및 남은 작업

관련 기본 정적 검증은 [54단계](../../MODULARIZATION.md)에 기록했다. 카드·반복·CSV·화면 컨트롤러 분리와 두 탭 충돌 검증은 후속. 사용자가 보류한 OCR 200행 운영 검증 유지. 동적 검증 PENDING.

## 화면 기록

디자인 규칙의 변경 없이 진행했으므로 신규 PNG 목업은 없다. 실제 화면 검증은 PENDING이다.


## 원문 45.md

# 45 매매일지 후보 검증 분리

## 작업 내용과 이유

trade_journal_import.py의 종목 메타데이터·섹터·주문 식별·후보 분류·원본 확인을 trade_journal_candidates.py에 이동했다. 수집과 확정 저장은 기존 호출 경로를 사용하며 보류/제외 기준을 유지한다. daily_close.py의 순수 자산·거래 집계 및 알림 메시지 생성 5개 함수도 daily_close_summary.py로 이동해 자동 마감 실행과 계산 책임을 분리했다.

## 검증 및 남은 작업

관련 기본 정적 검증은 [54단계](../../MODULARIZATION.md)에 기록했다. 주식기록·자동 마감 실행의 추가 분리와 체크포인트 재시도 검증은 후속. 동적 검증 PENDING.

## 화면 기록

디자인 규칙의 변경 없이 진행했으므로 신규 PNG 목업은 없다. 실제 화면 검증은 PENDING이다.


## 원문 46.md

# 46 IPO 공급자 조회 분리

## 작업 내용과 이유

source_discovery.py에서 DART 공시·일정, KIND 일정, 메타로고스 후보 및 공급자 오류 처리를 source_discovery_providers.py로 이동했다. 읽기와 시장 반영을 구분하고 기존 DART 병렬 작업자 3개 및 예외 분류를 유지한다.

## 검증 및 남은 작업

관련 기본 정적 검증은 [54단계](../../MODULARIZATION.md)에 기록했다. ipo_web_actions, historical_backfill, historical_import, NPay 조정·완료 상장 추가 분리 및 실제 공급자 검증은 후속. 동적 검증 PENDING.

## 화면 기록

디자인 규칙의 변경 없이 진행했으므로 신규 PNG 목업은 없다. 실제 화면 검증은 PENDING이다.


## 원문 47.md

# 47 토스 로그인 경로와 오류 분리

## 작업 내용과 이유

toss_wts_login.py의 사용자별 QR·시도 메타·설정 디렉터리 경로와 오류 유형을 toss_wts_login_paths.py로 이동했다. 기존 호출 이름을 보존한다.

## 검증 및 남은 작업

관련 기본 정적 검증은 [54단계](../../MODULARIZATION.md)에 기록했다. 인증 프로세스 종료·메타 쓰기·증권사 런타임 분리 및 실제 격리 검증은 후속. 동적 검증 PENDING.

## 화면 기록

디자인 규칙의 변경 없이 진행했으므로 신규 PNG 목업은 없다. 실제 화면 검증은 PENDING이다.


## 원문 48.md

# 48 시세 기간 수익률 계산 분리

## 작업 내용과 이유

web_finance.py의 기준일 선택과 기간 수익률 계산을 web_finance_periods.py로 이동했다. 가격 조회와 기간 계산을 독립시키고 계산식은 동일하다. 종목 차트의 Yahoo/Naver 캔들 조회 및 기간 처리도 web_finance_chart.py로 이동해 공급자 경로를 독립시켰다. 기존 공개 호출과 네트워크 제한을 유지한다.

## 검증 및 남은 작업

관련 기본 정적 검증은 [54단계](../../MODULARIZATION.md)에 기록했다. 개별 시세·시장 지수 공급자, 기준시각, 종목 마스터 시장·통화 판별 개선은 후속. 동적 검증 PENDING.

## 화면 기록

디자인 규칙의 변경 없이 진행했으므로 신규 PNG 목업은 없다. 실제 화면 검증은 PENDING이다.


## 원문 49.md

# 49 서버 자산 유형 활용

## 작업 내용과 이유

portfolio_allocations.py가 평가 집계 중 결정한 자산 유형을 asset_classification 응답으로 제공한다. wealth-dashboard-owner-model.js의 분류 함수는 서버 값 우선, 구버전은 기존 로컬 분류를 사용한다. 가족 범위별 분류 불일치를 줄인다.

## 검증 및 남은 작업

관련 기본 정적 검증은 [54단계](../../MODULARIZATION.md)에 기록했다. 전체·구성원별 합계/분류 회귀, period_rates 읽기/저장 분리는 후속. 동적 검증 PENDING.

## 화면 기록

디자인 규칙의 변경 없이 진행했으므로 신규 PNG 목업은 없다. 실제 화면 검증은 PENDING이다.


## 원문 50.md

# 50 실현손익과 배당 화면 분리

## 작업 내용과 이유

실현손익 결측 환율·환차손익 표시를 wealth-realized-pnl-view.js, 배당 월별 일정 정규화를 wealth-dividend-summary-view.js로 옮겼다. 기존 뷰를 재사용하고 관련 테스트 경로를 업데이트했다.

## 검증 및 남은 작업

관련 기본 정적 검증은 [54단계](../../MODULARIZATION.md)에 기록했다. 두 화면의 입력/저장 컨트롤러 및 금융소득 추가 분리, 회귀 검증은 후속. 동적 검증 PENDING.

## 화면 기록

디자인 규칙의 변경 없이 진행했으므로 신규 PNG 목업은 없다. 실제 화면 검증은 PENDING이다.


## 원문 51.md

# 51 부동산 미리보기 계산 분리

## 작업 내용과 이유

wealth-real-estate-feature-controller.js의 매입가·시세·보증금·대출 계산을 wealth-real-estate-calculation.js로 이동했다. 입력 읽기, 계산 및 기존 뷰 렌더 책임을 구분하고 수식을 유지한다.

## 검증 및 남은 작업

관련 기본 정적 검증은 [54단계](../../MODULARIZATION.md)에 기록했다. 매도 확정·연금/보험·자산계좌 컨트롤러 추가 분리와 가족 합계 검증은 후속. 동적 검증 PENDING.

## 화면 기록

디자인 규칙의 변경 없이 진행했으므로 신규 PNG 목업은 없다. 실제 화면 검증은 PENDING이다.


## 원문 52.md

# 52 스타일 책임과 로딩 순서

## 작업 내용과 이유

overview-market CSS에서 상단바·반응형 공통 제어 규칙을 wealth-overrides-responsive-controls.css, ledger CSS의 화이트 테마 이후 규칙을 wealth-overrides-ledger-themes.css로 분리했다. CSS 원래 순서를 보존하고 자산 리비전을 modules6으로 갱신했다.

## 검증 및 남은 작업

관련 기본 정적 검증은 [54단계](../../MODULARIZATION.md)에 기록했다. HTML 페이지별 분리 및 중복 CSS 정리는 후속. 비어 있지 않은 CSS 원문 행 및 순서 비교 PASS. 동적 검증 PENDING.

## 화면 기록

디자인 규칙의 변경 없이 진행했으므로 신규 PNG 목업은 없다. 실제 화면 검증은 PENDING이다.


## 원문 53.md

# 53 캘린더 시간대와 중복 조회

## 작업 내용과 이유

wealth-calendar.js에서 UTC 월의 일자와 요일을 사용한다. 늦게 도착한 과거 IPO 신청 리비전과 폐기된 요청의 후속 조회를 억제한다.

## 검증 및 남은 작업

관련 기본 정적 검증은 [54단계](../../MODULARIZATION.md)에 기록했다. 통합 차트·표·필터와 성능 측정 및 월 이동·다른 시간대 브라우저 검증은 후속. 동적 검증 PENDING.

## 화면 기록

디자인 규칙의 변경 없이 진행했으므로 신규 PNG 목업은 없다. 실제 화면 검증은 PENDING이다.


## 원문 54.md

# 54 누적 검증 및 후속 범위

40~53단계를 연속 수행하여 로컬 변경 후보를 작성했다. 앱 버전 v2.2.1, 정적 자산 리비전 2.2.1-modules6. 각 단계에서 실제 작업한 범위와 남은 개선 후보를 단계별 문서에 기록했다.

| 검증 | 상태 |
|---|---|
| Python AST 24개, JavaScript 구문 10개, git diff --check | PASS |
| Python 이동 함수와 오류 유형 AST 비교 | PASS. 38개 중 33개 완전 동일, 가계부 4개는 기존 기본값/저장 서비스 import 지역화, 차트 1개는 네트워크 정책 전달 경로만 변경 |
| CSS 두 파일 분리 전후 비어 있지 않은 규칙 원문과 순서 | PASS |
| 신규 정적 파일과 호출자 로딩 순서·미리보기 허용 목록 | PASS |
| 합성 금융 회귀, 실제 브라우저, 속도 측정 | PENDING |
| 운영 데이터 검증, Git 통합, 이미지 빌드·Oracle 반영 | PENDING |

CSS 선언과 UI 배치를 바꾸지 않았으므로 신규 PNG 목업은 작성하지 않았다. 증권사 저장 결과, 예수금 귀속, 환율 출처에 따른 데이터 표시 변경은 실제 계좌 및 화면에서 확인해야 한다.

## 다음 진행 순서

1. P0: 환율 출처 정책·기존 금액, 토스 계좌별 예수금, 증권사 일부 저장·중복, 가계부 동시 저장을 합성 자료 및 실제 계좌 조회로 검증.
2. P1: IPO 과거 자료·웹 액션, 매매일지 체크포인트·자동 마감, 토스 인증 종료/증권사 런타임, 시세 공급자/종목 마스터의 추가 분리.
3. P2: 실현손익·배당·부동산·연금/보험 입력/저장과 대형 컨트롤러, HTML 구조·공통 스타일, 차트·표·필터 및 성능 검토.
4. 디자인 변경 시 docs/mockups에 PNG를 보존하고 412·750·1280px 및 세 테마 화면을 확인.
5. Git 통합, 빌드·태그·운영 확인. 기존 OCR 200행 운영 검증은 보류를 유지.

41~43, 49, 53의 기능 변경은 코드 이동과 구분하여 검증한다. 실제 확인하지 않은 항목을 PASS로 간주하지 않는다.


## 원문 55.md

# 55 누적 회귀 기준과 작업 범위

## 작업 내용과 이유

PR #479 main 4beaa7b 및 40~54단계 기록과 기존 시험 후보를 확인했다. 이번 범위는 기존 금융 계산·권한·저장 계약을 유지하면서 위험도와 책임에 따라 분리하는 것이다. 기존 계획 및 미커밋 문서 변경도 보존했다.

## 검증과 남은 작업

구문, 의존성 및 코드 이동 비교 검증은 [69단계](../../MODULARIZATION.md)에 기록했다. 실제 계좌, pytest, Node 동적 시험, Chromium 및 성능 기준 측정은 PENDING이다. 실제 검증 없이 운영 성공을 판정하지 않는다.

## 디자인 기록

기존 UI 배치·색상·아이콘 디자인을 유지했다. 신규 PNG 목업은 작성하지 않았다. 실제 브라우저 검증은 PENDING이다.


## 원문 56.md

# 56 환율 조회 출처 전달

## 작업 내용과 이유

app/routers/actual_dividends.py, app/main.py, app/route_registration.py의 환율 조회가 하나의 get_historical_fx_quote 결과로 액수·기준일·출처를 결정하도록 변경했다. 기존 rate_source 및 rate_date 계약을 유지하고 rate_basis와 reference_rate_date를 추가했다. 기존 숫자 조회를 전달하는 라우터 조립 경로도 유지했다. wealth-income-feature-controller.js의 기존 환율 입력 도움말 툴팁이 미래 대체 기준일 또는 기본 대체값을 구분한다. 조회 두 번 사이 캐시 상태 변경 가능성을 줄이고 기존 환율액을 보존하기 위함이다.

## 검증과 남은 작업

구문, 의존성 및 코드 이동 비교 검증은 [69단계](../../MODULARIZATION.md)에 기록했다. 배당·실현손익 저장 원장 및 web_finance의 대체 정책 자체는 변경하지 않았다. 미래/기본 대체 허용, 거래별 고정 환율, 실제 계좌 금액과 신규 API/툴팁 회귀는 후속이다.

## 디자인 기록

기존 UI 배치·색상·아이콘 디자인을 유지했다. 신규 PNG 목업은 작성하지 않았다. 실제 브라우저 검증은 PENDING이다.


## 원문 57.md

# 57 예수금 확인 통화 구별

## 작업 내용과 이유

portfolio_account_dashboard.py에 cash_known_currencies를 추가했다. 실제 0이 들어온 통화, 확인 가능한 유한 금액, 미확인 통화를 구분하고 유효한 금액이 전혀 없는 경우 cash_source를 unavailable로 설정한다. 기존 계좌 귀속·환율·합산 계산은 유지한다. 기존 다계좌 테스트에 확인 통화 조건을 추가했다.

## 검증과 남은 작업

구문, 의존성 및 코드 이동 비교 검증은 [69단계](../../MODULARIZATION.md)에 기록했다. 가족별 운영 예수금 합계와 화면상 미확인 표시, 서버/구버전 분류·평가 결과 비교는 PENDING. 화면 숫자 표현을 변경하는 후속 작업은 실제 조회 데이터 확인 이후 진행한다.

## 디자인 기록

기존 UI 배치·색상·아이콘 디자인을 유지했다. 신규 PNG 목업은 작성하지 않았다. 실제 브라우저 검증은 PENDING이다.


## 원문 58.md

# 58 증권사 라우터 책임 분리

## 작업 내용과 이유

broker_realized.py의 KIS·NH·KB·키움 조회/상태·미리보기·가져오기 16개 핸들러를 broker_realized_kis.py, broker_realized_nh.py, broker_realized_kb.py, broker_realized_kiwoom.py에 각각 이동했다. 기존 라우터 factory 반환 순서와 런타임 호출, 인증·매핑·completed_indices 응답 및 데코레이터는 유지했다. 공급자별 변경 지점을 축소하는 목적이다. 기존 검증 코드의 소스 경로를 새 모듈로 연결했다.

## 검증과 남은 작업

구문, 의존성 및 코드 이동 비교 검증은 [69단계](../../MODULARIZATION.md)에 기록했다. 토스 라우터는 기존 독립 소유자를 유지한다. 5개 증권사 결과 카운트의 추가 공통화 및 실제 일부 저장·중복 제외·재조회·구버전 응답 회귀는 후속이다.

## 디자인 기록

기존 UI 배치·색상·아이콘 디자인을 유지했다. 신규 PNG 목업은 작성하지 않았다. 실제 브라우저 검증은 PENDING이다.


## 원문 59.md

# 59 원장 파일 파싱과 저장 분리

## 작업 내용과 이유

ledger.py의 CSV/Excel 파일 바이트 해석·헤더 탐색·거래 후보 생성 부분을 ledger_file_parser.py로 분리했다. import_ledger_from_file_bytes는 기존 금융 잠금 데코레이터·기존 원장 읽기·발생 건수 중복 확인·저장에 집중한다. 파서의 반환 후보 수를 사용하고 기존 순서 및 식별 지문을 유지한다.

## 검증과 남은 작업

구문, 의존성 및 코드 이동 비교 검증은 [69단계](../../MODULARIZATION.md)에 기록했다. 카드 결제·정기 거래·거래 변경·원장/포트폴리오 동시 저장의 후속 분리와 실제 실패 복원 및 동시 저장 시험은 PENDING. 기존 OCR 200행 운영 검증 보류도 유지한다.

## 디자인 기록

기존 UI 배치·색상·아이콘 디자인을 유지했다. 신규 PNG 목업은 작성하지 않았다. 실제 브라우저 검증은 PENDING이다.


## 원문 60.md

# 60 매매일지 체결 상세 검증 분리

## 작업 내용과 이유

trade_journal_import.py의 주문 상세 비교·보류 오류·기존 일부 체결 원본과 수집 기간 계산을 trade_journal_detail_verification.py로 이동했다. 원래 로깅 채널, 미세 차이 수수료/세금 비교 정책, 조회·저장 함수 이름과 체크포인트 호출은 유지한다. 조회 검증과 저장 실행을 독립적으로 다룰 수 있도록 한다.

## 검증과 남은 작업

구문, 의존성 및 코드 이동 비교 검증은 [69단계](../../MODULARIZATION.md)에 기록했다. 자동수집/확정 저장 orchestration 및 daily_close 실행 단계 추가 분리, 재수집·부분 체결·실제 보류 및 마감 회귀는 후속이다.

## 디자인 기록

기존 UI 배치·색상·아이콘 디자인을 유지했다. 신규 PNG 목업은 작성하지 않았다. 실제 브라우저 검증은 PENDING이다.


## 원문 61.md

# 61 IPO 웹 액션과 일정 근거 분리

## 작업 내용과 이유

ipo_web_actions.py에서 공통 HTML·동일 출처 검증 및 포맷을 ipo_web_action_common.py로 옮기고 조회 화면, 신청 실행, 매도 연결 핸들러를 세 개 route 등록 모듈로 분리했다. 기존 함수·라우터 등록 순서와 런타임 권한 호출은 보존한다. source_discovery.py의 NPay 일정/취소·재개·상충 근거 해석 8개 함수를 source_discovery_npay_evidence.py로 분리했다.

## 검증과 남은 작업

구문, 의존성 및 코드 이동 비교 검증은 [69단계](../../MODULARIZATION.md)에 기록했다. 실제 웹 액션 토큰, 권한·청약 취소/확정 및 공급자 응답 검증은 PENDING. NPay 재조정/완료 상장 orchestration은 추가 분리 대상이다.

## 디자인 기록

기존 UI 배치·색상·아이콘 디자인을 유지했다. 신규 PNG 목업은 작성하지 않았다. 실제 브라우저 검증은 PENDING이다.


## 원문 62.md

# 62 과거 IPO 후보 및 상장 증거 분리

## 작업 내용과 이유

historical_import.py의 원본 후보 정규화·공식 출처 병합·동일 종목/금액/날짜 분류를 historical_import_candidates.py로 옮겼다. 미리보기 수명, 사용자별 검토 토큰, 저장 잠금은 기존 서비스에 남겼다. historical_backfill.py의 상장 증거 인덱싱·일치 판정·시장 구분은 historical_backfill_evidence.py에서 재사용한다. 기존 클래스 진입점을 유지했다.

## 검증과 남은 작업

구문, 의존성 및 코드 이동 비교 검증은 [69단계](../../MODULARIZATION.md)에 기록했다. backfill 공급자 조회·미리보기·저장 orchestration 및 실제 공식 파일과 온라인 결과 회귀는 후속이다.

## 디자인 기록

기존 UI 배치·색상·아이콘 디자인을 유지했다. 신규 PNG 목업은 작성하지 않았다. 실제 브라우저 검증은 PENDING이다.


## 원문 63.md

# 63 토스 인증 메타데이터 I/O 분리

## 작업 내용과 이유

toss_wts_login.py에서 시도 메타데이터 읽기 및 임시 파일을 사용한 쓰기를 toss_wts_login_metadata.py로 이동했다. 사용자별 기존 메타 경로와 플랫폼 플래그는 원래 호출자가 전달한다. 권한·파일 모드와 읽기 실패·임시 파일 정리 계약을 유지한다.

## 검증과 남은 작업

구문, 의존성 및 코드 이동 비교 검증은 [69단계](../../MODULARIZATION.md)에 기록했다. QR 확인 IPC, 인증 프로세스 종료·타임아웃·증권사 런타임 분리 및 사용자별 격리 실제 회귀는 PENDING이다.

## 디자인 기록

기존 UI 배치·색상·아이콘 디자인을 유지했다. 신규 PNG 목업은 작성하지 않았다. 실제 브라우저 검증은 PENDING이다.


## 원문 64.md

# 64 포트폴리오 캐시와 종목 시장 판별

## 작업 내용과 이유

portfolio.py에 섞여 있던 기간 수익률 compatibility cache 처리를 portfolio_period_cache.py로 이동했다. settings 값이 우선이며 기존 cache가 유효한 dict일 때만 사용한다. 없는 cache 최초 생성 시 기존 금융 파일 잠금과 원자적 JSON 저장을 사용해 중간 파일 및 동시 overwrite를 줄인다. stock_search_parser.py와 stock_master.py는 국내 Naver item 경로에서 숫자 포함 6자리 영문 혼합 코드를 KRW로 판정하도록 공통 함수에 근거를 전달한다. 관련 회귀 시험을 추가했다.

## 검증과 남은 작업

구문, 의존성 및 코드 이동 비교 검증은 [69단계](../../MODULARIZATION.md)에 기록했다. 기존 호환성을 위해 대시보드 최초 cache 초기화 호출은 남아 있다. 일반 시세/주요 지수 공급자와 최신성·환율 1385/1400 대체 정책, 종목 마스터 전체 시장 인덱스 분리 및 운영 회귀는 후속이다.

## 디자인 기록

기존 UI 배치·색상·아이콘 디자인을 유지했다. 신규 PNG 목업은 작성하지 않았다. 실제 브라우저 검증은 PENDING이다.


## 원문 65.md

# 65 실현손익·배당·이자 집계 분리

## 작업 내용과 이유

pnl_records.py 및 dividend_records.py에서 월/년·소유자·공모주·부동산·배당/이자 기록 집계를 income_record_summaries.py로 이동했다. 기존 서비스는 원장을 읽고 원래의 현재 연도를 전달한다. 결측 원화·수익률·반올림 및 과거 기록 표시를 담당하는 기존 계산을 그대로 사용한다.

## 검증과 남은 작업

구문, 의존성 및 코드 이동 비교 검증은 [69단계](../../MODULARIZATION.md)에 기록했다. 실현손익/배당 입력·저장 화면과 금융소득 계산 컨트롤러의 추가 분리 및 실제 금융 집계 회귀는 후속이다.

## 디자인 기록

기존 UI 배치·색상·아이콘 디자인을 유지했다. 신규 PNG 목업은 작성하지 않았다. 실제 브라우저 검증은 PENDING이다.


## 원문 66.md

# 66 부동산 매도 및 가계부 카드 화면 분리

## 작업 내용과 이유

wealth-real-estate-feature-controller.js에서 매도 등록·수정·미리 계산·확정 요청 흐름을 wealth-real-estate-sale-controller.js로 분리했다. wealth-ledger-feature-controller.js의 카드 목록·등록/편집/삭제·결제 정산 및 활성 카드 상태를 wealth-ledger-card-controller.js로 옮겼다. 기존 app/원장 상태 접근 및 화면 뷰·API·이벤트 기능을 이용한다. 실제 호출자와 미리보기·합성 테스트의 스크립트 로딩 경로도 전환했다.

## 검증과 남은 작업

구문, 의존성 및 코드 이동 비교 검증은 [69단계](../../MODULARIZATION.md)에 기록했다. 종합 자산·연금/보험·투자 화면 제어기와 원장 거래/정기거래의 추가 분리, 다이얼로그 및 저장 동적 검증은 후속이다.

## 디자인 기록

기존 UI 배치·색상·아이콘 디자인을 유지했다. 신규 PNG 목업은 작성하지 않았다. 실제 브라우저 검증은 PENDING이다.


## 원문 67.md

# 67 다이얼로그 CSS와 테마 소유권 분리

## 작업 내용과 이유

wealth-overrides-dialogs-themes.css에서 다이얼로그 폭 정의 이후 테마 규칙을 wealth-overrides-themes.css로 분리했다. 기존 상위 stylesheet의 선언 순서를 유지하고 index.html 및 미리보기 스크립트 경로와 캐시 리비전 2.2.1-modules7을 연결했다.

## 검증과 남은 작업

구문, 의존성 및 코드 이동 비교 검증은 [69단계](../../MODULARIZATION.md)에 기록했다. index.html은 현재 직접 제공되는 파일이며 기존 정적/브라우저 검증의 입력이다. 페이지 HTML 분할과 CSS 중복 제거·반응형 및 세 테마 실화면 비교는 후속 작업으로 유지한다.

## 디자인 기록

기존 UI 배치·색상·아이콘 디자인을 유지했다. 신규 PNG 목업은 작성하지 않았다. 실제 브라우저 검증은 PENDING이다.


## 원문 68.md

# 68 캘린더 월 날짜 계산 공통화

## 작업 내용과 이유

wealth-calendar.js의 UTC 월 범위·말일·시작 요일 계산을 기존 wealth-date-helper.js에 이동했다. 캘린더가 동일 공통 소유자를 호출하도록 전환하고 원래 날짜 식과 이후 응답 갱신 흐름을 유지했다.

## 검증과 남은 작업

구문, 의존성 및 코드 이동 비교 검증은 [69단계](../../MODULARIZATION.md)에 기록했다. 실제 화면의 빠른 월 이동/가족 전환/느린 응답 검증, 차트·테이블·필터 이벤트 및 중복 조회 정리와 성능 측정은 후속이다.

## 디자인 기록

기존 UI 배치·색상·아이콘 디자인을 유지했다. 신규 PNG 목업은 작성하지 않았다. 실제 브라우저 검증은 PENDING이다.


## 원문 69.md

# 69 누적 검증 및 후속 범위

## 개발 상태

55~68단계를 멈추지 않고 이어서 구현했다. 단계별 실제 적용 범위 및 더 분리할 책임은 각 문서에 기록했다. 앱 버전 v2.2.1, 정적 자산 리비전 2.2.1-modules7이다. 변경은 로컬 후보다. v2.2.2 릴리스는 검증 후 후보로 검토한다.

| 검증 | 결과 |
|---|---|
| Python AST 및 신규 전역 참조 검사 39개, JavaScript 구문 8개, git diff --check | PASS |
| 증권사·IPO 웹 액션 핸들러/공통 함수의 AST 원본 비교 23개 | PASS |
| 과거 IPO 후보 관련 함수 AST 16개 및 NPay 근거 함수 8개 | PASS |
| 매매일지 상세 검증 함수 AST 3개, 로그 채널 원래 이름 유지 1개 | PASS |
| 원장 파서의 후보 생성 본체 AST 비교 및 건수 계산 이동 반영 | PASS |
| 실현손익·배당 집계 본체 AST 비교 및 현재 연도 입력 전달 | PASS |
| 기존 CSS 규칙 및 순서, 정적 자산 로딩 순서와 미리보기 허용 목록 | PASS |
| 부동산 매도 제어기 및 UTC 월 날짜 공통화 소스 비교 | PASS |
| pytest·Node 동적 시험·Chromium 화면·성능 | PENDING |
| 실제 증권사 조회/저장 및 가족별 금액, OCI/Oracle 확인 | PENDING |
| Git 통합·이미지 게시·운영 반영 | PENDING |

원래 파서의 가져오기 건수 증가문이 코드 이동 후 남은 것을 검토 중 발견해 후보 개수로 통일했고, AST 비교로 저장 전 후보 생성 로직을 확인했다. 변경된 기능 검증이 기존 데이터에 영향을 취소/재시도하는 경로를 포함해야 한다.

## 화면 기록

기존 디자인과 CSS 규칙 순서, UI 배치를 유지했다. 환율 기준근거의 기존 툴팁 내용만 보완했으며 새 UI 부품이나 배치 변경은 없다. 따라서 신규 PNG는 작성하지 않았다. 실제 뷰포트·테마 비교는 PENDING이다.

## 다음 작업 우선순위

1. P0: 환율 출처/대체 정책과 기존 기록 금액, 토스 예수금 실제 값과 미확인 통화, 증권사별 부분 저장·중복·실패, 가계부 금융 저장과 실패 복원 검증.
2. P1: 원장 거래/정기거래·자동수집/마감 실행, IPO 과거 저장 및 현재 일정 재조정, 토스 프로세스 종료·QR 검증, 시장/통화 종목 마스터 및 실제 시세·환율 최신성 추가 정리.
3. P2: 금융소득, 실현손익/배당 입력, 종합 자산/연금·보험/투자 컨트롤러, HTML 페이지별 구성, 차트·표·필터와 성능 개선.
4. 412·750·1280px 및 세 테마에서 확인하고 디자인 변경 시 PNG를 단계 문서와 연결한다.
5. 통합 및 운영 결과 확인 후 v2.2.2 릴리스 여부와 태그·이미지 digest 기록을 확정한다.

가계부 OCR 200행 운영 검증은 기존 요청에 따라 보류하고 AI 포트폴리오 상담은 추후 계획으로 유지한다. 이 기록 전의 단계별 계획은 구현이 완료된 범위와 추가 후속 후보로 나누어 읽는다.


## 원문 70.md

# 70 누적 검증 기준

## 변경사항과 작업 이유

main 96487cd와 기존 70~84 계획, #480 기록을 확인했다. P0 환율·예수금·부분 저장·늦은 응답을 먼저 수정하고 실제 금융 저장을 실행하지 않는 기본 검증 범위를 적용했다.

## 상태와 남은 작업

기본 점검 완료. pytest/Node 동적/브라우저/운영 결과는 PENDING. 실제 수행한 누적 확인은 [84단계](../../MODULARIZATION.md)를 참고한다.

## 디자인 기록

UI 배치·글꼴·색상·아이콘의 디자인 변경 없이 진행했다. CSS 이동은 원본 순서 비교를 수행했다. 신규 PNG는 작성하지 않았으며 실제 브라우저 검증은 PENDING이다.


## 원문 71.md

# 71 과거 환율 캐시 검증

## 변경사항과 작업 이유

historical_fx.py의 디스크 캐시 읽기에서 dict, ISO 날짜, 양수 유한 환율과 boolean 여부를 검증한다. 손상된 캐시가 실제 환율로 사용되거나 갱신 파일에 전파되는 경로를 줄인다. 기존 실패 처리와 원자적 저장 경로를 유지한다. 회귀 시험을 추가했다.

## 상태와 남은 작업

부분 구현. 시세 공급자 실패 시 1385/1400 대체 정책과 거래별 원본 환율의 저장 전파는 후속. 실제 수행한 누적 확인은 [84단계](../../MODULARIZATION.md)를 참고한다.

## 디자인 기록

UI 배치·글꼴·색상·아이콘의 디자인 변경 없이 진행했다. CSS 이동은 원본 순서 비교를 수행했다. 신규 PNG는 작성하지 않았으며 실제 브라우저 검증은 PENDING이다.


## 원문 72.md

# 72 예수금 명시적 0원 보존

## 변경사항과 작업 이유

wealth-dashboard-owner-model.js와 wealth-tax-account-holdings-controller.js의 과거 cash 대체 계산을 nullish 선택으로 바꿨다. cash_krw가 명시적으로 0일 때 오래된 cash 잔액을 합산하지 않게 한다.

## 상태와 남은 작업

부분 구현. 미확인 통화의 화면 표시 및 가족별 실제 합계/구버전 응답 검증은 PENDING. 실제 수행한 누적 확인은 [84단계](../../MODULARIZATION.md)를 참고한다.

## 디자인 기록

UI 배치·글꼴·색상·아이콘의 디자인 변경 없이 진행했다. CSS 이동은 원본 순서 비교를 수행했다. 신규 PNG는 작성하지 않았으며 실제 브라우저 검증은 PENDING이다.


## 원문 73.md

# 73 증권사 부분 완료 선택 상태

## 변경사항과 작업 이유

wealth-broker-realized-feed-controller.js에서 completed_indices가 없는 구버전 응답에만 전체 합계 대체를 허용한다. 잘못된 위치 목록은 완료로 처리하지 않고, 확인된 완료 행만 체크를 해제한다. 제외·보류 행은 재처리할 수 있게 선택을 남긴다.

## 상태와 남은 작업

구현 완료, 동적 회귀 PENDING. 5개 공급자별 저장·이미 저장·제외·재조회 및 계좌 전환 검증 필요. 실제 수행한 누적 확인은 [84단계](../../MODULARIZATION.md)를 참고한다.

## 디자인 기록

UI 배치·글꼴·색상·아이콘의 디자인 변경 없이 진행했다. CSS 이동은 원본 순서 비교를 수행했다. 신규 PNG는 작성하지 않았으며 실제 브라우저 검증은 PENDING이다.


## 원문 74.md

# 74 가계부 범위 변경과 기본값 보호

## 변경사항과 작업 이유

wealth-ledger-card-controller.js의 카드 조회에 요청 순번·가족 범위·원장 데이터 snapshot 비교를 추가해 늦은 응답 반영을 차단한다. ledger.py의 신규 원장 기본 카테고리를 deepcopy로 반환하여 별도 기본 원장끼리 목록을 공유하지 않도록 한다.

## 상태와 남은 작업

부분 구현. 원장 거래/정기거래/보상 복원 추가 분리와 동시 저장 회귀는 후속. 실제 수행한 누적 확인은 [84단계](../../MODULARIZATION.md)를 참고한다.

## 디자인 기록

UI 배치·글꼴·색상·아이콘의 디자인 변경 없이 진행했다. CSS 이동은 원본 순서 비교를 수행했다. 신규 PNG는 작성하지 않았으며 실제 브라우저 검증은 PENDING이다.


## 원문 75.md

# 75 매매일지 배치 검증 부품화

## 변경사항과 작업 이유

trade_journal_import.py의 _identity_hold 및 verified_batch를 trade_journal_batch_validation.py로 이동했다. 저장 전 주문 식별·검증 결과 확인을 기존 이름으로 호출한다. 체결/수수료/세금 비교 기준을 보존하며 두 함수의 AST를 비교했다.

## 상태와 남은 작업

부분 구현. 자동수집/이어받기·수동 확인 orchestration 및 화면 분리와 실제 체결 회귀는 후속. 실제 수행한 누적 확인은 [84단계](../../MODULARIZATION.md)를 참고한다.

## 디자인 기록

UI 배치·글꼴·색상·아이콘의 디자인 변경 없이 진행했다. CSS 이동은 원본 순서 비교를 수행했다. 신규 PNG는 작성하지 않았으며 실제 브라우저 검증은 PENDING이다.


## 원문 76.md

# 76 자동 마감 알림 데이터 분리

## 변경사항과 작업 이유

daily_close.py의 카카오 메시지 축약과 공급자 payload 생성을 daily_close_notification_payload.py로 이동했다. 자동 마감 실행과 알림 자료 변환을 독립시키고 기존 알림 호출 함수 이름과 내용을 유지했다.

## 상태와 남은 작업

부분 구현. dispatcher/execution_state 실행 상태와 실패/재시도·중복 알림 회귀는 후속. 실제 수행한 누적 확인은 [84단계](../../MODULARIZATION.md)를 참고한다.

## 디자인 기록

UI 배치·글꼴·색상·아이콘의 디자인 변경 없이 진행했다. CSS 이동은 원본 순서 비교를 수행했다. 신규 PNG는 작성하지 않았으며 실제 브라우저 검증은 PENDING이다.


## 원문 77.md

# 77 IPO 일정 조회 범위 계산 분리

## 변경사항과 작업 이유

source_discovery.py의 월 이동 및 조사 범위 계산을 ipo/discovery_window.py로 이동했다. NPay/DART orchestration의 달력 계산을 독립시키고 기존 함수와 결과를 유지한다.

## 상태와 남은 작업

부분 구현. 일정 재조정/완료 상장·과거 저장·사용자 신청 관계의 추가 분리와 검증 필요. 실제 수행한 누적 확인은 [84단계](../../MODULARIZATION.md)를 참고한다.

## 디자인 기록

UI 배치·글꼴·색상·아이콘의 디자인 변경 없이 진행했다. CSS 이동은 원본 순서 비교를 수행했다. 신규 PNG는 작성하지 않았으며 실제 브라우저 검증은 PENDING이다.


## 원문 78.md

# 78 인증 시각 검증 분리

## 변경사항과 작업 이유

toss_wts_login.py의 timezone-aware KST 시각 검증을 toss_wts_login_clock.py로 이동했다. 기존 주입 clock과 naive datetime 거절 및 KST 변환식을 보존한다.

## 상태와 남은 작업

부분 구현. QR·프로세스 종료·타임아웃과 증권사 요청 공통화는 후속. 실제 수행한 누적 확인은 [84단계](../../MODULARIZATION.md)를 참고한다.

## 디자인 기록

UI 배치·글꼴·색상·아이콘의 디자인 변경 없이 진행했다. CSS 이동은 원본 순서 비교를 수행했다. 신규 PNG는 작성하지 않았으며 실제 브라우저 검증은 PENDING이다.


## 원문 79.md

# 79 시세 수치 파싱과 기간 캐시 검증

## 변경사항과 작업 이유

web_finance.py의 _extract_quotes를 web_quote_values.py로 이동했다. portfolio_period_cache.py는 캐시의 내부 종목/기간 dict와 문자열 키 및 유한 숫자 값을 검증해 배열·문자열·boolean·NaN 등 비정상 자료의 사용을 제한한다. 관련 기존 테스트에 손상 사례를 추가했다.

## 상태와 남은 작업

부분 구현. 시장/통화 종목 마스터, 수집·조회 캐시 분리와 공급자 최신성 검증은 후속. 실제 수행한 누적 확인은 [84단계](../../MODULARIZATION.md)를 참고한다.

## 디자인 기록

UI 배치·글꼴·색상·아이콘의 디자인 변경 없이 진행했다. CSS 이동은 원본 순서 비교를 수행했다. 신규 PNG는 작성하지 않았으며 실제 브라우저 검증은 PENDING이다.


## 원문 80.md

# 80 금융수익 선택값 검증 공통 소유자

## 변경사항과 작업 이유

income_record_summaries.py의 _finite_optional_float를 income_value_validation.py로 이동했다. 기존 요약 모듈에서 재노출하므로 손익 기록 호출자도 같은 검증 소유자를 사용한다. 함수 AST를 원본과 비교했다.

## 상태와 남은 작업

부분 구현. 실현손익·배당·금융소득 입력/저장/화면 컨트롤러 분리는 후속. 실제 수행한 누적 확인은 [84단계](../../MODULARIZATION.md)를 참고한다.

## 디자인 기록

UI 배치·글꼴·색상·아이콘의 디자인 변경 없이 진행했다. CSS 이동은 원본 순서 비교를 수행했다. 신규 PNG는 작성하지 않았으며 실제 브라우저 검증은 PENDING이다.


## 원문 81.md

# 81 예적금과 대출 이자 계산 분리

## 변경사항과 작업 이유

savings.py의 calculate_interest 및 calculate_loan_interest를 savings_interest.py로 이동했다. 계산과 금융 계좌 저장을 분리하고 기존 공개 이름으로 연결한다. 기존 수식·세금·반올림 처리의 AST가 동일함을 확인했다.

## 상태와 남은 작업

부분 구현. 주식/히트맵·부동산/연금/보험 컨트롤러 분리와 금융 합계 회귀는 후속. 실제 수행한 누적 확인은 [84단계](../../MODULARIZATION.md)를 참고한다.

## 디자인 기록

UI 배치·글꼴·색상·아이콘의 디자인 변경 없이 진행했다. CSS 이동은 원본 순서 비교를 수행했다. 신규 PNG는 작성하지 않았으며 실제 브라우저 검증은 PENDING이다.


## 원문 82.md

# 82 은행·자산 계좌 스타일 책임 분리

## 변경사항과 작업 이유

wealth-overrides-banking-property.css의 통합 계좌 탭 이후 선언을 wealth-overrides-asset-account-details.css로 옮겼다. 원래 CSS 규칙 순서를 보존하고 stylesheet entry 및 미리보기 허용 파일에 연결했다. 변경 자산과 Service Worker는 modules8로 갱신했다.

## 상태와 남은 작업

부분 구현. index.html 페이지/모달 구조와 PWA·모바일·테마 실제 비교는 후속. 실제 수행한 누적 확인은 [84단계](../../MODULARIZATION.md)를 참고한다.

## 디자인 기록

UI 배치·글꼴·색상·아이콘의 디자인 변경 없이 진행했다. CSS 이동은 원본 순서 비교를 수행했다. 신규 PNG는 작성하지 않았으며 실제 브라우저 검증은 PENDING이다.


## 원문 83.md

# 83 캘린더 청약 응답 순서 보호

## 변경사항과 작업 이유

wealth-calendar.js의 청약 자료 조회에 독립 요청 순번을 추가했다. 같은 revision의 응답도 더 늦게 시작한 요청이 먼저 처리됐다면 오래된 응답으로 덮지 않도록 한다. 기존 금융 달력 generation을 함께 유지한다.

## 상태와 남은 작업

부분 구현. 중복 호출 수·실패/빈 상태 UI·차트·표·필터·성능 측정과 빠른 가족/월 전환 회귀는 후속. 실제 수행한 누적 확인은 [84단계](../../MODULARIZATION.md)를 참고한다.

## 디자인 기록

UI 배치·글꼴·색상·아이콘의 디자인 변경 없이 진행했다. CSS 이동은 원본 순서 비교를 수행했다. 신규 PNG는 작성하지 않았으며 실제 브라우저 검증은 PENDING이다.


## 원문 84.md

# 84 누적 확인과 미완료 범위

## 현재 결과

70~83단계를 연속으로 검토하고 수정 및 책임별 분리를 누적했다. 각 단계의 전체 계획 대비 실제 구현 범위는 단계 문서에 기록했다. 전체 계획의 모든 완료 기준을 충족한 상태는 아니며 아래 후속 및 동적 검증이 남아 있다. 앱 v2.2.1, 정적 자산 리비전 2.2.1-modules8. 로컬 미커밋 상태다.

| 확인 | 결과 |
|---|---|
| 변경 Python 20개 AST, JavaScript 6개 구문, git diff --check | PASS |
| 이동한 함수 11개 원본 AST 및 신규 모듈 전역 의존성 | PASS |
| 은행·자산 계좌 CSS 분리 전후 규칙 및 선언 순서 | PASS |
| 환율·기간 캐시 비정상 값 회귀 시험 | 추가. 실행 PENDING |
| 실제 계좌/금융 저장·pytest·Node 동적·Chromium·성능 | PENDING |
| Git 통합·이미지·운영 반영·v2.2.2 승인 | PENDING |

계좌 0원 보존, 증권사 부분 완료·위치 정합성, 카드/청약 조회 응답 순서, 기본 원장 카테고리 공유 방지, 환율/기간 캐시 검증은 동작 변경이므로 금융/화면 회귀를 우선 확인한다. 파일 분리는 함수 원문 AST 비교로 확인했다.

## 후속 우선순위

1. P0 금융 동적 회귀. 환율 캐시의 손상 및 복원, 실제 0원/미확인 잔액, 부분 저장·재시도·계좌 전환, 가족 변경 중 카드 목록과 기본 원장 격리를 확인한다.
2. 환율 대체값 및 최신성/출처의 원장·시세·화면 계약을 확정하고 실제 자료와 원화 합계를 비교한다.
3. 원장 거래·반복·저장 복원, 주문 자동수집/마감/알림, IPO 확정 저장·일정 재조정, 인증 QR/프로세스 수명과 요청 소유권의 잔여 분리.
4. 손익·배당/금융소득 입력, 주식·종합 자산/보험/연금 제어기, HTML 페이지 및 공통 모달, 차트·표·필터·성능 개선.
5. 412·750·1280px 및 세 테마를 확인하고 디자인 변경 시 PNG를 기록한다. 누적 검증 이후 모듈화 종료와 v2.2.2 후보를 판단한다.

가계부 OCR 200행 운영 검증과 AI 포트폴리오 상담의 기존 보류 상태는 유지한다. 기본 정적 검사 성공을 실제 금융/화면 회귀 성공으로 간주하지 않는다.


## 원문 85.md

# 85 누적 회귀 실행

## 변경사항과 작업 이유

기존 합성 테스트의 실행 범위를 확정하고 pytest를 실행했다. test 환경과 외부 통신 차단 conftest, 임시 데이터 fixture를 사용했다. 최초 증권사 정적 검증 실패는 이전 모듈 경로·HTML 문자열 형태 의존성이었으며 실제 공통 부품과 서비스 소유자로 시험을 연결했다. 테스트 지원 경로는 PYTHONPATH에 tests와 저장소 경로를 지정했다.

## 확인 상태와 후속

대상 회귀 결과는 99단계에 기록. 전체 브라우저/실제 운영 검증은 PENDING. 누적 증거는 [99단계](../../MODULARIZATION.md)에 기록한다.

## 디자인 기록

UI 배치·글꼴·아이콘·색상 디자인의 변경 없이 진행했다. CSS 이동은 기존 규칙 순서를 보존했다. 신규 PNG 목업은 작성하지 않았으며 실제 화면 검증은 PENDING이다.


## 원문 86.md

# 86 손상 환율 캐시 복구

## 변경사항과 작업 이유

historical_fx.save_cached_fx는 손상 JSON/날짜/값으로 인한 ValueError·TypeError·OverflowError일 때 디스크 자료를 합산 대상에서 제외하고 정상 메모리와 신규 자료를 합친다. 전체 교체값을 날짜·유한 양수 환율로 검증한 후 기존 금융 잠금 안에서 원자적으로 저장한다. 파일 I/O 권한 오류는 기존 실패 경로로 처리한다. 정상 재수집 복구와 잘못된 신규 자료로 인한 기존 파일/메모리 보존 테스트를 추가했다.

## 확인 상태와 후속

구현 및 합성 회귀 완료. 실제 공급자 재수집과 운영 디스크 확인 PENDING. 누적 증거는 [99단계](../../MODULARIZATION.md)에 기록한다.

## 디자인 기록

UI 배치·글꼴·아이콘·색상 디자인의 변경 없이 진행했다. CSS 이동은 기존 규칙 순서를 보존했다. 신규 PNG 목업은 작성하지 않았으며 실제 화면 검증은 PENDING이다.


## 원문 87.md

# 87 환율 조회 날짜 검증

## 변경사항과 작업 이유

actual_dividends.py의 공통 환율 API는 ISO YYYY-MM-DD 날짜를 검증하고 잘못된 날짜는 400으로 처리한다. 외부 조회 전 입력을 제한하여 오타가 미래/기본 대체 환율로 조용히 해석되는 경로를 줄인다. 기존 날짜별 환율 서비스와 원화 계산의 진입점은 유지한다.

## 확인 상태와 후속

부분 구현. 1385/1400 시세 대체값과 거래별 출처 저장 정책 및 실제 조회는 후속. 누적 증거는 [99단계](../../MODULARIZATION.md)에 기록한다.

## 디자인 기록

UI 배치·글꼴·아이콘·색상 디자인의 변경 없이 진행했다. CSS 이동은 기존 규칙 순서를 보존했다. 신규 PNG 목업은 작성하지 않았으며 실제 화면 검증은 PENDING이다.


## 원문 88.md

# 88 예수금 비정상 수치 차단

## 변경사항과 작업 이유

portfolio_account_dashboard.py는 cash_known_currencies에 확인된 통화만 합계에 사용한다. NaN·무한대 등 비정상 수치가 전체 평가액을 오염시키는 것을 막고 확인 가능한 0원은 보존한다. 비정상 원화와 유효 USD 0원 혼합 사례를 추가했다.

## 확인 상태와 후속

합성 회귀 완료. 미확인 통화 UI 및 가족별 실제 계좌 비교는 후속. 누적 증거는 [99단계](../../MODULARIZATION.md)에 기록한다.

## 디자인 기록

UI 배치·글꼴·아이콘·색상 디자인의 변경 없이 진행했다. CSS 이동은 기존 규칙 순서를 보존했다. 신규 PNG 목업은 작성하지 않았으며 실제 화면 검증은 PENDING이다.


## 원문 89.md

# 89 카드 결제 경합과 가져오기 회귀

## 변경사항과 작업 이유

wealth-ledger-card-controller.js는 결제 창을 열 때 카드와 가족을 캡처하고 제출 전 현재 원장의 카드 ID/연결 계좌 및 가족 범위를 확인한다. 요청 중 중복 제출을 차단하고 비동기 완료 후에도 캡처한 계좌를 사용한다. 기존 증권사 가져오기·부분 저장 선택 상태의 정적 회귀도 현재 소유자로 갱신했다.

## 확인 상태와 후속

부분 구현. 실제 카드/증권사 저장과 사용자 재로그인 시 경합은 후속. 누적 증거는 [99단계](../../MODULARIZATION.md)에 기록한다.

## 디자인 기록

UI 배치·글꼴·아이콘·색상 디자인의 변경 없이 진행했다. CSS 이동은 기존 규칙 순서를 보존했다. 신규 PNG 목업은 작성하지 않았으며 실제 화면 검증은 PENDING이다.


## 원문 90.md

# 90 원장 카드 집계 분리

## 변경사항과 작업 이유

ledger.py의 카드별 미정산 금액/건수 합산을 ledger_card_summary.py에 이동했다. 읽기 서비스는 기존 사용자 원장을 읽어 snapshot과 owner를 전달하며 저장 및 잠금 경로는 기존 서비스가 담당한다. 원장/마이너스통장 및 문서 저장 합성 회귀를 실행했다.

## 확인 상태와 후속

부분 구현. 거래·반복·카드 정산 쓰기 orchestration 추가 분리는 남아 있다. 누적 증거는 [99단계](../../MODULARIZATION.md)에 기록한다.

## 디자인 기록

UI 배치·글꼴·아이콘·색상 디자인의 변경 없이 진행했다. CSS 이동은 기존 규칙 순서를 보존했다. 신규 PNG 목업은 작성하지 않았으며 실제 화면 검증은 PENDING이다.


## 원문 91.md

# 91 자동화 실행 식별 분리

## 변경사항과 작업 이유

execution_state.py의 실행 키 생성·파싱 및 안전한 오류 레이블을 execution_identity.py로 이동했다. 상태 파일 잠금·실행 소유권·재시도 로직은 기존 함수 이름으로 동일 정책을 호출한다. 기존 실행 상태 테스트를 실행했다.

## 확인 상태와 후속

부분 구현. 자동수집/마감 실행 및 알림의 추가 분리와 실제 발송 검증은 후속. 누적 증거는 [99단계](../../MODULARIZATION.md)에 기록한다.

## 디자인 기록

UI 배치·글꼴·아이콘·색상 디자인의 변경 없이 진행했다. CSS 이동은 기존 규칙 순서를 보존했다. 신규 PNG 목업은 작성하지 않았으며 실제 화면 검증은 PENDING이다.


## 원문 92.md

# 92 IPO 과거 일정 계획 분리

## 변경사항과 작업 이유

source_discovery.py의 plan_npay_historical_storage를 historical_schedule_plan.py로 이동했다. NPay 근거의 순수 검토/병합 계획과 네트워크·시장 저장 orchestration의 소유자를 구분했다. 원래 공개 import 이름은 유지한다. 공식 과거 파일 가져오기 회귀도 실행했다.

## 확인 상태와 후속

부분 구현. 현재 일정/완료 상장 및 확정 저장의 실제 공급자 회귀는 남아 있다. 누적 증거는 [99단계](../../MODULARIZATION.md)에 기록한다.

## 디자인 기록

UI 배치·글꼴·아이콘·색상 디자인의 변경 없이 진행했다. CSS 이동은 기존 규칙 순서를 보존했다. 신규 PNG 목업은 작성하지 않았으며 실제 화면 검증은 PENDING이다.


## 원문 93.md

# 93 QR 확인 파일 검증 분리

## 변경사항과 작업 이유

toss_wts_login.py의 확인 JSON/권한/크기/답변 형식 및 현재 QR digest 검증을 toss_wts_confirmation_file.py로 옮겼다. 기존 호출자가 사용자별 경로와 플랫폼 플래그를 전달하며 공개 진입점은 그대로 사용한다. 실제 인증 없이 합성 QR 확인 회귀를 실행했다.

## 확인 상태와 후속

부분 구현. 프로세스 종료/타임아웃·증권사 런타임 추가 분리 및 실제 로그인은 후속. 누적 증거는 [99단계](../../MODULARIZATION.md)에 기록한다.

## 디자인 기록

UI 배치·글꼴·아이콘·색상 디자인의 변경 없이 진행했다. CSS 이동은 기존 규칙 순서를 보존했다. 신규 PNG 목업은 작성하지 않았으며 실제 화면 검증은 PENDING이다.


## 원문 94.md

# 94 종목 통화 근거 전달

## 변경사항과 작업 이유

stock_search_parser.search_currency에 명시적 통화 근거를 받는 경로를 추가하고 국내 Naver item 테이블/직접 이동 경로가 KRW를 전달하게 했다. 명칭 기반 추론보다 공급자 출처를 우선 사용할 수 있도록 했으며 기존 종목 검색 회귀를 실행했다.

## 확인 상태와 후속

부분 구현. 마스터 전체 시장별 식별 및 가격 수집/캐시 최신성 계약은 후속. 누적 증거는 [99단계](../../MODULARIZATION.md)에 기록한다.

## 디자인 기록

UI 배치·글꼴·아이콘·색상 디자인의 변경 없이 진행했다. CSS 이동은 기존 규칙 순서를 보존했다. 신규 PNG 목업은 작성하지 않았으며 실제 화면 검증은 PENDING이다.


## 원문 95.md

# 95 금융수익 원장 회귀

## 변경사항과 작업 이유

기존 실현손익 환율·원화 결측 회귀를 실행했다. 원본 통화 손익과 원화 환산·확인되지 않은 금액을 다루는 현재 입력/기록 계약을 기존 테스트로 확인했다. 이 단계에서는 추가 입력/저장 컨트롤러의 코드 이동을 수행하지 않았다.

## 확인 상태와 후속

대상 회귀 실행. 손익·배당·금융소득 화면의 남은 모듈화는 후속. 누적 증거는 [99단계](../../MODULARIZATION.md)에 기록한다.

## 디자인 기록

UI 배치·글꼴·아이콘·색상 디자인의 변경 없이 진행했다. CSS 이동은 기존 규칙 순서를 보존했다. 신규 PNG 목업은 작성하지 않았으며 실제 화면 검증은 PENDING이다.


## 원문 96.md

# 96 부동산 매각 중복 제출 보호

## 변경사항과 작업 이유

wealth-real-estate-sale-controller.js에 처리 중 상태를 추가했다. 요청 시작 후 같은 화면에서 동일 매각을 연속 제출하는 것을 막고 실패와 성공 모두 finally에서 해제한다. 기존 입력·요청·후속 갱신 흐름을 유지했다.

## 확인 상태와 후속

부분 구현. 실제 화면/저장 동적 시험과 주식·보험·연금 제어기 추가 분리는 후속. 누적 증거는 [99단계](../../MODULARIZATION.md)에 기록한다.

## 디자인 기록

UI 배치·글꼴·아이콘·색상 디자인의 변경 없이 진행했다. CSS 이동은 기존 규칙 순서를 보존했다. 신규 PNG 목업은 작성하지 않았으며 실제 화면 검증은 PENDING이다.


## 원문 97.md

# 97 배당·손익 CSS 소유권 분리

## 변경사항과 작업 이유

투자/계좌/수익 CSS에서 배당/월별 일정 이후 규칙을 wealth-overrides-income-records.css로 이동했다. stylesheet 연결 순서 및 미리보기 허용 목록을 갱신하고 원문 비어 있지 않은 선언 행을 비교했다. 변경 스크립트와 캐시는 modules9로 갱신했다.

## 확인 상태와 후속

부분 구현. HTML 페이지·모달 분할과 PWA/테마 실제 화면은 후속. 누적 증거는 [99단계](../../MODULARIZATION.md)에 기록한다.

## 디자인 기록

UI 배치·글꼴·아이콘·색상 디자인의 변경 없이 진행했다. CSS 이동은 기존 규칙 순서를 보존했다. 신규 PNG 목업은 작성하지 않았으며 실제 화면 검증은 PENDING이다.


## 원문 98.md

# 98 캘린더 가족 범위 응답 보호

## 변경사항과 작업 이유

wealth-calendar.js의 금융 조회가 시작한 owner를 캡처하고 await 이후 순번뿐 아니라 owner 일치도 검사한다. 가족 전환 후 이전 금융 자료가 표시되는 경로를 줄였다. 기존 합성 Node 캘린더 테스트를 실행했다.

## 확인 상태와 후속

대상 회귀 완료. 차트·표·필터의 실제 성능과 브라우저 비교는 PENDING. 누적 증거는 [99단계](../../MODULARIZATION.md)에 기록한다.

## 디자인 기록

UI 배치·글꼴·아이콘·색상 디자인의 변경 없이 진행했다. CSS 이동은 기존 규칙 순서를 보존했다. 신규 PNG 목업은 작성하지 않았으며 실제 화면 검증은 PENDING이다.


## 원문 99.md

# 99 누적 검증 및 실제 남은 범위

85~98단계를 연속으로 처리했다. 각 단계의 실제 구현/시험 범위와 잔여 책임을 기록했으며 전체 계획을 모두 완료한 것으로 판정하지 않는다. 현재 앱 v2.2.1, 정적 리비전 2.2.1-modules9, 로컬 미커밋 후보다.

## 실제 검증

금융·조회 테스트는 WEALTH_ENV=test, PYTHONPATH의 저장소/tests 경로 및 기존 임시 데이터 fixture로 실행했다. 외부 소켓은 기존 tests/conftest.py가 차단한다.

- 최초 5개 대상 테스트에서 28 passed 및 18 subtests, 오래된 증권사 정적 검사 3건 실패를 확인했다. 현재 destination 서비스 및 공통 UI 소유자를 참조하도록 수정 후 33 passed 및 18 subtests.
- 범위 확장 후 147 passed 및 22 subtests. 추가로 마이너스통장 회귀의 예전 화면 소스 참조를 현재 payload/표시 소유자로 연결했다.
- 최종 12개 시험 파일: **185 passed, 29 subtests passed, 12.66초**.
- Python AST 18개, JavaScript 구문 4개, git diff --check PASS. 새 모듈의 전역 참조와 배당/계좌 CSS 분리 순서 검토 PASS.
- 대상 파일은 test_historical_fx_cache_write.py, test_portfolio_period_cache.py, test_portfolio_toss_cash_attribution.py, test_broker_realized_ipo_frontend.py, test_moneylog_calendar_frontend.py, test_ledger_document_save.py, test_automation_execution_state.py, test_toss_wts_confirmation.py, test_ipo_historical_import.py, test_stock_search_parser.py, test_overdraft_regression.py, test_foreign_realized_pnl_fx.py다.
- 전체 Chromium/실제 계좌·공급자/운영·성능 확인은 PENDING이다.

## 남은 작업

1. 시세 실패 시 대체 환율과 과거/원본/수동 환율의 저장 정책, 미확인 예수금 UI 및 실제 가족 합계.
2. 원장 쓰기·자동수집/마감·알림·IPO 확정 저장 및 인증 프로세스 수명의 추가 책임 분리.
3. 손익/배당·금융소득·주식·자산/보험/연금 컨트롤러 및 HTML/모달 구성, 차트·표·필터 성능.
4. 카드/부동산 요청의 사용자 재로그인과 실제 금융 저장 및 실패 복원, 412·750·1280px·세 테마 비교.
5. 사용자 요청 후 Git 통합과 릴리스 후보 판단, 이미지 게시·Oracle 운영 확인. OCR 200행 운영 검증과 AI 상담은 기존 보류 유지.

디자인 배치가 바뀌지 않아 신규 PNG는 작성하지 않았다. 추가 작업은 위 미해결 범위의 영향과 재현 근거를 기준으로 선정하며 이미 분리된 순수 함수를 파일 크기만으로 재분리하지 않는다.


## 원문 README.md

# 모듈화 단계별 기록

## M130~M144 데이터·계산·출력 정리

[개정 계획과 원본 번호 대응표](../planning-history/POST_M129_MODULARIZATION_PLAN.md), [실제 변경과 이유](../../MODULARIZATION.md). 코드 구현/정적 검사 완료, 사용자 동적 검증과 Git 통합은 대기다. 원본 금융 정책 과제는 M145~M159 후속 범위로 보존했다.

## 100~114단계 작업 기록

[100~114단계 검증](../../MODULARIZATION.md)과 [작업 전 계획](../MODULARIZATION_PLAN_100_114.md)을 참고한다.

- [100단계](../../MODULARIZATION.md)
- [101단계](../../MODULARIZATION.md)
- [102단계](../../MODULARIZATION.md)
- [103단계](../../MODULARIZATION.md)
- [104단계](../../MODULARIZATION.md)
- [105단계](../../MODULARIZATION.md)
- [106단계](../../MODULARIZATION.md)
- [107단계](../../MODULARIZATION.md)
- [108단계](../../MODULARIZATION.md)
- [109단계](../../MODULARIZATION.md)
- [110단계](../../MODULARIZATION.md)
- [111단계](../../MODULARIZATION.md)
- [112단계](../../MODULARIZATION.md)
- [113단계](../../MODULARIZATION.md)
- [114단계](../../MODULARIZATION.md)


대형 파일은 기능·용도별로 분할하고 변경 전후 모듈, 책임, 이유 및 검증을 단계별 문서에 기록한다. 디자인 변경 시 PNG 목업을 `docs/mockups/`에 보관하고 단계 기록에서 연결한다. 내부 구조 변경과 실제 화면 변경은 각각 확인 결과를 기록한다.

- [01 공통 화면과 기간 선택](../../MODULARIZATION.md)
- [02 매매일지와 환율](../../MODULARIZATION.md)
- [03 증권사 실현손익 가져오기](../../MODULARIZATION.md)
- [04 보유종목 동기화 범위](../../MODULARIZATION.md)
- [05 주식 화면 정렬](../../MODULARIZATION.md)
- [06 서비스 책임 분리](../../MODULARIZATION.md)
- [07 잔여 화면 공통 부품](../../MODULARIZATION.md)

01~12단계는 main에 통합했다. 13~39단계는 하나의 통합 후보로 관리하며 병합 결과는 Git 기록에서 확인한다. 단계별 문서에는 당시 작업 상태를 보존한다. 실제 운영 검증은 별도 기록을 확인한다.

- [08 대형 파일 책임 분리](../../MODULARIZATION.md)

- [09 시장 범위 보호와 환율 출처](../../MODULARIZATION.md)

- [10 공통 컬러 이모티콘](../../MODULARIZATION.md)

- [11 과거 환율 조회 책임 분리](../../MODULARIZATION.md)

- [12 체결 정밀도 경계 검토](../../MODULARIZATION.md)

- [13 증권사 재조회와 계좌 변경 상태 보호](../../MODULARIZATION.md)

- [14 KIS·토스 가져오기 상태 보호](../../MODULARIZATION.md)

- [15 증권사 저장 완료 상태](../../MODULARIZATION.md)

- [16 미리보기 취소와 재계산 상태](../../MODULARIZATION.md)

- [17 과거 환율 캐시 저장](../../MODULARIZATION.md)

- [18 가계부 OCR 검토 상태](../../MODULARIZATION.md)

- [19 매매일지 티켓 책임 분리](../../MODULARIZATION.md)

- [20 포트폴리오 계좌 집계 분리](../../MODULARIZATION.md)

- [21 종목 검색 공통 파싱](../../MODULARIZATION.md)

- [22 포트폴리오 보유종목 평가 분리](../../MODULARIZATION.md)

- [23 증권사 동기화 응답 처리 분리](../../MODULARIZATION.md)

- [24 투자 탭 선택 공통화](../../MODULARIZATION.md)

- [25 누적 변경 검증 및 다음 계획](../../MODULARIZATION.md)

- [26 종목 마스터 사전과 저장소 분리](../../MODULARIZATION.md)

- [27 포트폴리오 일별 손익과 자산 구성 집계 분리](../../MODULARIZATION.md)

- [28 증권사별 동기화 기능 분리](../../MODULARIZATION.md)

- [29 절세계좌 보유종목 화면 분리](../../MODULARIZATION.md)

- [30 누적 모듈화 검증과 대형 파일 후속 계획](../../MODULARIZATION.md)

- [31 대형 화면 보정 CSS 분리](../../MODULARIZATION.md)

- [32 공통 레이아웃 CSS 분리](../../MODULARIZATION.md)

- [33 IPO 원본 자료 병합 책임 분리](../../MODULARIZATION.md)

- [34 가계부 잔액 계산 및 복원 분리](../../MODULARIZATION.md)

- [35 시세 및 공식 배당 공급자 분리](../../MODULARIZATION.md)

- [36 토스 로그인 상태 및 배당·이자 화면 분리](../../MODULARIZATION.md)

- [37 매매일지 요약 및 자동화 실행 분리](../../MODULARIZATION.md)

- [38 공모주 과거 일정 및 금융소득 입력 화면 분리](../../MODULARIZATION.md)

- [39 누적 검증과 릴리스 후보 정리](../../MODULARIZATION.md)

- [40 누적 검증 기준](../../MODULARIZATION.md)

- [41 환율 출처와 캐시 갱신](../../MODULARIZATION.md)

- [42 토스 예수금 귀속](../../MODULARIZATION.md)

- [43 증권사 가져오기 행별 결과](../../MODULARIZATION.md)

- [44 가계부 문서 저장 분리](../../MODULARIZATION.md)

- [45 매매일지 후보 검증 분리](../../MODULARIZATION.md)

- [46 IPO 공급자 조회 분리](../../MODULARIZATION.md)

- [47 토스 로그인 경로와 오류 분리](../../MODULARIZATION.md)

- [48 시세 기간 수익률 계산 분리](../../MODULARIZATION.md)

- [49 서버 자산 유형 활용](../../MODULARIZATION.md)

- [50 실현손익과 배당 화면 분리](../../MODULARIZATION.md)

- [51 부동산 미리보기 계산 분리](../../MODULARIZATION.md)

- [52 스타일 책임과 로딩 순서](../../MODULARIZATION.md)

- [53 캘린더 시간대와 중복 조회](../../MODULARIZATION.md)

- [54 누적 검증 및 후속 범위](../../MODULARIZATION.md)

- [55 누적 회귀 기준과 작업 범위](../../MODULARIZATION.md)

- [56 환율 조회 출처 전달](../../MODULARIZATION.md)

- [57 예수금 확인 통화 구별](../../MODULARIZATION.md)

- [58 증권사 라우터 책임 분리](../../MODULARIZATION.md)

- [59 원장 파일 파싱과 저장 분리](../../MODULARIZATION.md)

- [60 매매일지 체결 상세 검증 분리](../../MODULARIZATION.md)

- [61 IPO 웹 액션과 일정 근거 분리](../../MODULARIZATION.md)

- [62 과거 IPO 후보 및 상장 증거 분리](../../MODULARIZATION.md)

- [63 토스 인증 메타데이터 I/O 분리](../../MODULARIZATION.md)

- [64 포트폴리오 캐시와 종목 시장 판별](../../MODULARIZATION.md)

- [65 실현손익·배당·이자 집계 분리](../../MODULARIZATION.md)

- [66 부동산 매도 및 가계부 카드 화면 분리](../../MODULARIZATION.md)

- [67 다이얼로그 CSS와 테마 소유권 분리](../../MODULARIZATION.md)

- [68 캘린더 월 날짜 계산 공통화](../../MODULARIZATION.md)

- [69 누적 검증 및 후속 범위](../../MODULARIZATION.md)

- [70 누적 검증 기준](../../MODULARIZATION.md)

- [71 과거 환율 캐시 검증](../../MODULARIZATION.md)

- [72 예수금 명시적 0원 보존](../../MODULARIZATION.md)

- [73 증권사 부분 완료 선택 상태](../../MODULARIZATION.md)

- [74 가계부 범위 변경과 기본값 보호](../../MODULARIZATION.md)

- [75 매매일지 배치 검증 부품화](../../MODULARIZATION.md)

- [76 자동 마감 알림 데이터 분리](../../MODULARIZATION.md)

- [77 IPO 일정 조회 범위 계산 분리](../../MODULARIZATION.md)

- [78 인증 시각 검증 분리](../../MODULARIZATION.md)

- [79 시세 수치 파싱과 기간 캐시 검증](../../MODULARIZATION.md)

- [80 금융수익 선택값 검증 공통 소유자](../../MODULARIZATION.md)

- [81 예적금과 대출 이자 계산 분리](../../MODULARIZATION.md)

- [82 은행·자산 계좌 스타일 책임 분리](../../MODULARIZATION.md)

- [83 캘린더 청약 응답 순서 보호](../../MODULARIZATION.md)

- [84 누적 확인과 미완료 범위](../../MODULARIZATION.md)

- [85 누적 회귀 실행](../../MODULARIZATION.md)

- [86 손상 환율 캐시 복구](../../MODULARIZATION.md)

- [87 환율 조회 날짜 검증](../../MODULARIZATION.md)

- [88 예수금 비정상 수치 차단](../../MODULARIZATION.md)

- [89 카드 결제 경합과 가져오기 회귀](../../MODULARIZATION.md)

- [90 원장 카드 집계 분리](../../MODULARIZATION.md)

- [91 자동화 실행 식별 분리](../../MODULARIZATION.md)

- [92 IPO 과거 일정 계획 분리](../../MODULARIZATION.md)

- [93 QR 확인 파일 검증 분리](../../MODULARIZATION.md)

- [94 종목 통화 근거 전달](../../MODULARIZATION.md)

- [95 금융수익 원장 회귀](../../MODULARIZATION.md)

- [96 부동산 매각 중복 제출 보호](../../MODULARIZATION.md)

- [97 배당·손익 CSS 소유권 분리](../../MODULARIZATION.md)

- [98 캘린더 가족 범위 응답 보호](../../MODULARIZATION.md)

- [99 누적 검증 및 실제 남은 범위](../../MODULARIZATION.md)

## M115~M129 — 리밸런싱 개선 이후

- [M115 — 업데이트 권한 오류 상태 분리](../../MODULARIZATION.md)
- [M116 — 업데이트 재연결 회귀 준비](../../MODULARIZATION.md)
- [M117 — 리밸런싱 화면 공통 부품 적용](../../MODULARIZATION.md)
- [M118 — 모의 계산과 제약 보존](../../MODULARIZATION.md)
- [M119 — 매매일지 읽기 요청 분리](../../MODULARIZATION.md)
- [M120 — 매매일지 동기화와 보류 검토 분리](../../MODULARIZATION.md)
- [M121 — 매매일지 편집·계획·삭제 분리](../../MODULARIZATION.md)
- [M122 — 실현손익 자산별 폼 분리](../../MODULARIZATION.md)
- [M123 — 배당 폼과 세금 미리보기 분리](../../MODULARIZATION.md)
- [M124 — 배당·실현손익 입력 환산 공통화](../../MODULARIZATION.md)
- [M125 — 대시보드 계좌 범위 모델 분리](../../MODULARIZATION.md)
- [M126 — 보유종목 계좌 선택 부품 분리](../../MODULARIZATION.md)
- [M127 — 시계열 원본 읽기·시뮬레이션 입력 분리](../../MODULARIZATION.md)
- [M128 — 공급자 중복 호환 파서 공통화](../../MODULARIZATION.md)
- [M129 — 최종 연결·문서·사용자 검증 준비](../../MODULARIZATION.md)

구현·정적 검증 완료, 사용자 동적 테스트·실계좌 확인·Git 통합은 대기다.
