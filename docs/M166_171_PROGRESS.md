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
