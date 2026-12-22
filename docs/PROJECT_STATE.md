# Wealth 현재 프로젝트 상태

[다음 계획](NEXT_MODULARIZATION_PLAN.md) · [로드맵](ROADMAP.md) · [이전 상태](archive/planning-history/PROJECT_STATE.md)

## main 기준

- [PR #514](https://github.com/sagesaint84/wealth/pull/514), SHA 132a2d9에 M178~M183 금융소득 시나리오 분리와 리밸런싱 계좌 배지를 병합했다.
- 정적 검사 37건·하위 검사 11건, Chrome 금융소득 7건과 리밸런싱 9건 통과.
- [main 빌드 실행](https://github.com/sagesaint84/wealth/actions/runs/50990152806)은 성공했다. Oracle 설치 SHA와 운영 화면은 사용자 확인 대상이다.

## 병합 대기

[M184~M189](M184_189_PROGRESS.md) 배당 세후 표시 책임 분리 구현 완료. 정적 검사 43건, Chrome 검사 8건과 JS 구문 검사가 통과했다.

## 보류

매매일지 지연 재발 시 성능을 검토한다. OCR 대량 저장과 AI 계좌 상담은 보류한다. 운영 업데이트는 사용자 담당이다.
