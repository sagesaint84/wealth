# 다음 모듈화 진행 안내

현재 실행할 계획은 **[M130~M144](POST_M129_MODULARIZATION_PLAN.md)**다. 이 문서는 진입점이며 단계 내용을 중복 관리하지 않는다.

- M115~M129: 구현·관련 사용자 검증·main 병합 완료. [결과](MODULARIZATION_115_129_IMPLEMENTATION.md).
- M130~M144: 데이터 갱신·계산·출력 경계와 공통 snapshot/렌더 대기열을 구현했다. [변경 이유와 파일별 기록](MODULARIZATION_130_144_IMPLEMENTATION.md). 사용자 동적 테스트·성능 실측·Git 통합은 아직 진행 전이다.
- 원본 M130~M144: 삭제하지 않고 현재 계획의 대응표에 M145~M159 후속 범위로 보존했다. 금융 정책 과제를 이번 작업에서 완료로 간주하지 않는다.

실제 공통 부품을 재사용하며 긴 파일은 기능/용도 경계로 분리한다. Pretendard·Tossface를 유지하고 디자인 변경은 실제 view/CSS 기반 PNG를 남긴다. 동적 테스트는 최종 PowerShell 묶음으로 사용자에게 안내한다.

문서-only 작업에 CI나 이미지 빌드를 별도 요청하지 않는다. [현재 상태](PROJECT_STATE.md), [로드맵](ROADMAP.md), [문서 점검](DOCUMENT_STATUS.md)을 함께 확인한다. 이전 장문의 계획은 [보존 이력](archive/planning-history/NEXT_MODULARIZATION_PLAN.md)이다.
