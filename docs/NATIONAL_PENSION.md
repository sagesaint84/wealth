# NATIONAL PENSION


## 통합한 기술 기록

각 절은 원문 계약과 작성 당시 결과를 보존한다. 현재 적용 상태는 PROJECT_STATE, 남은 계획은 ROADMAP을 따른다. 과거 명령과 버전은 현재 서버와 대조한 뒤 사용한다.

## 원문 national-pension-analysis.md

# PR #143 국민연금 상세 분석 계약

v2.0.2: 국민연금 카드에서 분석 및 PDF·사진 검토로 직접 이동할 수 있다.
[오프라인 자료 가져오기 계약](NATIONAL_PENSION.md)을 참고한다. 문서의 공단 총액·고지액은
개인 부담액·공제 인정액·IRR 지출로 자동 변환하지 않으며 기존 분석 가정과 세율은 유지한다.

아래는 PR #143 구현 당시 기록이다. 당시 브랜치 codex/v2-wts-insurance-roi, 후속 작업 기준 HEAD
acfe0a7d397ace4d7f5cc645336942b07e2de10b.
사용자가 확인한 **기준 HEAD** 결과는 전체 pytest 3,596 passed / 5 skipped /
0 failed, subtests 798 passed, Chrome UI 30 passed 및 AMD64/ARM64 PR CI 성공이다.
당시 후속 구현은 코드·테스트·문서 작성과 정적 검토만 수행했으며 실행 검증하지 않았다.
당시 앱 버전은 2.0.1이고 변경 JS·신규 리소스만 2.0.1-r143.1 cache revision을 사용했다.
현재 PR #144 개발 소스는 v2.0.2다. 사용자 확인 Windows 전체 pytest 3,699 passed /
5 skipped / 0 failed / 5 warnings, 798 subtests passed 및 Python·JS 문법 PASS,
Actions run 38493482329 attempt #8의 native amd64/arm64 CI 성공을 기록한다.
실제 개인 문서·Oracle v2.0.2 운영 검증은 미실행이며 최신 범위는
[가져오기 문서](NATIONAL_PENSION.md)를 따른다. 기존 분석·Toss·money-input 기능은 유지한다.

## 저장과 하위 호환

기존 insurance_accounts 상품 내부에 선택 필드 national_pension_analysis를 둔다.
별도 금융 파일을 만들지 않는다. 기존 yearly_contributions의 year/deposit,
total_paid_amount, 월 연금액, 예상 수령액, 날짜, owner는 변경하지 않는다.

```json
{
  "national_pension_analysis": {
    "revision": 1,
    "membership_periods": [],
    "annual_details": [],
    "tax_years": [],
    "scenario": {}
  }
}
```

분석 필드가 없는 상품은 revision=0의 빈 분석으로 읽으며 읽기 migration은 없다.
일반 상품 편집은 이 메타데이터를 서버 최신값으로 보존한다.
분석 삭제는 빈 상태와 증가한 revision을 남겨 ABA 충돌을 방지한다.
원래 상품 삭제는 내부 메타데이터도 함께 삭제하는 기존 계약이다.

GET/PUT/DELETE /api/insurance-accounts/{id}/national-pension-analysis는
현재 로그인 username의 국민연금 상품만 대상으로 한다. PUT/DELETE는 revision과
expected_history를 함께 비교한다. 새 가입유형·세금 정보와 연도별 실제 납부 이력은
서로 다른 저장 action이다. 어느 쪽이 바뀌어도 분석 저장의 이전 이력 검사로 충돌을 거부한다.
같은 portfolio.json canonical RMW 잠금 안에서 검증·수정·atomic write를 수행한다.
파생 스냅샷이나 금융 updated_at을 갱신하지 않고 분석 필드만 변경한다.
POST /national-pension-analysis/calculate는 revision·이력 snapshot을 확인하되 저장하지 않는다.
분석 요청 중에는 닫기·ESC·별도 납부 이력 저장을 막아 전송 중 요청을 취소했다고
오인하지 않게 한다. 요청 완료 후 초안 취소·닫기는 정상 동작한다.

