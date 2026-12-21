# Wealth 현재 프로젝트 상태

최근 사용자 재검증은 일반 133 PASS·21 subtests PASS, Chrome 20 PASS·5 FAIL이다. 색상 alpha 검사와 범례 키보드 활성화를 보완했고 키보드 재검증 2건은 PASS다. 상세 내용은 [검증 기록](MODULARIZATION_130_144_RETEST.md)에 정리했다.

## 개발 기준

- 기준 main: `d74e9ff` — PR #493 문서 정리 병합 포함.
- 앱 버전 2.2.2. 작업 후보 정적 리비전 `2.2.2-dataflow2` (운영 설치 확인 전).
- M115~M129 구현·Commit·Push·Merge 완료. [구현/검증 기록](MODULARIZATION_115_129_IMPLEMENTATION.md).
- 사용자 일반 회귀 **369 PASS·하위 검사 144 PASS**, Chrome **68 PASS+재검증 10 PASS**. TestClient 의존성 경고 1건. 전체 pytest 결과를 뜻하지 않는다.
- 현재 `codex/securities-render-performance`에서 증권 성능 수정과 M130~M144 데이터·계산·출력 모듈화를 구현해 사용자 검증 대기다. 이전 미커밋 수정·detached worktree와 다른 작업은 보존했다.

## 운영 확인과 남은 작업

PR #492 이미지 빌드 결과·최신 앱 설치·실계좌 화면 확인은 사용자 확인 대상이다. 에이전트가 성공을 조회하거나 운영 서버에 적용하지 않았다. 기존 PR의 운영 증거를 최신 앱 인수로 대체하지 않는다. Host updater 변경은 없다.

사용자 요청에 따라 [M130~M144 계획](POST_M129_MODULARIZATION_PLAN.md)을 데이터·계산·출력 의존관계 정리로 재편해 구현했다. [구현 기록](MODULARIZATION_130_144_IMPLEMENTATION.md). 원본 금융 정책/추가 분리 과제는 대응표의 M145~M159로 보존했으며 이번에 구현했다고 표시하지 않는다.

선행 [증권 화면 성능 개선](SECURITIES_PERFORMANCE_REVIEW.md)과 현재 모듈화는 코드 반영/테스트 작성까지 진행했다. JS 구문·Python AST·의존 JSON·diff 공백 검사는 통과했다. 사용자 동적 테스트와 실제 체감 성능은 PENDING이다. Commit·Push·Merge, CI·이미지 빌드·운영 배포는 하지 않았다. 위 M115~M129의 과거 PASS를 이번 변경의 검증 결과로 재사용하지 않는다.

1차 사용자 검증: 일반 **23 FAIL/110 PASS/21 subtests PASS**, Chrome **13 FAIL/12 PASS/경고 2건**. [원인 분류와 수정](MODULARIZATION_130_144_RETEST.md)을 반영했고 `2.2.2-dataflow2` 후보로 재검증 대기다. main 소스 비교와 baseline 테스트 실행을 혼동하지 않으며 신규 제품 회귀 0건으로 확정하지 않는다.

- OCR 전체 후보·200행 검증: 보류. 재개/대량 저장 변경 시 검증 권장.
- AI 계좌 분석/상담: 보류. 새 기능으로 구현하지 않았다.
- 실제 계좌 규제·주문 가능 여부는 리밸런싱에서 자동 확정하지 않으며 실제 주문은 실행하지 않는다.

## 문서와 검증 정책

[문서 안내](README.md) · [문서 점검 목록](DOCUMENT_STATUS.md) · [로드맵](ROADMAP.md) · [다음 계획](NEXT_MODULARIZATION_PLAN.md).

직전 PR #493은 제품 코드 변경 없이 문서 상태·안내만 정리했고 CI·이미지 빌드를 요청하지 않았다. 현재 성능 수정은 별도 작업 브랜치에서 사용자 동적 검증 대기다. 이전 누적 상태는 [보존 이력](archive/planning-history/PROJECT_STATE.md)에 남겼다.

사용자가 보고한 증권 화면 지연은 [우선 점검 기록](SECURITIES_PERFORMANCE_REVIEW.md)에 정적 근거와 미측정 범위를 남겼다. 일반 모듈화보다 먼저 실제 병목을 확인한다. 계좌 표시 순서와 동기화 식별 조사도 같은 문서에 기록했다.

M130~M144 사용자 검증은 일반 133 PASS·21 subtests PASS, Chrome 20 PASS·5 FAIL 이후 색상 7 PASS·1 FAIL, 최종 키보드 2 PASS 순으로 진행했다. 실패 항목은 후속 실행에서 통과했다. 전체 Chrome 묶음의 최종 일괄 실행과 운영 체감 성능 측정은 별도 미검증이다. 상세 근거는 MODULARIZATION_130_144_RETEST.md에 있다.
