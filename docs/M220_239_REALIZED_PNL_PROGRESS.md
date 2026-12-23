# M220~M239 실현손익 화면 모듈화 진행 기록

[계획](M220_239_MODULARIZATION_PLAN.md) · [프로젝트 상태](PROJECT_STATE.md)

## 변경

기존 화면 디자인과 API·금융 계산·저장 필드를 유지하는 내부 분리다.

- M220~M224 — 기능 컨트롤러의 공개 호출, 소득 조회 세대 검사, 기간·연도 옵션 연결을 확인했다. 기존 공통 조회와 기간 모듈을 유지했다.
- M225~M229 — `wealth-realized-pnl-model.js`로 주식·기간 선택과 전체·선택 요약 결정 책임을 이동했다. 기존 뷰가 요약·구형 차트·상세 표를 계속 표시하며 공통 시계열 연결을 유지한다.
- M230~M233 — `wealth-realized-pnl-form-controller.js`로 신규·수정 초기화, 종목 입력, 환율 응답 적용, 기존 부동산 폼 호출과 입력 이벤트를 이동했다. 날짜 변경 시 기존 날짜·통화 확인을 유지한다.
- M234~M235 — `wealth-realized-pnl-payload.js`로 저장 필드 구성을 이동했다. 검증, 공통 저장 잠금·피드백과 재조회 순서는 폼 컨트롤러에 유지했다.
- M236~M238 — 삭제·일괄 삭제·가져오기는 기존 공통 확인·가져오기 모듈을 사용한다. 기간·정렬·공개 상태는 기능 컨트롤러에 유지했다.
- M239 — index 스크립트 의존 순서와 테스트 번들 목록을 갱신하고 모델 계약 테스트를 추가했다.

## 검증

JS 구문 검사와 변경 파일 diff 공백 검사를 실행했다. 사용자가 변경 범위 pytest 33건 통과(3.57초)를 확인했다. 합성 데이터 Chromium 검사에서 실현손익 저장·삭제 경계 2건, 화면 폭 1건, 소득 차트·상세 겹침 검사 2건이 통과했다. 실제 운영 계좌와 사용자 수동 화면 확인은 수행하지 않았다. 운영 배포와 Git 통합은 수행하지 않았다.

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
python -m pytest -q tests/test_realized_pnl_model_contract.py tests/test_foreign_realized_pnl_frontend.py tests/test_broker_realized_date_canonicalization.py tests/test_money_log_month_navigation_frontend.py --tb=short -rs
```

## 추가 브라우저 검증

- `test_dialog_system_chrome.py`의 실현손익 저장·삭제 경계 2건 통과
- `test_realized_pnl_viewport.py` 1건 통과
- `test_income_chart_detail_overlap.py` 2건 통과
