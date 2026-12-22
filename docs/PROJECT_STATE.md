# Wealth 현재 프로젝트 상태

[다음 계획](NEXT_MODULARIZATION_PLAN.md) · [로드맵](ROADMAP.md) · [이전 상태](archive/planning-history/PROJECT_STATE.md)

## main 기준

- PR #512, SHA `b6cd303`에 M166~M171 가계부 조회·저장·반복 거래·가져오기 분리를 병합했다.
- 관련 pytest 250건 통과. 초기 Chrome 8건 실패는 공통 기간 선택으로 숨겨진 구형 버튼을 참조한 검사 수정 후 재검증했다.
- [Docker 빌드·게시](https://github.com/sagesaint84/wealth/actions/runs/50985463482) 성공. Oracle 설치 SHA와 운영 화면은 사용자 확인 전이다.
- [M166~M171 구현 기록](M166_171_PROGRESS.md) · [M160~M165 구현 기록](M160_165_PROGRESS.md)

## 다음 순서

1. 운영 서버 업데이트는 사용자가 직접 진행한다.
2. [M172~M177 구현](M172_177_PROGRESS.md)을 완료했다. 정적 검사 48건과 Chrome 검사 35건이 통과했다.
3. [M178~M183 구현](M178_183_PROGRESS.md)을 완료했다. 정적 검사 37건과 Chrome 검사 7건이 통과했다.

## 보류

매매일지 지연 재발 시 성능을 검토한다. OCR 대량 저장과 AI 계좌 상담은 보류한다.