## 가입유형과 부담액

membership_periods의 year/start_month/end_month는 실제 확인한 기간이다.
membership_type: workplace(사업장), regional(지역), voluntary(임의),
continued(임의계속), unknown(미확인).
workplace_role: employee(근로자), sole_proprietor(개인사업장 사용자),
corporate_representative(법인 대표), unknown. 사업장이 아닌 유형의 역할은 미확인이다.
같은 해 유형 변경은 가능하지만 기간 중복·역전은 거부한다. 미입력 기간은 미확인이다.
가입유형은 납부액을 자동 분할하거나 수정하지 않는다.

annual_details는 연도별 agency_paid(공단 실제 보험료), personal_paid(본인 부담),
employer_paid(사용자/사업장 부담), unpaid, future_expected, deductible_amount,
paid_months, payment_date, source, verified를 저장한다.
금액 null은 미확인이고 0은 명시적으로 확인한 0원이다. 미래 예상액·공제 참고액은
과거 실제 지출이나 미래 cashflow에 자동 투입하지 않는다.

근로자의 회사 부담분을 개인 비용/공제액에 넣지 않는다. 개인사업장 사용자가
전체 보험료를 부담했을 가능성도 공제액 확정 근거가 아니다. 법인 대표의 법인
비용과 개인 공제는 구분한다. 역할·급여·보험료 액수만으로 어느 값도 추정하지 않는다.

## 세금 정보와 공식 근거

tax_years에는 year, income_type, gross_salary, business_revenue, business_income,
expenses, taxable_before, allowed_deduction, actual_tax_saving, saving_date,
source, verified를 저장한다. 사업소득금액의 결손은 음수 참고값으로 허용하며
이를 과세표준으로 자동 대체하지 않는다. 나머지 금액은 0 이상 또는 null이다.
출처는 agency / tax_return / user / estimate / unknown이고 기본은 unknown이다.
개인 입력의 확인 표시는 사용자 확인 선언이며 공식 자료를 자동 검증한 것은 아니다.

국민연금은 연금보험료 **소득공제**이며 IRP/연금저축 **세액공제**와 별개다.
확인한 taxable_before와 실제 allowed_deduction을 사용하는 경우에만
공제 전후 누진 산출세액 차이를 계산한다. 여러 구간을 넘어가는 공제도 구간별로 계산한다.
공제액은 과세표준까지만 적용하고 제한 여부를 보여 준다.
Decimal로 계산하고 결과는 0.01원 단위 반올림한 이론적 비교값이다.

