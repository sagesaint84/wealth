# Wealth 현재 프로젝트 상태

## 개발 기준

- main: `8dd6963` — PR #492 병합 `9a2528f`와 결과 문서 포함.
- 앱 버전 2.2.2, 정적 리비전 `2.2.2-modules11`.
- M115~M129 구현·Commit·Push·Merge 완료. [구현/검증 기록](MODULARIZATION_115_129_IMPLEMENTATION.md).
- 사용자 일반 회귀 **369 PASS·하위 검사 144 PASS**, Chrome **68 PASS+재검증 10 PASS**. TestClient 의존성 경고 1건. 전체 pytest 결과를 뜻하지 않는다.
- 이번 브랜치 정리 후 로컬·원격은 main만 남는다. detached worktree는 독립 자료 확인 없이 삭제하지 않았다.

## 운영 확인과 남은 작업

PR #492 이미지 빌드 결과·최신 앱 설치·실계좌 화면 확인은 사용자 확인 대상이다. 에이전트가 성공을 조회하거나 운영 서버에 적용하지 않았다. 기존 PR의 운영 증거를 최신 앱 인수로 대체하지 않는다. Host updater 변경은 없다.

다음은 [M130~M144 계획](POST_M129_MODULARIZATION_PLAN.md)에 따라 운영 인수, 환율 출처/결측 계약, 리밸런싱 제약 표시, 남은 controller/집계 분리, 테스트 의존성 정합성을 진행한다. **현재는 계획 작성 완료이며 구현 전**이다.

- OCR 전체 후보·200행 검증: 보류. 재개/대량 저장 변경 시 검증 권장.
- AI 계좌 분석/상담: 보류. 새 기능으로 구현하지 않았다.
- 실제 계좌 규제·주문 가능 여부는 리밸런싱에서 자동 확정하지 않으며 실제 주문은 실행하지 않는다.

## 문서와 검증 정책

[문서 안내](README.md) · [문서 점검 목록](DOCUMENT_STATUS.md) · [로드맵](ROADMAP.md) · [다음 계획](NEXT_MODULARIZATION_PLAN.md).

제품 코드 변경 없이 문서 상태·안내만 정리했다. 추가 테스트/CI/이미지 빌드는 실행하지 않았다. 문서 통합은 사용자 승인 범위다. 이전 누적 상태는 [보존 이력](archive/planning-history/PROJECT_STATE.md)에 남겼다.

사용자가 보고한 증권 화면 지연은 [우선 점검 기록](SECURITIES_PERFORMANCE_REVIEW.md)에 정적 근거와 미측정 범위를 남겼다. 일반 모듈화보다 먼저 실제 병목을 확인한다. 계좌 표시 순서와 동기화 식별 조사도 같은 문서에 기록했다.
