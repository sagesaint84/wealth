# Wealth 현재 프로젝트 상태

[현재 다음 계획](NEXT_MODULARIZATION_PLAN.md) · [완료된 M130~M144 계획](archive/planning-history/POST_M129_MODULARIZATION_PLAN.md) · [이전 프로젝트 상태](archive/planning-history/PROJECT_STATE.md)

## 기준

- 개발 버전 2.2.3. main PR #500까지 보유종목·리밸런싱 계좌 연동과 매매일지 비중 표시를 통합했다. PR #499·#500 관련 사용자 검사 각 36건 통과.
- 2.2.3 버전·화면 계약 사용자 재검증 27건 및 하위 검사 21건 통과.
- [화면 배치 및 검증 기록](HOLDINGS_JOURNAL_LAYOUT.md). 2.2.3 이미지 게시와 운영 설치는 아직 확인되지 않았다.
- 병합된 codex 브랜치 6개를 정리했다. 기존 detached worktree는 보존했다.

- 앱 버전 2.2.2. main의 PR #494에서 M130~M144 데이터·계산·출력 분리를 병합했다.
- 사용자가 이미지 빌드 성공과 운영 화면 멈춤 해소를 확인했다. 성능 수치는 미측정이다.
- 일반 회귀 133 PASS·21 하위 검사 PASS. Chrome은 최초 20 PASS·5 FAIL 이후 색상 7 PASS·1 FAIL, 키보드 재검증 2 PASS였다. 전체 Chrome 최종 일괄 실행 결과는 확인되지 않았다.
- [검증 기록](MODULARIZATION_130_144_RETEST.md) · [구현 기록](MODULARIZATION_130_144_IMPLEMENTATION.md)

## 현재 작업

M160~M165 버킷 편집, 범례, 계좌 분류와 기간 선택 모듈 분리를 구현했다. 관련 회귀 검사 33건과 색상 검사 8건이 통과했다. [진행 기록](M160_165_PROGRESS.md)을 참고한다. 운영 반영은 확인 전이다.

[공통 기간 선택](SHARED_PERIOD_HEADER.md)을 로컬에 구현했다. 화면 전환 및 기간 계약 검사 17건이 통과했다. 운영 반영은 확인 전이다.

PR #507의 M146~M159 변경을 main에 병합했다. 통합 검사 103건과 하위 검사 21건이 통과했고 Docker 이미지 빌드·게시가 성공했다. [구현과 검증 기록](M146_159_PROGRESS.md)을 참고한다.

PR #505 화면 문구 반영과 매매일지 50건 단위 표시의 체감 개선은 사용자 확인을 마쳤다.

## 다음 순서

1. 운영 설치 SHA와 PR #507 포함 여부 확인
2. 실제 계좌 리밸런싱과 배당·실현손익 화면 확인
3. 결과 기록 후 새 요구사항에 따라 [다음 계획](NEXT_MODULARIZATION_PLAN.md) 갱신

[로드맵](ROADMAP.md) · [문서 안내](README.md) · [문서 상태](DOCUMENT_STATUS.md)
