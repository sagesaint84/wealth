# 다음 모듈화 진행 안내

현재 실행할 계획은 **[M130~M144](POST_M129_MODULARIZATION_PLAN.md)**다. 이 문서는 진입점이며 단계 내용을 중복 관리하지 않는다.

- M115~M129: 구현·관련 사용자 검증·main 병합 완료. [결과](MODULARIZATION_115_129_IMPLEMENTATION.md).
- M130: 사용자 운영 인수 결과 반영. 확인 전 운영 성공을 주장하지 않는다.
- M131~M135: 환율 계약·두 income 폼/집계 적용·리밸런싱 제약과 상태 무효화.
- M136~M141: 배당 source·실현손익/배당 controller·저장·집계·투자 화면 책임 분리.
- M142~M144: 자산/테스트 로더·fixture 정합성과 최종 사용자 검증/승인된 통합.

실제 공통 부품을 재사용하며 긴 파일은 기능/용도 경계로 분리한다. Pretendard·Tossface를 유지하고 디자인 변경은 실제 view/CSS 기반 PNG를 남긴다. 동적 테스트는 최종 PowerShell 묶음으로 사용자에게 안내한다.

문서-only 작업에 CI나 이미지 빌드를 별도 요청하지 않는다. [현재 상태](PROJECT_STATE.md), [로드맵](ROADMAP.md), [문서 점검](DOCUMENT_STATUS.md)을 함께 확인한다. 이전 장문의 계획은 [보존 이력](archive/planning-history/NEXT_MODULARIZATION_PLAN.md)이다.