공식 출처: [국세청 종합소득세 귀속연도별 세율표](https://t.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7667&mi=2227),
확인일 2026-10-13. 페이지에 명시된 2017, 2018~2020, 2021~2022,
2023~2025년 구간을 등록했다. 2026년은 별도 확인한 다음 공식 자료로 등록했다.
2013~2016년 및 2027년 이후는 미지원이다. 최신 표를 소급하거나 미래 연도로 연장하지 않는다.

2026년 공식 출처(확인일 2026-10-13):
- [국세청 2026년 중간예납추계액 안내 및 기본세율표](https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7675&mi=2232)
- [소득세법 제55조, 2026-07-01 시행 법령](https://law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1034035335)

2026년 귀속 기본세율은 과세표준 1,400만원/5,000만원/8,800만원/1억5,000만원/
3억원/5억원/10억원 경계에 따라 6/15/24/35/38/40/42/45%를 적용한다.
중간예납 안내의 기본세율만 사용하며 중간예납의 2배·절반 계산을 연간 소득공제
분석에 적용하지 않는다. 기존 연도별 세율과 구간별 누진 계산 방식은 유지한다.

근거 확인 보조: [국세청 2020년 귀속 근로자 연말정산 안내](https://b.nts.go.kr/comm/ntsFileDown.do?filePath=%2Fupload%2Fnts%2F02%2F0201%2F2020%EB%85%84_%EA%B7%80%EC%86%8D_%EA%B7%BC%EB%A1%9C%EC%9E%90%EC%9A%A9_%EC%97%B0%EB%A7%90%EC%A0%95%EC%82%B0_%EC%95%88%EB%82%B4%28%EA%B2%8C%EC%8B%9C%EC%9A%A9%29.pdf).
본인 납부액과 실제 인정 공제액은 별도 입력한다. 가입유형으로 공제 적격성을 판정하지 않는다.

allowed_deduction, 계산한 estimated_reduction, 신고 확인 actual_tax_saving은
각각 표시한다. 예상 감소분은 환급액이 아니다. 다른 공제·감면·최종 결정세액·
지방소득세는 계산하지 않으며 지방소득세를 단순히 10% 가산하지 않는다.
미확인·계산 추정 출처, 미확인 기준금액은 미산정이다.
2026년에도 추정 금액은 source=estimate로 기록하고 신고 확정값으로 취급하지 않는다.
source=tax_return 및 verified=true인 경우만 결과에 세금 신고 자료 확인값으로 표시한다.
다른 확인 입력값은 신고 확정 여부 미확인으로 구분한다. 입력 절세액도 동일한
신고 확인 조건을 충족한 경우에만 신고 확인 절세액으로 표시한다. 이 구분은 계산
응답의 표시 메타데이터이며 저장 구조나 IRR의 실제 절세액 포함 조건을 변경하지 않는다.
신고 확인 입력을 사용한 계산 결과도 예상 산출세액 감소분이며 확정 혜택·환급액이 아니다.

2026년 합성 테스트는 8개 구간의 세액, 각 경계 전후 1원, 여러 구간에 걸친 공제,
과세표준 한도, 0원 공제, 추정/신고 확인 입력 구분 및 2027년 미지원을 검증하도록 작성했다.
이번 세율 지원 변경에 대한 테스트·syntax·Node·Chrome·Docker 실행은 Codex가 수행하지 않았다.

## 현금흐름과 시나리오

원래 공단 월 연금액과 누적납입액은 참고 표시만 한다. 시뮬레이션 입력은 별도로
저장하며 기존 값을 덮어쓰지 않는다. 생년월일은 종료 나이 날짜를 정하는 사용자 가정이다.
기준일, 예상 개시일, 미래 납부 시작/종료일, 월 본인 보험료와 연간 증가율 또는
사용자 지정 납부 일정, 물가율, 연금액 기준, 물가연동 여부와 종료 나이를 모두 표시한다.
수령 종료일은 75/80/85/90/95세 생일 직전까지이며 추가 나이도 선택할 수 있다.
종료 나이는 사망 예측이 아니며 국민연금은 평생 지급되는 구조다.

미래 보험료는 입력한 시작일 명목 월액 × (1+연간 증가율)^(경과 개월/12)로
월별 생성한다. 사용자 일정 선택 시 그 일정이 우선이며 빈 일정은 명시적인 0원 가정이다.
납부 종료일은 가입일·연금 개시일·maturity_date로 추정하지 않는다.
각 나이 시나리오는 종료일까지의 지출·수령만 포함한다. 월 납부일의 말일은
해당 월 마지막 날짜로 조정하며 원래 시작일의 일자를 계속 기준으로 한다.

현재가치 월 연금액은 기준일~개시일 간 입력 물가율로 개시 시 명목금액으로 환산한다.
미래 명목 입력은 개시 시 명목값 그대로다. 이후 수령액 물가연동은 별도 선택이다.
실질 출력은 과거·미래 모든 흐름을 동일 기준일과 동일 입력 물가율로 조정한다.
물가율은 역사 실측 물가지수가 아니라 사용자 고정 가정이다.

연간 자료의 개인 지출은 검증 표시·출처가 있는 personal_paid만 사용한다.
payment_date 또는 사용자가 선택한 6월 30일/12월 31일 근사를 사용하며 근사 적용을 표시한다.
연간 총액에 입력한 대표일도 실제 납부 월수가 1개월로 확인된 경우를 제외하면 날짜 근사로 표시한다.
기준일 이후가 되는 근사 날짜는 과거로 간주하지 않는다. 과거 기록 완전성도 명시적으로 확인해야 한다.
공단 총액을 개인 지출로 사용하는 옵션은 기본 OFF이고 선택 시 **가정 시뮬레이션**으로 표시한다.
미확인 개인 지출을 공단 총액이나 회사 부담분으로 조용히 대체하지 않는다.

미래 보험료·수령 합계·미래 순흐름과 과거 포함 순흐름은 구분한다.
과거 불완전 시 전체 순흐름·원금 회수·IRR은 미산정이다.
회수 시점은 같은 날짜의 흐름을 합산한 누적 흐름의 첫 회수 날짜이며 할인 회수가 아니다.

## IRR 수치 계약과 제한

날짜별 동일일 흐름을 합산한 XIRR이다. ACT/365.2425를 사용하고 지출은 음수,
수령은 양수다. log(1+r) 구간 [-30,30]에서 bisection을 최대 256회 수행한다.
구간 폭 ≤1e-10와 스케일 조정된 상대 NPV 잔차 ≤1e-10를 함께 만족해야 반환한다.
계수 절댓값도 log 영역에서 정규화하여 극단적인 금액 비율의 underflow를 피한다.
단일 cashflow 금액은 절댓값 1e100까지, 목록은 5000개까지 허용한다.
정확히 합계가 0인 혼합 흐름은 0% 해를 반환한다.

이 엔진은 날짜순 부호 변경이 한 번인 유일해 흐름만 자동 산정한다.
부호가 여러 번 바뀌면 **복수 해 가능성 미배제**로 미산정한다. 모든 해를 열거하거나
일부 해를 임의 선택하는 엔진은 이번 구현에 포함하지 않았다. 같은 날짜만 있거나
지출/수령 한쪽만 있는 경우, 범위 밖 해, 수렴 실패는 명시적 상태이며 임의 0%가 아니다.

기본은 세전 수령 IRR이다. 선택 시 신고에서 확인한 actual_tax_saving과 확인일만
별도 현금흐름으로 더한다. 계산한 예상 감소분이나 미래 절세액을 자동 넣지 않는다.
입력한 신고 확인 혜택에 한정된 시나리오이며 미입력 연도 혜택을 추정하지 않는다.
절세액 추가로 부호가 여러 번 바뀌면 그 시나리오는 미산정일 수 있다.
수령 세후 IRR은 세법/사용자 가정을 충분히 등록하지 않아 미지원이다.

## HOME 보험 부분 집계

소유자 필터 후 유효한 일시금/해약환급금 입력액과 양수 누적납입액을 가진
상품만 합계한다. 국민연금·IRP·월지급 연금과 근거 누락·불일치는 제외한다.
상품별 수익률 평균 대신 (대상 예상액 합계 - 대상 납입액 합계)/대상 납입액 합계를 사용한다.
대상 수/전체 수와 일부 상품 기준 여부를 화면에 표시한다. 대상이 없으면 —,
정확한 0%는 0.00%다. 이 지표는 IRR·연환산·확정 수익률이 아니며 원래
보험 평가액·비중·순자산·안전자산·금융 데이터는 그대로다.

## 사용자 수동 검증 순서

1. 실제 데이터 없이 합성 복사본에서 신규 서비스·API·Chrome 테스트와 기존 회귀를 실행한다.
2. 같은 해 근로자 1~4월/개인사업장 사용자 5~12월을 저장하고 중복 4~5월을 거부하는지 확인한다.
3. null·0원·본인·사업장 부담액을 각각 저장하고 기존 year/deposit/누적액이 그대로인지 확인한다.
4. 세율 경계를 넘는 공제와 미지원 연도, 원가 초과 공제 제한·실제 신고액 분리 표시를 확인한다.
5. 명목/현재가치·물가연동·날짜 근사·공단 총액 가정·기록 완전성 각각을 바꿔 계산 사유를 확인한다.
6. 세전/절세 반영/세후 미지원과 복수 해 가능성 상태를 구분해 확인한다.
7. 저장·취소·삭제·409 후 초안 유지·재조회와 1280/390/320 및 purple/white/OLED를 확인한다.
8. Toss 2행 UI, 국민연금 기존 이력·노란우산·HOME 총액·비중 및 전체 pytest를 재검증한다.

이 문서의 테스트는 아직 실행하지 않았다. 실제 공단 문서·이미지·세션·운영 데이터는 사용하지 않았다.


## 원문 national-pension-import.md

# 국민연금 자료 가져오기 — v2.0.2

기준 main fe0af51640c60ac6919a71186093040b6a8c5b88, 개발 HEAD 1fe0c9dc8dfa894b1c0c6d83799bd498e4ef307a. 2026-10-14 기준 PR #144는 Draft/main 반영 전이다.

사용자 확인 Windows 전체 pytest 3,699 passed / 5 skipped / 0 failed / 5 warnings,
798 subtests passed 및 Python·JavaScript 문법 PASS. [Actions run 38493482329, attempt #8](https://github.com/sagesaint84/wealth/actions/runs/38493482329/attempts/8)
Success에서 native amd64/arm64 Docker 빌드, network-disabled Chromium, Poppler/Tesseract
kor/eng/osd, 합성 한국어 PNG·스캔 PDF OCR과 production document worker smoke가 성공했다.
실제 개인 국민연금 문서는 사용하지 않았다. Codex의 이번 문서 정리는 실행 검증을 하지 않았다.

## 오프라인 처리

상품 소유권 확인 후 raw 본문을 10MB까지 읽고 PDF/PNG/JPEG magic과 MIME을 대조한다.
암호화 PDF, 8페이지 초과 PDF, 1,600만 픽셀 초과 이미지는 거부한다.
Poppler pdfinfo/pdftotext의 layout 추출을 우선하며 글자가 부족한 페이지는 최대 3,200px로
래스터화하여 Tesseract kor+eng로 인식한다. EXIF·OSD 회전·명암 보정과 PSM 6 줄 인식을 사용한다.
심한 기울기·원근 왜곡은 자동 복원을 보장하지 않는다.

Docker에 Debian Bookworm poppler-utils, tesseract-ocr 및 kor/eng/osd 자료,
Pillow 12.3.0을 설치한다. amd64/arm64 배포판 패키지를 사용하고 외부 OCR·런타임 다운로드는 없다.
두 아키텍처의 네이티브 CI 빌드와 합성 OCR 실행은 성공했다. 이미지 용량 증가량은 측정하지 않았다.
설치 근거: [Tesseract 공식 설치·언어 자료 안내](https://tesseract-ocr.github.io/tessdoc/Installation.html),
[Pillow 12.3.0 배포·Python 및 플랫폼 정보](https://pypi.org/project/Pillow/12.3.0/).
worker 동시 2개, Linux 주소공간 512MiB·CPU 60초·파일 20MiB, 전체 75초와 개별 도구 timeout을 적용한다.
Oracle 소형 인스턴스에서 OCR CPU·메모리 압박과 지연 가능성을 운영 전 확인해야 한다.
0700 임시 폴더/0600 파일은 완료·실패 후 정리한다. stdout은 허용 필드 JSON만,
stderr는 버리고 원문·개인정보는 로그에 남기지 않는다. 도구 부재/손상/timeout은 수동 입력 안내로 처리한다.

## 문서 의미와 지원 범위

가입내역조회: 명시적 라벨의 숫자·날짜·기간·가입종별을 추출한다. 사업장이라는 이유로
근로자·사업주·법인 대표를 판정하지 않으며 personal_paid=null, workplace_role=unknown이다.
기간별 실제납부·미납·기준소득월액·월수를 별도 보관한다. 여러 해 총액은 연도 배분 확인 필요다.
명시적인 연도별 실제 납부액 행만 yearly_contributions 후보이며 기간 총액을 균등 배분하지 않는다.

납부확인서: 귀속연도, 월별 사업장 고지금액/지역 납부금액, 연간 합계를 구별한다.
월별 합계 불일치 및 중복 월은 저장을 거부한다. 추가 보험료는 별도 참고 금액이다.
검토한 기간 합계와 공단 총액이 다른 경우 누락 기간·추납 확인 경고를 표시한다.
고지액을 실제 납부액·본인 부담액·공제 인정액으로 승격하지 않으며 월 합계도 연도 이력에 자동 넣지 않는다.

인식은 명시적 라벨과 확인 가능한 행 의미에 한정된다. 열 제목 없는 표, 줄이 분리된 표,
다른 발급 양식과 OCR 숫자 오인은 완전 추출을 보장하지 않는다. 모든 OCR 값은 확인 필요다.
문서 종류 불확실 시 종류 선택 후 다시 분석하며 인식 실패 부분을 0원으로 채우지 않는다.
성명·사업장 명칭·발급번호·원문 문장은 반환·저장하지 않는다.

## 저장과 보존

POST `/api/insurance-accounts/{id}/national-pension-import/preview`: 추출만 수행.
POST `/apply`: 승인한 fields/periods/monthly/annual과 expected snapshot을 받아 portfolio RMW 안에서 저장.
이력·분석 revision·관련 금액 변경 시 409, 검토 초안 유지. 읽기와 파일 선택만으로 저장하지 않는다.

선택 메타데이터 national_pension_import: document_type, 허용 fields, periods, monthly,
파일 SHA256 fingerprint, revision. 기간별 부담금은 본인 미확인으로 유지한다.
기존 미선택 메타데이터를 보존하며 동일 기간·월·연도는 교체하고 중복 합산하지 않는다.
확인서의 연간 합계는 해당 가져오기 자료의 참고값이다. 연간 합계와 월별 행을 함께
선택하면 선택 월별 합계와 일치해야 한다. 서로 다른 해의 이전 월별 기록을 합산하여
최신 확인서 합계와 다시 비교하지 않는다.
annual은 선택한 연도만 교체한다. total_paid_amount/monthly_payout은 해당 필드 승인 시에만 변경한다.
monthly_premium/maturity_date/expected_amount/converted_total_asset/분석·IRR 가정은 자동 수정하지 않는다.
월 연금액 승인으로 예상총액을 재환산하지 않는다. 기존 평가·집계식은 유지한다.
기존 상품 편집도 import metadata를 보존한다. 분석 reset은 가져오기 자료나 실제 이력을 지우지 않는다.

## 화면과 검증

CI smoke는 합성 문구의 한국어 인식, Poppler 변환, 실제 worker의 허용 필드 추출·ISO 날짜 JSON·
사람 검토 필요 상태를 확인한다. 실제 사용자 자료의 preview/apply를 실행한 검증은 아니다.
양식별 인식률, 개인정보 문서 처리 정확성, Oracle ARM64의 CPU/메모리·지연·이미지 크기는
미검증이다. v2.0.2 운영 검증·배포는 미실행이며 사용자 보고 기준 운영 v2.0.1 유지다.

카드 이력/분석/가져오기는 기존 단일 dialog를 사용한다. 상품 편집 초안이 있으면 분석 이동을 막는다.
미등록 상품 API 요청은 없다. 미저장 이력·분석이 있으면 가져오기 적용을 막는다.
요청 중 닫기·다른 저장을 막고 실패·충돌 시 초안을 유지한다. 저장 후 원본 재조회와 비교한다.
세금은 다섯 번째 자산 탭의 독립 패널이며 국민연금·노란우산 소득공제와 연금저축·IRP 세액공제,
ISA를 구분한다. 새로운 세금 계산식은 없다.

합성 텍스트/PDF/OCR 및 사용자별 임시 portfolio로 인식·합계·부분 선택·재가져오기·충돌을 검증한다.
320/390/1280, Purple/White/OLED에서 진입·키보드·취소·다섯 탭 복원·overflow 및 기존 Toss 2행을 재검증한다.
Linux 전체 timeout은 전용 worker 프로세스 그룹을 종료한다. Windows는 PID 종료만 지원하므로
진행 중 native decoder 자식의 즉시 회수 보장은 Linux 전용이다. Windows는 합성 mock 테스트를 사용한다.


## 원문 national-pension-yearly-history.md

# 국민연금 연도별 실제 납부 이력

기존 v2.0.1 납부 이력 구현은 PR #143 기준 HEAD acfe0a7에서 사용자 확인 전체
pytest 3,596 passed / 5 skipped / 0 failed, subtests 798 passed, Chrome UI 30 passed
및 AMD64/ARM64 CI 성공을 기록했다. 당시 [후속 상세 분석](NATIONAL_PENSION.md)은
별도 미커밋 구현·검증 전 상태였다. 현재 v2.0.2 PR #144에서는 사용자 확인 Windows
전체 pytest 3,699 passed / 5 skipped / 0 failed / 5 warnings, 798 subtests passed,
Python·JS 문법 PASS와 Actions run 38493482329 attempt #8 native amd64/arm64 CI 성공을
기록한다. PR은 2026-10-14 기준 Draft/main 반영 전이며 v2.0.2 운영 검증·배포는 미실행이다.
종합 자산 탭의 표시 이름은 연금·보험이다. category key와 count는 유지한다.

국민연금 카드의 연도별 실제 납부 이력을 펼쳐 납부 이력 편집을 연다.
국민연금공단에서 확인한 연도와 실제 연간 보험료를 추가·수정·삭제하고
명시적으로 저장한다. 최초 연도와 당해연도도 확인한 부분 납부액 그대로 입력한다.
빈 연도를 과거 납부로 추정하거나 월 보험료로 소급 생성하지 않는다.

portfolio.json의 해당 insurance_accounts 항목 내부 yearly_contributions를
재사용한다. 각 항목은 year(4자리 문자열)와 deposit(실제 납부액)이다.
국민연금 제도 시작 연도인 1988년부터 당해연도까지 허용하며 중복 연도,
누락 금액, 음수, NaN/Infinity는 거부한다. 명시적 0원은 납부 없음이며,
기록이 없는 연도는 미확인이다. 미확인 안내 행은 화면에만 존재하고 저장하지 않는다.

전용 PUT /api/insurance-accounts/{id}/yearly-contributions는 현재 로그인한
사용자의 국민연금 상품만 변경한다. portfolio.json의 canonical RMW 잠금
안에서 이력만 교체한다. expected_history가 이전 저장값과 다르면 409로
거부하여 다른 편집을 덮어쓰지 않는다. 일반 상품 수정에서 이력 필드를
생략하면 기존 이력을 보존하고, 명시적으로 보내면 국민연금에만 검증한다.

누적납입액과 이력 합계가 다르면 차이를 안내한다. 어느 쪽도 자동 덮어쓰지
않으며 total_paid_amount, 월 연금액, 예상 수령액, 환산액, owner와 날짜는
이력 전용 저장으로 변경하지 않는다. maturity_date는 연금 개시 예정일일
수 있으며 보험료 납부 종료일로 해석하거나 미래 이력을 생성하지 않는다.

노란우산 기록·소득공제 한도·절세 계산은 그대로다. 국민연금 이력에는
is_deductible, 절세율 또는 노란우산 세금 계산을 적용하지 않는다.
기준 HEAD의 이력 기능에는 IRR·미래 납입 계산기가 없었다. 후속 분석은
별도 선택 메타데이터와 표시용 현금흐름으로 제공하며 기존 실제 납부 이력·
금융 금액·Toss 2행 UI를 유지한다.

기존 기준 HEAD 검증 기록과 현재 v2.0.2 검증 결과는 위에서 구분한다.
합성 검증에 실제 데이터·인증정보·운영 서버를 사용하지 않았다.
