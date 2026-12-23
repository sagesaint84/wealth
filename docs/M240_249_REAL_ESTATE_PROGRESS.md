# M240~M249 부동산 모듈화 진행 기록

[계획](M240_249_REAL_ESTATE_PLAN.md) · [프로젝트 상태](PROJECT_STATE.md)

## 구현

- M240~M241 — 기능 컨트롤러의 공개 함수와 보유·매도 갱신 경계를 유지했다.
- M242~M244 — `wealth-real-estate-screen-model.js`로 소유자 지분, 평가액·보증금·대출·매도손익 집계와 탭 선택을 이동했다.
- M245 — `wealth-real-estate-card-renderer.js`로 보유·매도 카드 표시를 이동했다. 기존 뷰를 재사용한다.
- M246 — `wealth-real-estate-form-controller.js`와 폼 이벤트 모듈로 공동명의 입력·지분 표시를 분리했다.
- M247 — `wealth-real-estate-market-controller.js`로 KB 조회를 분리하고 입력 변경·대화상자 닫힘 뒤 오래된 응답을 무시한다.
- M248 — `wealth-real-estate-form-payload.js`로 저장 값 구성을 분리했다. 기존 공통 저장·삭제와 매도 컨트롤러를 유지한다.
- M249 — 스크립트 순서와 테스트 번들을 갱신했다. 지분·대출·매도 집계, 폼 요청 구성, 시세 응답 경합 계약을 검사했다.

## 검증

JS 구문 검사와 diff 공백 검사를 수행했다. 변경 범위 pytest 9건, Chromium 대화상자 검사 2건, 추가 부동산 계약 검사 3건이 통과했다. 추가 검사에는 앞서 실행한 집계 검사 1건이 포함된다. 브라우저 검사는 합성 데이터 기준이다. 전체 회귀 검사와 운영 계좌 검증은 수행하지 않았다.
