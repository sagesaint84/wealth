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

주식기록과 순자산 기록의 날짜 기준을 한국시간 공통 모듈로 통일했다. 사용자 재검증에서 76건과 하위 검사 11건이 통과했다. [원인과 검증 기록](STOCK_NETWORTH_SNAPSHOT_DATE.md)을 참고한다. 운영 기록 확인은 대기 중이다.

공통 날짜 선택기를 주요지수에도 적용하고 사용자 지정 기간 조회와 리밸런싱 납입금 읽기 표시를 추가했다. 사용자 회귀 87건이 통과했다. [설계·목업·검증 기록](SHARED_DATE_SCOPE.md)을 참고한다. 실제 운영 화면 확인은 대기 중이다.

당일 기본값과 기간 버튼은 [변경 기록](DAILY_PERIODS_POST_M144.md)을 참고한다. 화면 배치 및 계좌 연동은 main에 반영했다.

## 다음 순서

[M146~M159 진행 기록](M146_159_PROGRESS.md)에 구현 범위와 통합 검사 103건, 하위 검사 21건 통과를 기록했다. 운영 적용과 실계좌 확인은 배포 후 진행한다. 새 요구사항은 [다음 계획](NEXT_MODULARIZATION_PLAN.md)에 정리한다.

[로드맵](ROADMAP.md) · [문서 안내](README.md) · [문서 상태](DOCUMENT_STATUS.md)
