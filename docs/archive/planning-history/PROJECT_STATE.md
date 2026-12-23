> 작성 당시의 계획/실패/대기 이력입니다. 현재 상태는 [PROJECT_STATE](../../PROJECT_STATE.md)를 따릅니다.

# Wealth Project State

## 최신 점검 — 브랜치 정리 및 M130~M144 계획

main `8dd6963` 기준 작업 트리 정리 전 상태가 깨끗했으며 `a168dba`의 main 포함을 확인하고 codex/modularization-m115-m129을 로컬·원격에서 삭제했다. 현재 main만 남는다. detached worktree는 브랜치가 아니며 독립 자료 검증 없이 삭제하지 않았다. 제품 코드 변경 없이 고정 환율 fallback, 근사 계산/상태 표시, 남은 혼합 controller와 테스트 의존성 관리의 개선 후보를 점검했다. [다음 계획](POST_M129_MODULARIZATION_PLAN.md)에 M130~M144를 작성했다. CI/이미지/실계좌 운영 성공은 추가 확인하지 않았고 테스트도 실행하지 않았다.


## 최신 상태 — M115~M129 main 병합 완료

PR [#492](https://github.com/sagesaint84/wealth/pull/492), 구현 `a168dba`, 병합 `9a2528f904687aae57acefa14d3b1693d41e2a73`. 사용자 일반 회귀 369건·하위 검사 144건·Chrome 78건 통과를 근거로 Commit·Push·Merge를 완료했다. CI·이미지 빌드 결과는 사용자 확인 대기이며 조회하지 않았다. 운영 배포는 수행하지 않았고 Host updater 변경도 없다. 다음은 이미지 게시 사용자 확인 → Wealth 앱 업데이트 → 리밸런싱/업데이트 상태 실화면 확인이다. [상세 결과](../implementation-history/MODULARIZATION_115_129_IMPLEMENTATION.md). 아래 미통합/실패/재검증 대기 문구는 당시 이력이다.


## 최신 사용자 검증 — 366 PASS / 3 FAIL

일반 회귀 366건·하위 검사 144건 통과, 3건 실패를 확인했다. 고배당 검사 소유자와 초기 갱신 fixture의 인증 누락을 보완했다. 제품 세션 보호와 기존 순서 검사는 유지하며 사용자 재검증 대기다. Chrome 통과 결과는 유지한다. 아직 커밋·병합하지 않았다. 아래 수치는 이전 실행 이력이다.


## 최신 검증 상태

일반 회귀 실패 62건의 모든 ID에 원인 분류·수정 기록을 남기고 확인된 fixture·소스 계약 수정을 반영했다. 사용자 재실행 대기다. Chrome은 기존 68건과 추가 재검증 10건 통과를 사용자 보고로 확인했다. baseline 동적 미실행이므로 기존 실패 재현이나 신규 회귀 0건을 확정하지 않는다. [구현 기록](../implementation-history/MODULARIZATION_115_129_IMPLEMENTATION.md)을 따른다.


## 현재 작업 — M115~M129 구현·사용자 검증 대기

리밸런싱 안내/확인 체크 제거·실제 공통 입력 적용·결과 카드 개선과 업데이트 권한 오류 잔류 수정을 반영하고 M115~M129 부품 분리를 연결했다. [구현·PNG·최종 PowerShell 묶음](../implementation-history/MODULARIZATION_115_129_IMPLEMENTATION.md)을 따른다. 동적 테스트·실계좌 확인·커밋/병합/배포는 대기다. 아래 계획 및 미수정 문구는 이전 이력이다.


## 최신 운영 보고·브랜치 정리·다음 계획

사용자가 PR #491 리밸런싱 이미지 빌드 성공을 확인했다. 에이전트는 CI·빌드 상태를 조회하지 않았다. 시스템 업데이트 화면에는 설치/정리 완료와 권한 조회 오류가 함께 표시됐다. 코드상 `/api/auth/me` 실패 오류가 이후 성공 시 해제되지 않는 경로가 있지만 운영 요청 실패 원인은 미확인이다. 완료 문구만으로 최신 권한이나 실계좌 기능 정상을 확정하지 않는다. 제품 코드는 이번 작업에서 수정하지 않았다.

`codex/account-rebalancing`의 main 포함을 확인한 뒤 로컬·원격 브랜치를 삭제했다. 현재 로컬·원격은 main만 남는다. detached worktree는 독립 자료 보존을 위해 삭제하지 않았다. [M115~M129 계획](POST_REBALANCING_MODULARIZATION_PLAN.md)에 오류 확인·리밸런싱 인수·책임별 공통화·검증/PNG 원칙을 기록했다. 아래 빌드 확인 대기 내용은 이전 이력이다.

## 현재 상태 — 계좌 리밸런싱 main 병합 완료

PR [#491](https://github.com/sagesaint84/wealth/pull/491), 구현 `98616a63f04a77ce73ad6ff151b23be20b8ee5ef`, 병합 `c9d92b7f509bba1d6e39aca153a9e22ab7e14fe3`. 사용자 회귀 68건·하위 검사 10건, Chrome 9건 통과를 근거로 Commit·Push·Merge를 완료했다. CI·이미지 빌드 결과는 사용자 확인 대기이며 조회하지 않았다. 운영 배포와 Host updater 변경은 없다. 아래 진행·대기 문구는 이전 이력이다.

최종 사용자 재검증은 **68 PASS·하위 검사 10 PASS**, 기존 Chrome **9 PASS**다. 실패 0건, TestClient 의존성 경고 1건이다. Commit·Push·Merge를 승인받아 진행하며 CI·이미지 빌드 결과는 사용자 확인 대상으로 유지한다. 아래 재검증 대기 기록은 이전 이력이다.

사용자 검증: 기존 회귀 포함 67 PASS·1 FAIL·하위 검사 10 PASS, 신규 Chrome 9 PASS. 남은 실패는 예전 요약 제목을 요구하는 테스트 계약 불일치다. 현재 승인된 여섯 제목을 실제 HTML strong 텍스트로 검사하도록 수정했으며 첫 회귀 묶음 사용자 재검증 대기다. 제품 화면·금융 계산에는 추가 변경이 없다. [실패 원인과 수정 기록](../../ACCOUNT_REBALANCING_IMPLEMENTATION.md)을 따른다.

주식 투자에 단일 리밸런싱 탭을 연결했다. 추가 납입액과 무관하게 매수만 후보와 매도·매수 후보를 비교하며, 목표 비중 편차가 같으면 매도를 생략한다. 순수 계산·계좌 검증/저장·API·controller·view를 분리하고 기존 공통 UI·잠금·계좌 선택·세션을 재사용했다. 국내 원화 보유종목의 정수 주수 계산이 1차 범위이며 실제 주문은 하지 않는다. [구현 기록과 최종 테스트 명령](../../ACCOUNT_REBALANCING_IMPLEMENTATION.md), [PNG](../../mockups/account-rebalancing/README.md)에 범위와 제한을 기록했다. 동적 테스트·커밋·병합·배포는 대기 중이다. 아래 계획만 작성했다는 내용은 이전 이력이다.

## 이전 요청 — 계좌 리밸런싱 계획서

사용자는 추가 모듈화 전에 계좌별 목표 비중 복원과 추가 납입 매수 수량 기능을 요청했다. [계획서](ACCOUNT_REBALANCING_PLAN.md)에 화면 위치 대안·권장 새 투자 탭·두 계산 모드·정수/비용/현금 제약·저장/권한·모듈 구성·단계별 완료 조건을 정리했다. 현재 제공된 증거로 새 긴급 패치는 확인되지 않았으며 미검증 전체를 정상으로 간주하지 않는다. 사용자 보고상 새로고침 뒤 usdKrw 오류가 사라진 것으로 보이지만 운영 앱 버전·주요 화면 전체 정상 확인은 별도로 남아 있다. 이번 작업은 문서만 변경했고 구현·목업·테스트·CI·이미지 빌드는 실행하지 않았다.

## 현재 작업 — Host updater 자체 갱신 개발 취소

사용자 요청으로 앱 내 Host updater 교체의 미커밋 코드·새 실행기·systemd unit/path·테스트를 되돌렸다. 앱 코드는 main `f1a5fcc` 기준(버전 2.2.2, 캐시 2.2.2-release1)과 일치한다. 기존 최신 정상 배포본 선택·빌드 캐시·이미지 1개 정책은 유지한다. 서버에 시범 기능을 설치하지 않았으므로 Oracle 복구 명령은 필요 없다. 다음 작업은 [진행 계획](../../NEXT_MODULARIZATION_PLAN.md)의 현재 실행 계획을 따른다. 이번 작업은 문서만 변경했고 동적 테스트·CI·빌드 결과 조회는 하지 않았다.

## 빌드 효율화 병합 완료

PR #489, 병합 `5018a602b27df0c3f91aa7a8e3ba3d54ee7ca328`. 문서/테스트-only 이미지 빌드 제외·캐시·최신 정상 게시본 선택을 반영했다. 사용자 테스트 통과, 최종 workflow 설정의 자동 CI·이미지 결과는 사용자 확인 대기이며 조회하지 않았다. Oracle Host updater는 위 SHA로 별도 갱신해야 한다. [변경 결과·호스트 적용 명령](../../RELEASE_BUILD_EFFICIENCY.md)을 따른다.

## 이미지 빌드 효율화 — 구현 후 검증 대기

문서-only push 빌드 제외, GHA 레이어 캐시, main 조상인 최신 성공 배포본 선택을 구현했다. 변경 이유·정책·회귀 명령·호스트 반영 순서는 [빌드 효율화 문서](../../RELEASE_BUILD_EFFICIENCY.md)를 따른다. 동적 검증·병합·운영 반영은 아직 진행하지 않았고 CI/이미지 결과는 사용자 확인 담당이다.

## v2.2.2 병합 완료

PR #488, 구현 커밋 `3677fe18e649137bf89caba0274b2add6299e2ad`, 병합 SHA `13d8f8b336f610725fee5b7a572ebfb5fc1287dc`. 앱·HTML 2.2.2 및 정적 캐시 2.2.2-release1을 main에 반영했다. 사용자 버전 검사 통과 결과를 근거로 진행했으며 추가 CI 실행·상태 조회는 하지 않았다. 자동 이미지 게시 성공·Oracle 앱 설치·홈 화면 정상 여부는 사용자 확인 대기다. 릴리스 작업 브랜치는 main 포함 확인 후 로컬·원격 정리했다. 아래 변경 준비 기록은 병합 전 이력이다.

## 현재 기준 — v2.2.2 변경 준비

사용자 릴리스 검증 완료: 관련 27건·하위 검사 21건 PASS, Tossface CSS URL 리비전 수정 후 버전 검사도 모두 PASS 확인. 사용자 요청으로 별도 CI 실행·결과 조회 없이 Commit·Push·Merge 진행. 자동 CI 및 main 이미지 빌드 성공 여부는 사용자 확인 담당. Oracle 앱의 2.2.2 설치와 홈 화면 정상 확인은 아직 별도 대기다.

- 앱 코드·HTML 표시 버전 2.2.2, 정적 캐시 2.2.2-release1. 버전 변경은 작업 트리 상태이며 회귀 검증·병합·이미지 게시·운영 앱 설치 전이다.
- PR #483~#487은 main 반영 완료. Host updater는 사용자 서버에서 `cd12c615` 적용·active, Wealth 이미지 1개 보존·rollback 참조 해제·백업 정리 실행을 확인했다.
- 마지막 확인된 운영 앱은 이미지 `3d1e01fe8986`/이전 SHA `5cf5d46` 기반이다. 이는 PR #484 화면 환율 수정 이전이므로 `usdKrw` 오류의 배포 누락 원인과 일치한다. 2.2.2 앱 설치와 실제 화면 확인이 다음 최우선 작업이다.
- [다음 진행 계획](../../NEXT_MODULARIZATION_PLAN.md), [운영 정책](../../ORACLE_SINGLE_IMAGE_POLICY.md)을 따른다. 아래 미병합·미배포 문구는 각 작업 당시 이력이다.

## 100~114단계 작업 트리

[단계별 기록](../../modularization/README.md)에 책임 분리와 검증 결과를 남겼다. 대상 금융 회귀 357건과 신규 보호 테스트 10건 PASS, 플랫폼 5건 SKIP. 추가 화면 검사 56건은 원본 HEAD에서도 실패했다. 운영·전체 화면 검증은 PENDING이다. 아직 커밋·병합·배포하지 않았다.

[후속 계획](../../NEXT_MODULARIZATION_PLAN.md)을 참고한다.

## PR #482 병합 후 상태

85~99단계 변경은 [PR #482](https://github.com/sagesaint84/wealth/pull/482)로 main 2067c0d에 병합됐다. 구현 커밋 3801d1c의 49개 파일이 병합 트리와 일치하며 작업 브랜치는 로컬·원격에서 정리했다.

앱 v2.2.1, 당시 정적 modules9. [99단계](../../modularization/99.md)의 대상 회귀 185건 및 하위 29건 PASS. 전체 금융·브라우저·성능·운영 검증은 PENDING이다. [100~114단계 당시 계획](../MODULARIZATION_PLAN_100_114.md)과 [85~99단계 당시 계획](../MODULARIZATION_PLAN_85_99.md)을 보관했다.

## PR #481 이후 통합 상태

- 70~84단계에서 진행한 변경은 [PR #481](https://github.com/sagesaint84/wealth/pull/481)로 main 27645cf에 병합됐다. 구현 커밋 82d00a5의 코드·문서 53개 파일이 포함됐다. 조회 당시 main만 로컬·원격에 존재하고 미커밋 변경은 없었다.
- 앱 v2.2.1, 정적 자산 modules8. [84단계 기록](../../modularization/84.md)에 실제 구현 범위와 남은 계획이 기록되어 있다. 기본 정적 검사 PASS이며 전체 단계의 완료 기준 충족과 동적 금융/브라우저·성능 검증은 PENDING이다.
- Docker 빌드·이미지 게시·digest 및 Oracle 반영은 확인 대기이며 사용자 담당이다.
- [85~99단계 계획](../../NEXT_MODULARIZATION_PLAN.md)을 작성했다. 현재는 점검 및 문서 정리 단계이며 신규 구현은 시작 전이다. [70~84단계 당시 계획](../MODULARIZATION_PLAN_70_84.md)을 보관했다.

## PR #480 이후 통합 상태

- 55~69단계는 [PR #480](https://github.com/sagesaint84/wealth/pull/480)로 main 96487cd에 병합했다. 후보 커밋 a74396e의 변경 파일 74개와 단계 문서 15개가 포함됐다. 조회 당시 main만 로컬·원격에 존재하며 미커밋 변경은 없었다.
- 앱 v2.2.1, 정적 리비전 2.2.1-modules7. [69단계 누적 검증](../../modularization/69.md)의 기본 정적 검증 PASS. 실제 금융·화면·성능 회귀 및 Docker 이미지 빌드/게시, GHCR digest, Oracle 반영은 PENDING이다. 빌드와 운영 적용 확인은 사용자 담당이다.
- [70~84단계 당시 계획](../MODULARIZATION_PLAN_70_84.md)을 현재 main에서 확인한 근거, 파일 크기 및 검증 우선순위에 따라 작성했다. 당시 작업 전 기준과 우선순위를 보존한다.
- [55~69단계 작업 기록](../../modularization/README.md)과 [이전 계획](../MODULARIZATION_PLAN_55_69.md)은 당시 범위 및 후속 후보를 보존한다.

## PR #479 이후 통합 상태

- 40~54단계는 [PR #479](https://github.com/sagesaint84/wealth/pull/479)로 main 4beaa7b에 병합됐다. 후보 커밋 050fa4a의 전체 62개 변경 파일 및 단계 문서 15개가 포함됐다.
- 앱 v2.2.1, 정적 자산 리비전 2.2.1-modules6. main만 로컬·원격 브랜치에 남아 있는 것을 확인했다.
- [40~54단계 기록](../../modularization/README.md)과 [54단계 누적 검증](../../modularization/54.md)을 보존한다. Python AST 24개, JavaScript 구문 10개, CSS 순서 및 이동 함수 정적 비교 PASS. 실제 금융, 화면, 성능 회귀, 이미지 빌드 결과, GHCR digest 및 Oracle 반영은 PENDING이다. 빌드 및 배포는 사용자가 확인한다.
- [55~69단계 당시 계획](../MODULARIZATION_PLAN_55_69.md)을 작성했다. 계획 작성 당시의 기준과 우선순위를 보존한다.

## 이전 통합 상태 — PR #478

- 13~39단계는 [PR #478](https://github.com/sagesaint84/wealth/pull/478)로 main bbc94b1에 병합됐다. 당시 정적 리비전은 2.2.1-modules5다.
- [40~54단계 이전 계획](../MODULARIZATION_PLAN_40_54.md)은 작업 당시의 자료다. 아래 로컬 단계 기록은 해당 시점의 이력으로 보존한다.

## 13~39단계 통합 범위

13~39단계 누적 변경을 하나의 통합 후보로 관리한다. 해당 변경의 병합 여부와 적용 SHA는 Git main 및 PR 기록에서 확인한다. 앱 버전 2.2.1, 정적 리비전 2.2.1-modules5. 정적 검증 PASS, 실제 금융·화면·Oracle 운영 검증 PENDING. 각 로컬 단계 기록은 해당 작업 시점의 상태를 보존한다.

## 로컬 31~39단계

CSS 16개 모듈, IPO·가계부·배당·토스·매매일지·자동화·금융소득 기능 분리를 누적 후보에 연결했다. [39단계](../../modularization/39.md)에 정적 검증 및 운영 검증 목록을 기록했다. 정적 자산 리비전 2.2.1-modules5, 앱 버전 2.2.1 유지. Git 통합 및 실제 운영 증거는 PENDING이다.

## 로컬 26~30단계

종목 마스터 사전·저장소, 포트폴리오 집계, 증권사별 동기화, 절세계좌 화면 기능을 분리했다. [30단계](../../modularization/30.md)에 원본 파일 크기, 검증 결과 및 31~39단계 대형 파일 작업 후보를 기록했다. 정적 검증 PASS, 동적 회귀·운영 및 Git 통합 PENDING. 정적 리비전 2.2.1-modules4.

## 로컬 21~25단계

[25단계](../../modularization/25.md)에 13~24단계 누적 후보의 검증 및 후속 작업을 기록했다. 종목 검색, 포트폴리오 평가, 증권사 동기화 응답, 투자 탭을 추가로 공통화했다. 정적 검증 및 실제 계좌 검증의 상태를 구분한다.

## 로컬 13~20단계

증권사 조회·저장 상태 보호, 일별 환율 캐시 저장, OCR 검토 상태 및 매매일지·포트폴리오 책임 분리를 묶어 진행했다. 정적 검증 외 실제 금융·화면 확인은 PENDING이다. 정적 자산 리비전은 2.2.1-broker-state3이다.

## 로컬 14단계

[14단계](../../modularization/14.md)에서 KIS·토스 재조회와 귀속 계좌 변경의 미리보기 상태를 보호한다. 실제 계좌 검증은 PENDING이다.

## 로컬 13단계

[13단계](../../modularization/13.md)에서 NH·키움·KB 재조회와 원본 계좌 변경 시 이전 선택을 폐기한다. 동적 검증과 운영 확인은 PENDING이다.

## 로컬 11~12단계

[11단계](../../modularization/11.md)에서 과거 환율 조회를 분리하고 [12단계](../../modularization/12.md)에서 체결 정밀도 경계를 검토했다. 동적 금융 검증은 PENDING이다.

## PR #476 이후 로컬 후보

[PR #476](https://github.com/sagesaint84/wealth/pull/476)은 main `93d9282`에 병합됐다. [11단계](../../modularization/11.md)는 과거 환율의 날짜 선택을 순수 모듈로 분리한 로컬 후보다. 동적 금융 검증과 운영 확인은 PENDING이다.

## 로컬 공통 이모티콘 후보

[10단계](../../modularization/10.md)에서 Pretendard 본문을 유지하고 토스페이스 이모티콘을 공통화했다. PC·모바일 합성 미리보기를 확인했다. Git 통합 및 운영 확인은 PENDING이다.

## PR #475 이후 로컬 후보

[09단계](../../modularization/09.md)에서 시장 범위 보호, 문서 중복 색인, 환율 출처 표시를 보완했다. 앱 2.2.1, 정적 리비전 `2.2.1-scope-fx4`이다. 동적 금융 검증과 Git 통합·운영 배포는 PENDING이다.

## 구현 검토 및 대형 파일 분리 후보

[구현 검토](../implementation-history/IMPLEMENTATION_REVIEW.md)에 기존 변경의 이유와 우선 개선 사항을 기록했다. [08단계](../../modularization/08.md)에서 가계부 문서 검증과 매매일지 체결값 비교를 별도 모듈로 분리했다. 금융 회귀와 운영 확인은 PENDING이다.

## 버전 및 정리 상태

- 앱 v2.2.1, 원격 태그 `v2.2.1`은 `cbb9531`이다. main `e998a7d`는 태그 이후 변경을 포함한다. 다음 릴리스 후보는 v2.2.2이며 태그는 생성하지 않았다.
- 로컬 화면 후보의 자산·오프라인 캐시 리비전은 `2.2.1-modules3`이다. GHCR·Oracle 적용은 이 후보에서 확인하지 않았다.
- 과거 홈 3탭 진단·성능 자료는 [보관 폴더](../home-three-tabs-2026-10)로 이동했다. 원본 검증 결과를 유지한다.

## 후속 모듈화 단계별 기록

[단계별 변경 및 목업](../../modularization/README.md)에 1~7단계 결과를 정리했다. 서버 계산·저장 계약의 실제 운영 확인과 금융 회귀 검증은 남아 있다.

## 로컬 모듈화 추가 작업

- 실현손익·배당의 기간 선택 초기화와 월 선택 변환을 공통 소유자로 이동했다. 각 화면의 선택 상태와 동기화는 유지한다.
- 가계부 제목을 기존 공통 헤더에 연결하고 좁은 화면에서 헤더와 작업 버튼이 줄바꿈되도록 했다.
- 매매일지의 정확한 소수 금액 합산·환산을 `WealthDecimal`로 분리했다. 환율 출처와 저장 정책은 유지한다.
- JS 구문·버전 테스트·diff 검사 PASS. [PC 목업](../../mockups/modules-2/desktop.png)과 [모바일 목업](../../mockups/modules-2/mobile.png)은 합성 헤더 화면이다. 실제 계좌·브라우저 운영 확인은 PENDING이다.

## 로컬 개발 후보 — 공통 화면 부품

- 홈·주식 포트폴리오·히트맵·보유종목·매매일지 등 주요 제목에 공통 제목 스타일을 적용했다. 중복 영문 보조 제목과 히트맵 설명을 제거했다.
- 주식 탭, 공통 버튼 및 보유종목·매매일지 차트 버튼의 아이콘을 공통 스타일로 연결했다. 화면별 잔여 아이콘은 추가 전환 대상이다.
- 합성 Chrome 412·750·1280px에서 주요 탭 전환, 제목 크기, 아이콘 마스크와 문서 폭을 확인했다. 실제 사용자 화면 확인과 Git 통합은 PENDING이다.

## 현재 개발 상태 — PR #474 병합 후

- main `e998a7db5647a26f895a1688aa4eff8c9d8a0721`과 origin/main 일치 확인. [PR #474](https://github.com/sagesaint84/wealth/pull/474)는 매매일지 체결 시각별 토스 기준환율 우선 조회, 일별 환율 대체 및 출처 표시를 반영했다. 원본 금융 저장은 변경하지 않았다.
- 격리 환율 테스트 4건, JS 구문·diff 검사 및 합성 화면 PASS. 실제 토스 계정의 시각별 환율 조회와 Oracle 실행 확인은 PENDING이다. PR 검사 목록에는 별도 실행 결과가 없었다.
- [PR #473](https://github.com/sagesaint84/wealth/pull/473) 보유종목 계좌·시장 필터와 [PR #472](https://github.com/sagesaint84/wealth/pull/472) 업데이트 대화상자는 main에 병합됐다.
- 다음 개발 순서는 [ROADMAP](../../ROADMAP.md)을 따른다. 운영 배포와 실제 금융 검증은 사용자가 확인한다.
- 아래 기록은 각 시점의 증거다. 당시 후보·대기·배포 상태를 현재 상태로 간주하지 않는다.

## 매매일지 복구 후보

- 과거 `codex/journal-rollback-bridge`는 읽기 전용 복구 이미지 후보였다. 현재 main에는 확장 일지 검증과 제외·동기화 기준 보존이 이미 반영되어 있다.
- 현재 코드에 선택형 복구 모드를 추가했다. 모든 앱·자동화 프로세스에 `WEALTH_JOURNAL_RECOVERY_READ_ONLY=1`을 설정하면 일지 쓰기와 자동 기록을 중지한다. 기본값은 꺼짐이다. 원본 파일을 삭제하거나 변환하지 않는다.
- 합성 확장 일지 읽기·쓰기 차단·설정 보존 격리 검사 PASS. 구버전 이미지 자체의 호환성과 운영 배포는 HOLD이며, 현재 코드의 복구 모드 검증으로 구버전 이미지 호환성을 보장하지 않는다.

## 과거 상태 — PR #466 병합 후

- main `115a9c0c3c872a361d0484ad3ac8caac28c393af`. [PR #465](https://github.com/sagesaint84/wealth/pull/465)는 실현손익 증권사 화면과 계좌 선택을 공통화했고, [PR #466](https://github.com/sagesaint84/wealth/pull/466)은 기본계좌 지정·해제, 원본 조회 범위 우선 표시, KB 설정 상태 안내를 반영했다.
- #466 커밋 `924a30e11d8b25f86c584c191eaa029ca41894e3`. Python AST·JS 구문·diff 검사와 Chrome 합성 화면 PASS. 실제 KB 조회·가져오기 저장은 PENDING이다.
- [GHCR 게시 작업](https://github.com/sagesaint84/wealth/actions/runs/50500474337) 성공. 게시 manifest Digest `sha256:67c4ba32a28719cfdce4990f8cbbfb9c60c826787bc27e5093b136b48ce79852`를 빌드 로그에서 확인했다. Oracle 실행 SHA·Digest는 사용자 확인이 필요하다.
- 사용자 화면에서 KB API 키 등록 후에도 실현손익 상태에 계좌번호·상품번호 확인 안내가 표시됐다. 설정 → API 연결 → KB증권에 11자리 원본 계좌를 저장하고 상태 확인을 다시 실행한다. 내부 계좌·상품번호 분리는 기존 저장 경로가 담당한다. Wealth 귀속 계좌 선택과 원본 계좌 설정은 별개다.
- 이미 원본 계좌를 저장했는데도 동일하면 사용자별 설정 저장·읽기 경로와 배포 SHA를 점검한다. 인증정보와 전체 계좌번호는 로그나 문서에 남기지 않는다.

## 이전 기록 — PR #464 병합 후

- main `1c3f3199e71726d134644ad1926f02f95e20af80`. [PR #464](https://github.com/sagesaint84/wealth/pull/464)는 체결단가·금액의 미세 차이와 수수료 반올림을 제한적으로 자동 허용한다. 실제 금액 불일치 수락 저장과 주문·계좌 검증은 유지한다.
- 격리 금융 집중 검사 50건, Python AST, JS 문법, diff 검사 PASS. 실제 Oracle 금융 저장과 재조회는 PENDING이다.
- [PR #462](https://github.com/sagesaint84/wealth/pull/462)는 홈·주식 포트폴리오 공통화, [PR #463](https://github.com/sagesaint84/wealth/pull/463)은 미존재 롤백 이미지 표시 정리를 병합했다. 호스트 작업자 갱신과 실제 이미지 존재 확인은 운영 확인이 필요하다.
- [PR #458](https://github.com/sagesaint84/wealth/pull/458)에 부동산 실현손익, 당일 매매금액, 가족 히트맵 및 금융 조회 개선이 통합됐다. 실제 자료·알림 확인은 PENDING, Toss CLI 조회 완전성은 HOLD다.
- 다음은 #464 운영 확인과 #458 금융 화면 확인이다. GHCR 게시·Digest 및 Oracle 적용 상태는 이 기록에서 확인하지 않았다.

## KIS 국내 실현손익 사용자 조회 확인

- 사용자 화면에서 국내 2025-01-01~2026-12-19 조회와 12건 표시를 확인했다. 장기 조회 화면 PASS이며 MTS 손익 대조는 PENDING이다.
- 사용자는 매수금액 0원 표시가 공모주 배정 거래 때문이라고 설명했다. 실제 취득원가는 이 화면만으로 확정하지 않는다.
- 표시 건수만으로 다중 페이지 실행을 증명할 수 없어 HOLD를 유지한다. 해외 거래가 없어 해외 조회는 검증 대상 없음이다. 가져오기·중복 방지는 이번 화면에서 실행하지 않았다.
- KIS 다중 페이지·호출 제한은 거래가 많은 계좌 또는 격리 응답으로 별도 확인한다.

## 가계부 OCR 검증 — 보류

- 사용자 요청으로 201행 이상 후보·200행 분할 저장 검증을 보류한다. 월 1회 또는 OCR 변경 후 격리 자료로 50행 페이지 이동, 200행 제한, 저장 후 재조회와 중복 검토를 권장한다.
- 실제 OCR 문서·저장 검증은 PENDING이다.

## 보유종목 사용자 확인

- 사용자가 계좌 동기화 성공과 보유종목 일치 PASS를 보고했다. 증권사별 페이지 수는 확인되지 않았다.
- 다중 페이지 실행은 HOLD다. 키움·KB·Toss WTS 실현손익 조회는 사용자 PASS다. 가져오기 확정과 전체 페이지 완전성은 별도 확인이 필요하다. 다음은 일일 마감 알림이다.


## v2.2.1 개발 후보

- 매매일지 원화 통합 매수·매도 도넛과 보유종목 섹터의 조회 시 반영을 구현했다. 원본 거래는 변경하지 않는다.
- 업데이트 진행창과 검증 후 미사용 이미지 자동 정리를 구현했다. 호스트 실행기 적용·실제 업데이트 및 금융 동작은 PENDING이다.

- [PR #458](https://github.com/sagesaint84/wealth/pull/458) 병합 `d4d3e3f6811e3225c45d8afd82aa4663f2d4400f` 기반이다. 부동산 실현손익, 당일 매수·매도 카드, 가족 전체 히트맵 합산 및 연속조회 개선을 포함한다.
- Python AST 13개, JS 구문 5개, diff 검사 PASS. 가상 데이터 화면과 가족 합산 타일을 확인했다. 실제 금융 조회·알림은 PENDING이며 Toss CLI 조회 완전성은 HOLD다.
- APP_VERSION과 화면 표시는 2.2.1로 준비했다. 이 버전의 GitHub 빌드·GHCR Digest·Oracle 적용은 미확인이다.

## KIS 실현손익 연속조회 Desktop 후보

- 국내·해외 KIS 기간손익의 기존 20페이지 제한과 누락·반복 커서의 조용한 종료를 공통 연속조회로 교체했다. 제공자 종료 응답까지 조회하며 불완전 응답은 오류로 반환한다. 실제 KIS 연속조회와 운영 호출 제한은 PENDING이다.

## IPO 상장완료 연속조회 Desktop 후보

- NAVER 상장완료 조회의 기본 20페이지 및 보완 경로의 4페이지 제한을 제거했다. 기존 명시적 제한, 반복 페이지 차단, 전체 조회 실패 시 반영 금지를 유지한다. 후보가 있을 때 전체 페이지를 읽으므로 실제 요청량·응답 시간은 PENDING이다.

## 일일 마감 매매 요약 Desktop 후보

- 사용자·계좌 권한이 확인된 저장 매매일지의 KST 주문일 기준 매수·매도 건수와 통화별 금액을 기존 마감 알림에 연결했다. 조회 실패는 확인 필요로 표시하며 마감 저장과 발송을 방해하지 않는다. 실제 알림 수신은 PENDING이다.

## 실현손익 연속조회 Desktop 후보

- 키움·KB는 반복 키 차단과 호출 간격을 유지하면서 내부 페이지 상한을 제거했다. Toss CLI의 50페이지 상한에 해당하는 5,000행 이상은 날짜 범위를 나눠 재조회하며 하루에도 상한이면 오류로 처리한다. CLI가 페이지 종료 상태를 제공하지 않아 완전성은 미확인이다. 실제 계좌 조회는 PENDING이다.

## 보유종목 연속조회 Desktop 후보

- KIS 국내·해외, 키움 국내, NH 국내·해외의 내부 페이지 상한을 제거했다. 연속 키 누락·반복은 불완전 동기화를 차단하며 기존 계좌 범위·저장 보호를 유지한다. 실제 증권사 연속조회와 호출 제한은 PENDING이다.

## 가계부 OCR 다중 행 Desktop 후보

- 기존 200행 미리보기 절단을 제거하고 제한된 크기 내 전체 후보를 페이지로 검토한다. 금융 저장은 기존 200행 단위의 사용자 확인·중복 검토를 유지한다. 초과 자원 한도는 불완전 결과 대신 오류로 처리한다. 실제 문서 인식·화면 검증은 PENDING이다.

## PR #457 이후 — 부동산 실현손익 Desktop 후보

- 확인한 main `7cffad7e0968170e4b80edf9d3973dab6e6ebc16`에 매매일지 범례 정렬(#457), ETF 명칭·요약(#456), 보류 거래 검토·필터(#455)가 병합됐다.
- 로컬 후보는 기존 부동산 매도 조회 결과의 저장 손익과 소유 지분을 홈 실현손익에 반영하고 부동산 항목을 구분 표시한다. 주식·공모주 및 배당 집계와 금융 저장 계약은 유지한다. 이름만으로 부동산으로 분류되어 주식 합계에도 들어가는 과거 기록은 중복 합산을 차단하며 분류 확인이 필요하다.
- 합성 Chrome에서 데스크톱과 412px·750px 레이아웃을 확인했다. 공동명의 60% 선택 시 부동산 2,000만원의 1,200만원과 주식 300만원의 합계 1,500만원을 확인했다. 실제 금융 자료와 사용자 화면 승인은 PENDING이다. Commit·Push·Merge·Oracle 배포는 미실행이다.

## 주식 포트폴리오 당일 매매기록 Desktop 후보

- 기존 매매일지의 인증된 읽기 API에서 저장 기록을 조회하고 KST 주문일과 상단 가족 범위에 맞춰 주식 포트폴리오의 매수금액·매도금액 카드에 통화별 합계와 건수를 표시한다. 매매일지 보기로 기존 탭에 이동한다.
- 합성 Chrome에서 당일 국내·해외 매수·매도 금액 카드와 매매일지 이동을 확인했다. 실제 계좌 자료와 사용자 화면 승인은 PENDING이다. 금융 저장 및 외부 조회는 실행하지 않았다.

## 히트맵 최초 표시 Desktop 후보

- 숨겨진 탭의 추정 폭을 사용하던 경로를 제거하고 히트맵 탭 진입 후 실제 컨테이너 폭으로 다시 배치한다. 창 크기 변경도 기존 경로에서 갱신한다.
- 동일 가상 보유종목의 데스크톱 Chrome 전후 비교에서 기존 오른쪽 타일 잘림과 수정 후 컨테이너 내 표시를 확인했다. 모바일 화면 승인과 실제 운영 확인은 PENDING이다.

## 병합 이력

## 매매일지 선택 주문일·기간 동기화 — 2026-12-18

- 기준 main은 PR #452 병합 `93cfbedff5764c18c6aaabafc990f6bd5551f89f`이며, manifest `sha256:74f843d9a725fa5817b8d497d0792e953127e6dcfafc0b907b2cab9269223c1a`이다. 사용자 운영 화면에서 12월 11일을 선택하고 동기화해도 최근 7일(12월 12~18일) 자동 수집 기준만 적용돼 과거일을 조회할 수 없었다.
- 상단 하루/기간 선택값을 기존 sync API와 Dispatcher를 통해 토스 주문일(KST) 양 끝 포함 범위에 전달한다. 사용자가 명시적으로 선택한 동기화는 자동 수집 시작일·완료 기준일을 이동시키지 않는다. 계좌 동기화 후 수집과 예약 기록은 기존 자동 회복 범위를 유지하며, 사용자 선택 범위의 확인 필요 거래는 해당 기간의 재검증·재수집으로 연결한다.
- 수동 기간과 자동 기록 상태는 기존 실행 이력의 선택적 기간 메타데이터로 구분한다. 기존 주문 상세·계좌·가족·중복·제외·정밀도·재조회 및 원자적 저장은 유지한다. 금융 JSON/DB 스키마 변경 없음.
- 격리 매매일지 집중 검사 65건 PASS. 12월 11일 단일 날짜와 12월 11~18일 기간, 자동 기준보다 이른 대량 주문의 분할 저장/재실행, 선택 기간 재검증, 자동 기준 및 계좌 보호 확인. Chrome 합성 412px Purple / 750px White / 1280px OLED에서 실제 버튼 요청 날짜와 화면 변화 확인(외부 연결 및 저장 차단). 실제 Oracle 과거 거래 조회·저장은 PENDING이며 공급자 미제공 과거 거래의 복구를 보장하지 않는다.


## 매매일지 정밀도 차이 자동 저장 — 2026-12-18

- 기준 main은 PR #451 병합 `086f7e309fb709a864089c5380915af6d6973d95`이며, manifest `sha256:1c06bd8cd6338a13ce021b1905296ae120b5a79eea1e71157639c44894902a69`이다. 사용자가 이전 운영 보류 거래의 목록·상세 차이를 모두 정상적인 소수점 정밀도 차이로 확인했다.
- 자동·수동 동기화의 기존 공통 상세 검증에서 평균 체결단가·체결금액만 차이가 나고 그 외 원본 필드가 동일할 때 한정적으로 정밀도 차이를 수용한다. 두 금액이 각각 동일한 통화 최소 단위로 반올림되거나 한쪽이 다른 쪽의 표시 정밀도에 맞춘 반올림·절삭값이고, 차이가 KRW 1원/USD 0.01 미만이어야 한다. 이는 앱의 보수적 자동 저장 조건이며 공급자의 공식 허용 오차로 간주하지 않는다.
- 신규 및 기존 검증된 부분 체결의 갱신은 상세 원본 십진 문자열을 저장한다. 이미 저장된 기록은 상세값이 일치할 때 그대로 인정한다. 실제 금액 차이, 주문·수량·시각·수수료·세금·귀속 변경은 기존 검증으로 보류하며 선택 상세값 확인 경로, 중복·제외 및 revision·원자적 금융 저장 계약을 유지한다.
- 격리 매매일지 집중 검사 52건 PASS. 신규·부분 체결 갱신 및 재동기화, 원화·달러 정밀도·최소 단위 경계, 실제 불일치·원본 변경·중복·제외·동시 저장 보호 확인. 제품 UI 및 JSON 스키마 변경 없음. 실제 Oracle 자동 저장은 PENDING이다.


## 매매일지 체결금액 불일치 복구 — 2026-12-18

- 기준 main은 PR #450 병합 `af6bd5b2c01551205f013882fd752fbf251ec930`이며, 운영의 국내 1건과 해외 9건 보류 화면에서 평균 체결단가·체결금액 불일치가 보고됐다. 개별 실제 상세값 및 차이 크기는 운영 재조회 전 미확정이다.
- 확인 창에서 원본 목록·상세 평균 체결단가와 체결금액, 정확한 십진 차이(상세−목록)를 표시한다. 신규 전량 체결 주문의 다른 정규화 필드와 계좌가 모두 일치할 때만 토스 앱과 상세값의 일치를 확인한 선택 거래에 서명 티켓을 발급한다. 저장 직전 동일 목록·상세 원본 및 권한·revision·중복·제외 상태를 재검증하고 기존 원자적 저장·재조회 경로를 사용한다.
- 임의 반올림 허용치나 체결단가 역산은 없다. 이미 저장한 전량 체결의 목록값 차이는 상세 원본이 저장된 값과 일치하는 경우에만 기존 기록으로 인정하며 금융값을 갱신하지 않는다. 다른 원본 필드 불일치 및 부분 체결의 금액 불일치는 보류한다. 금융 저장 스키마와 기존 원장 계약은 유지한다.
- 격리 매매일지 집중 검사 25건 PASS. 선택 저장, 미선택 보존, 원본 변경·타 사용자 세션·변조·삭제 제외 차단, 원자적 다건 확정, 상세값 영구 보존 및 재동기화 중복 방지를 확인했다. 합성 Chrome 412px Purple, 750px White, 1280px OLED 전후 비교와 선택 상태·가로 넘침 없음 확인. 실제 토스 거래 비교 및 운영 저장은 PENDING이다.


## 매매일지 보류 주문 확인 — 2026-12-18

- 기준 main은 PR #449 병합 `a96345dd244853ff979262a26bc421778d2d7703`이다. 매수 비중 기간 연동 이미지 manifest는 `sha256:b917e30f6a160175047454605b86e7a003638aa6f0e39422b54bd6641d469f23`이다.
- 확인 필요 국내·해외 건수 버튼에서 현재 미수집 주문의 사유를 읽기 전용으로 재검증한다. 이전 실행 상태에는 건수만 보관하므로 과거 개별 사유를 복원하지 않는다. 현재 조회 범위와 접근 범위 오류를 표시하고, 계좌 수정·제외 관리 및 기존 동기화 경로로 연결한다.
- 신규 읽기 전용 진단 API는 세션, 기존 편집 티켓·revision, 계좌 매핑 및 원본 상세 검증을 사용한다. 주문번호·계좌번호·원본 응답은 반환하지 않는다. 사용자 입력으로 원본 체결 필드를 변경하지 않으며 저장·중복·제외·완료 기준 및 JSON 스키마는 유지한다.
- 합성 Chrome 412px Purple, 750px White, 1280px OLED에서 보류 건수 버튼, 사유 표시 및 확인 창의 가로 넘침 없음을 확인했다. 실제 보류 주문의 원인, 계좌 수정 및 재수집·영구 저장은 운영 사용자 검증 PENDING이다.


## 매수 비중 조회 기간 후속 작업 — 2026-12-18

- PR #448 병합 main `1af551cfa4f46e8024cf1bdf5ce5fb3a2e4e0f88`, GHCR manifest `sha256:e114c36f83cd86f79d6642f2b5500ae1500967f81c6e866631c3fa1e426568a8`. 사용자 Oracle 업데이트 후 오늘 거래 수집과 도넛 색상 변경·섹터별 전환 정상 동작을 확인했다. 화면의 확인 필요 주문은 별도 확인 대상이며 모든 과거 주문의 완전 수집을 의미하지 않는다.
- Desktop 후속 브랜치 `codex/journal-buy-chart-period`에서 매수 비중의 전용 날짜 선택을 제거하고, 상단 기간·단일 날짜 및 거래 목록 필터에 맞춰 합산하도록 변경했다.

## 자동 매매일지 운영 후속 후보 — 2026-12-18 (PR #448 병합 전 이력)

- PR #447은 main `af93c832f6e799630a7770050a18beacc4c57c7a`에 병합됐다. 사용자 Oracle 업데이트 후 오늘 거래가 수신되지 않는 현상이 보고됐다. 화면에 표시된 일반 실패 문구로 실제 provider 오류 원인은 확정할 수 없다.
- Desktop `codex/journal-daily-sync-and-buy-chart` 후보에서 자동 기록 기본 활성화, 수동 재시도 분리 및 오류 코드 보존, 검증된 주문의 분할 저장, 종목·섹터별 도넛과 기존 색상 편집을 연결했다. 격리 금융 집중 7건 PASS, 실제 운영 재확인은 PENDING이다.
- 기존 #447 호환 복구 전용 이미지 `c91ac4c5464e1eda1de4386bac72f580e14ea9ca`, manifest `sha256:0c605f9ade3036a84e1e2607edbe737d9645da7f256503d4925723404336d7e6`의 AMD64·ARM64 격리 스키마 검증 PASS. 운영 롤백 기준 전환 여부는 미확인이다. 이번 후보는 신규 금융 저장 필드를 추가하지 않았다.

## 자동 매매일지 Desktop 통합 후보 — PR #447 병합 전 이력

- Desktop의 `codex/journal-auto-donut-desktop`은 main `d35e9b297cfd927967a3eb61cdfaa40157b2beb6` 기준이다. 기존 후보 22개 파일은 이전 직후 SHA256과 tracked diff를 대조했다.
- 매매일지 JSON의 시장별 진행 상태에 계좌 귀속 검증값, 시작일, 마지막 완료 조회일·시각, 미체결 주문 재조회 시작일을 저장한다. 제외 해제 후 재조회 대상을 별도로 추적한다.
- 기존 412px·750px·1280px 합성 화면 증거를 재사용했다. 계좌 재개 안내는 기존 자동 기록 영역에서 별도 합성 Chrome 비교를 수행했다. Desktop 사용자 화면 승인과 운영 계좌 저장·예약·동시 실행은 PENDING이다.
- 격리 금융 집중 검증 4건 PASS. 합성 주문 61건·13페이지의 영구 저장, 50건 저장 후 다음 묶음 실패 및 재실행, 삭제와 상세 조회 경합·제외 해제·기존 계획과 메모 보존, 서명된 계좌 재개 API 및 stale revision·자동 기록 활성 상태·세션 거부·계좌 중복 매핑을 확인했다. 공급자 과거 주문 보존 기간은 HOLD다.
- 이전 엄격한 스키마는 확장된 문서를 읽을 수 없다. 운영 전 원본 보존과 확장 스키마를 읽을 수 있는 복구 이미지가 필요하다. 후보는 로컬 미커밋이며 GitHub 통합·GHCR·Oracle 적용은 대기 상태다.

### 계좌 범위 재개와 롤백

- 자동 기록을 끄고 계좌·가족 매핑을 확인한 뒤, 최신 records 편집 티켓으로 `PATCH /api/trade-journal/sync`에 `action: rebind_scope`를 요청한다. 모든 종합매매 계좌의 유일한 매핑이 필요하다. 새 범위는 KST 최근 7일부터 시작하고 동일 범위로 복귀하면 보관된 기준을 복원한다. 구 범위의 미수집 거래는 별도 확인한다.
- 기존 updater는 기준 이미지 ID로 컨테이너를 교체하고 Digest·mount·HTTP 및 정적 자산 응답을 검증한다. 매매일지 JSON 읽기·쓰기 호환성 검증은 포함하지 않는다. 이전 엄격한 스키마와 함께 자동 롤백이 성공해도 매매일지는 열리지 않을 수 있다.
- 운영 적용 전 스키마 호환 복구 이미지(예: 기존 운영 코드에 매매일지 호환 읽기·필드 보존·쓰기 차단을 적용한 이미지)를 별도 승인 아래 준비한다. Docker Actions에서 빌드 성공과 Manifest Digest를 확인하고 격리 문서의 거래·제외·진행 상태 보존을 확인한다. 자동 작업과 수동 쓰기를 중지한 뒤 호환 이미지를 배포한다. 장애 시 현재 데이터 경로와 이미지 Digest를 검증한 후 호환 이미지로 복구한다. 비호환 구 이미지만 있으면 매매일지 운영 복구는 HOLD다. 신규 필드를 제거하거나 예전 JSON으로 덮어쓰지 않는다.
- Desktop 제품 실행은 기존 대시보드_실행.cmd를 사용한다. 정상 제품 시작 시 사용자 자료 초기화·마이그레이션과 환율·종목 마스터 네트워크 동기화가 실행된다. 예약 작업은 별도 dispatcher 진입점이다. 화면 확인에는 기존 읽기 전용 tests/ui_preview.py와 journal=rebind 합성 fixture를 사용한다.
- 최소 금융 검증은 50건·10페이지 초과, 저장 묶음 중단 후 재실행, 삭제와 동기화의 두 실행 순서다. 영구 재조회로 중복·제외·메모·계획 보존을 확인한다.

## v2.1.25 개발 후보 — PR #424 병합 시점

- PR #424에서 두 시계열 축의 버킷 좌표 계산을 통합했다. 검증된 커밋 태그는 `a41f937`이며, [Docker 빌드](https://github.com/sagesaint84/wealth/actions/runs/49125465893)의 GHCR manifest digest는 `sha256:d036b2da86425c386497381ffbd4e0426fe6695803eeea2f2224787568368833`이다. 차트 관찰자 수명 변경은 재연결 검증 대기다.

## PR #422 병합 시점

- 제품 코드 기준 main은 `81fc99cdc89f5d73b125f75cba745846d001fb93`이다. [해당 빌드](https://github.com/sagesaint84/wealth/actions/runs/49119613091)의 커밋 태그는 `81fc99c`다. 시계열 축 갱신의 정적 검사를 통과했다. 화면에서 확대 직후 레이블과 축 위치는 확인 대기다.
- **이미지 선택 주의** — `ghcr.io/sagesaint84/wealth:2.1.25`의 AMD64·ARM64 이미지가 가리키는 커밋은 #388의 `cbcfa12e2d7b50a118bce05bdabb9440ef480d98`이다. 인덱스 digest는 `sha256:16090e8a7ba00f7d7ceaa50a8c0defa7c2c813da4175273109cd3f4bbc617803`이다. 버전 태그는 앱 버전이 바뀔 때 게시된다. 이후 변경이 포함된 이미지는 커밋 태그와 digest로 구별한다.

## PR #420 병합 시점

- 제품 코드 기준 main은 `acb95d7a96f4601cdc2f48aad6df871155351c24`다. 실현손익·배당은 입력 파서, 파일 업로드·샘플 응답, 폼 제출과 계좌 복원을 공유한다. IPO 과거자료와 화면은 같은 KST 기준일을 사용하고 시계열 축은 원화 축약 표시를 공유한다.
- #415–#420에서 변경한 Python AST, JS 구문, 호출 관계와 diff를 확인했다. 브라우저·실제 업로드·금융 데이터 회귀는 실행하지 않았다.
- 문서 작성 시점에 [#417 빌드](https://github.com/sagesaint84/wealth/actions/runs/49118476157)까지 확인했다. `ghcr.io/sagesaint84/wealth:8038ab0`의 manifest SHA256은 `91d63ae8d72169063cdc809489148e7898d1d7d3c0bd90b6c8f9e65061c39282`다. 이후 빌드는 [Actions](https://github.com/sagesaint84/wealth/actions/workflows/docker-publish.yml)에서 커밋별로 확인한다.
- [2026-10-28 운영 감사](#2026-10-28-운영-감사-기록--당시-wealth-v219-상태)에서 사용자 확인을 받은 버전은 v2.1.9다. 현재 Oracle 운영 버전은 별도로 확인하지 않았다.

## PR #413 병합 시점

- 확인한 main은 `748073fef5aa77955cb1f80bfac67928673ef90d`이다. 앱과 화면은 v2.1.25, 서비스 워커 캐시는 `wealth-cache-v2.1.25-release1`이다. 마지막 Git 버전 태그는 v2.1.19다.
- [Docker 빌드 및 게시](https://github.com/sagesaint84/wealth/actions/runs/49111582931)가 성공했다. GHCR에서 `ghcr.io/sagesaint84/wealth:748073f`의 manifest digest `sha256:2def328753483225ba7f2b9031fa9bbc45c6f9e6dbb224ab3f9099c6c811db50`를 확인했다. 이 값은 해당 커밋 기준이다.
- 이 빌드의 Oracle 반영 여부는 확인하지 않았다.
- #412·#413의 상태 메시지 공통화는 JS 구문과 변경 범위를 확인했다. 실제 화면의 오류 복원·미저장 입력 보존 및 금융 데이터 회귀는 확인 대기다. 미커밋 변경이 있는 `codex/timeseries-source-cache-owner`는 정리에서 제외했다.

## 이전 개발 기록

## v2.1.25 개발 후보 — 릴리스 버전 정합성

- 기준 main은 `0649a9fe4b0a4a443e35680092eb0d7c2382bb1d`다. 공모주 상장 상태·스팩 식별·종목 검색과 가계부 등록·수정·삭제 공통화가 병합됐다. [v2.1.25 변경 이력](../../../CHANGELOG.md#wealth-v2125--공모주-상태종목-검색-수정과-가계부-처리-공통화).
- 기존 집중 Chromium 검증에서 스팩 별칭 검색 6건, 실현손익 입력창 종료 시 응답 차단 8건, 가계부 저장·삭제 동등성을 확인했다. v2.1.25 후보 작업의 검증 범위는 버전 표기·서비스 워커 캐시 식별자·릴리스 문서의 정적 확인이다.
- 기준 main의 Docker 빌드·GHCR 푸시 작업이 성공했다. 해당 빌드의 앱 버전은 v2.1.24이며, v2.1.25 이미지 게시 상태는 확인 대기다. [GitHub Actions 실행 #47827313895](https://github.com/sagesaint84/wealth/actions/runs/47827313895).
- v2.1.25는 개발 후보다. 운영 문서에 기록된 마지막 확인 버전은 v2.1.9이며, 현재 Oracle 실행 버전은 이번 작업에서 확인하지 않았다. [운영 기록](../../README_OPERATIONS_ARCHIVE.md).

## v2.1.23 개발 후보 — 계좌 수정 이벤트 중복 제거

- PR #301 병합 기준은 2f489a2d5c29b6a3c653e60317e17d6c9fca635f이다. 증권 계좌 수정 클릭의 모달 초기화를 한 경로로 통합했다. 브라우저 동작과 화면 비교는 확인 대기다.

## v2.1.22 개발 후보 — 화면 탭 상태 공통화

- PR #300 병합 기준은 d81042cb7779e0aee8439922dbf615098b617801이다. 주식 차트 기간과 은행·부동산 탭의 선택 표시를 공통화했다. 후속 동작 및 화면 확인은 대기 중이다.

## v2.1.21 개발 후보 — 공통 UI 정리·초기 비밀번호 모달 안정화

- 기준 main `656def3d11b5998ba2d157ca928d429cbe527e40`에 [PR #298](https://github.com/sagesaint84/wealth/pull/298)의 공통 금액 입력과 [PR #299](https://github.com/sagesaint84/wealth/pull/299)의 공통 UI 정리가 포함됐다.
- 사용자 활성화 전 Escape로 초기 비밀번호 변경 모달이 닫히는 경로를 차단하고, 미사용 스타일과 증권사 화면의 숫자 표시 중복을 정리했다.
- 후속 검증은 강제·일반 모달의 동작과 영향받은 화면 비교에 집중한다. v2.1.21 태그, GHCR 게시 및 운영 반영은 확인 대기다.

## Income 기간·증권사 필터 책임 분리

- 배당·이자와 실현손익 필터를 분리한 [PR #296](https://github.com/sagesaint84/wealth/pull/296)이 main `add99d62b562e1adcac580f9fe62874132c28fad`에 병합됐다.

## 증권사 가져오기 기능 제어기 분리

- Toss WTS, KIS, NH·키움·KB의 가져오기 흐름을 분리한 [PR #295](https://github.com/sagesaint84/wealth/pull/295)가 main `44e952bc5e939941342ca8092f391203a8c56df7`에 병합됐다.

## 실현손익·배당 기능 제어기 분리

- 실현손익·배당 제어기를 분리한 [PR #294](https://github.com/sagesaint84/wealth/pull/294)가 main `80b7a8b145b8f06ce3a1bae95335f6c1dee88e70`에 병합됐다.

## HTTP 라우터 등록·의존성 조립 공통화

- 라우터 등록과 기존 Python 이름 연결을 분리한 [PR #293](https://github.com/sagesaint84/wealth/pull/293)이 main `b1467624f6ec91028f41c62473f690f159361d10`에 병합됐다.

## 증권사 가져오기 공통 처리·잠금 소유권 분리

- 증권사 가져오기 공통 처리와 잠금 생성을 분리한 [PR #292](https://github.com/sagesaint84/wealth/pull/292)가 main `bc831b10bb32eb860314a45a4a45678dcac6398a`에 병합됐다.

## 앱 초기화·백업 보안 공통화

- 앱 초기화와 백업 보안을 분리한 [PR #291](https://github.com/sagesaint84/wealth/pull/291)이 main `49b10efbfe240049dd7857169a9ee77676f0ee58`에 병합됐다.

## 잔여 HTTP 엔드포인트 모듈화

- 잔여 HTTP 엔드포인트를 라우터로 이전한 [PR #290](https://github.com/sagesaint84/wealth/pull/290)이 main `3604f228fd4f384c4a3e020dcd6fecf64b5e8091`에 병합됐다.

## 인증·세션·접근 제어 서비스 공통화

- 인증·세션 공통 서비스를 분리한 [PR #289](https://github.com/sagesaint84/wealth/pull/289)가 main `8be79a9fa934fc897a43a0bc9cf1c14a0ac612c4`에 병합됐다.

## 시세·환율 갱신 서비스 공통화

- 시세·환율 갱신을 공통 서비스로 옮긴 [PR #288](https://github.com/sagesaint84/wealth/pull/288)이 main `9cd3c89c4c5ad1d4f08f3c5c13d5b2d815e36b17`에 병합됐다.

## 대시보드·주식기록·배당 조회 공통화

- 대시보드 조립, 가족별 스냅샷, 배당 조회를 분리한 [PR #287](https://github.com/sagesaint84/wealth/pull/287)이 main `cec855c502bdc9899d1ac8fd60016bf80bdc82d5`에 병합됐다.

## 증권사 실현손익 계좌 매핑·출처 검증 서비스 분리

- KIS·NH·KB·키움의 실현손익 목적지 선택과 출처 검증을 공통화한 [PR #286](https://github.com/sagesaint84/wealth/pull/286)이 main `ba607a259399674873940cf40ffb20a245c825b0`에 병합됐다.

## 증권사 계좌 동기화 서비스 분리

- 5개 증권사와 전체 동기화 구현을 공통 서비스로 이전한 [PR #285](https://github.com/sagesaint84/wealth/pull/285)가 main `a0e4177794afb3be8cf8327ff48a4a1417abc307`에 병합됐다.

## 공모주 웹 액션 라우터 분리

- 공모주 액션 화면·실행·매도 연결 경로를 분리한 [PR #284](https://github.com/sagesaint84/wealth/pull/284)가 main `294b4ba193aec8c2833e55a35475f715a176cbfe`에 병합됐다.

## 로그인·인증·비밀번호 라우터 분리

- 로그인·인증·비밀번호 경로 8개를 분리한 [PR #283](https://github.com/sagesaint84/wealth/pull/283)이 main `e90b7ad61cfaafdb501658dda501107d436ce653`에 병합됐다.

## 금융소득·세금 시뮬레이션 API 라우터 분리

- 배당 혜택 미리보기와 금융소득 API 6개를 분리한 [PR #282](https://github.com/sagesaint84/wealth/pull/282)가 main `04e282551e4ff1f41198f56d09b1df29e21b2abd`에 병합됐다.

## 시장 데이터·환율·시세 API 라우터 분리

- 시장 조회 3개와 환율·시세 갱신 2개를 분리한 [PR #281](https://github.com/sagesaint84/wealth/pull/281)이 main `bd986e9fe9962f5226f3347314aba5c01e503f46`에 병합됐다.

## 데이터 전송·데모·초기화 API 라우터 분리

- 가져오기·내보내기·백업 복원 4개와 데모·초기화 2개를 분리한 [PR #280](https://github.com/sagesaint84/wealth/pull/280)이 main `067a697dc7000ab6faa1274ce89fd5e41446bfa7`에 병합됐다.

## 자산기록·자산계획·색상 설정 API 라우터 분리

- 자산계획 2개, 색상 설정 2개, 자산기록 5개를 분리한 [PR #279](https://github.com/sagesaint84/wealth/pull/279)가 main `e1cfaec23642972e3d2436726d6041a0c88b3587`에 병합됐다.

## 사용자 OpenAPI·관리자 사용자 API 라우터 분리

- 사용자 OpenAPI 설정 4개와 관리자 사용자 관리 4개를 분리한 [PR #278](https://github.com/sagesaint84/wealth/pull/278)이 main `7fd2dad0f699334952c1644161486452ae559e67`에 병합됐다. GHCR 빌드 결과는 확인 대기 중이다.

## KFTC 오픈뱅킹·KRX API 라우터 분리

- KFTC 오픈뱅킹 API 9개와 KRX 사용자 인증정보 API 4개를 분리한 [PR #277](https://github.com/sagesaint84/wealth/pull/277)이 main `283ce886bacd4a4eddac3e47486a33085e24adfd`에 병합됐다. GHCR 빌드 결과는 확인 대기 중이다.

## 알림·설정·외부 연동 API 라우터 분리

- 알림·설정 API 12개와 외부 연동 API 10개를 분리한 [PR #276](https://github.com/sagesaint84/wealth/pull/276)이 main `25576ca14d4a2469638eb46072f5d3dea5dfff28`에 병합됐다.

## Toss WTS 설정·로그인·세션 관리 API 라우터 분리

- 설정 조회·저장, 로그인·QR, 세션 상태·연장 API 9개를 분리한 [PR #275](https://github.com/sagesaint84/wealth/pull/275)가 main `0d767faaeb0e5f20f0d2c9ce22cdf848c4e61a19`에 병합됐다.

## Toss WTS 가져오기 API 라우터 분리

- 세션 준비·확인, 실현손익, 배당·이자 API 8개를 분리한 [PR #274](https://github.com/sagesaint84/wealth/pull/274)가 main `1ef9ac13db769599d97cbf05b6c150378e00db14`에 병합됐다.

## 증권사 실현손익·계좌 동기화 API 라우터 분리

- 실현손익 API 16개를 분리한 [PR #272](https://github.com/sagesaint84/wealth/pull/272)가 main `312d99513de3291252058a09d8426d9dac77f6d6`에 병합됐다. [Actions #45968154908](https://github.com/sagesaint84/wealth/actions/runs/45968154908) SUCCESS. GHCR `312d995` manifest digest는 `sha256:983f38cf23faafb8c69597cd60a15b8c886c9967e008e928b4b764d955034d84`이다.
- 계좌 동기화 API 6개를 분리한 [PR #273](https://github.com/sagesaint84/wealth/pull/273)이 main `1f3a4ec4b378d203d74bdb656529f1d90de3ce05`에 병합됐다. [Actions #45973797280](https://github.com/sagesaint84/wealth/actions/runs/45973797280) SUCCESS. GHCR `1f3a4ec`와 확인 시점의 `latest` digest는 `sha256:03d7437945c98cb00ee46d2e33bfa9e2ce274cac18a8a9cc967b5f7e3f9aca64`로 일치했다.

## v2.1.20 — IPO 시장·청약 API 라우터 분리

- IPO 시장·과거자료 6개와 청약·계좌·배정·매도 연결 12개를 이전했다. [PR #271](https://github.com/sagesaint84/wealth/pull/271)이 main `2f2e0cb0d594b2faf057a106e8a39e53b703baf9`에 병합됐다.
- [Actions #45949373116](https://github.com/sagesaint84/wealth/actions/runs/45949373116) SUCCESS. GHCR `2.1.20`, `2f2e0cb`의 manifest digest는 `sha256:3d81cf0ca516a3eb13c6ac368cf686e49f6ba3079de4b186638cb3ac8bd2265c`로 일치한다. Oracle 운영 상태는 이번 확인 범위에 포함되지 않았다.

## v2.1.19 — 실제 배당·실현손익 API 라우터 분리

- [PR #270](https://github.com/sagesaint84/wealth/pull/270) 병합 완료. main `dc456df9c880d0334330ce8b94eddba5483ee186`에 annotated Git 태그 `v2.1.19`를 게시하고 작업 브랜치와 worktree를 정리했다.
- [Actions #45836504231](https://github.com/sagesaint84/wealth/actions/runs/45836504231) SUCCESS. GHCR `latest`, `2.1.19`, `dc456df`의 manifest digest는 빌드 기록의 `sha256:c440a818e114caa08e059454cd9dfd7ba4cc96005261b000078c007cf6e31d8a`와 일치한다. Oracle 운영 배포는 실행하지 않았다.
- 실제 라우트와 OpenAPI 각 18개, 미인증 차단, 버전 검사 PASS. Windows 금융 집중 검증 13건 PASS. 실제 인증된 파일 저장과 외부 환율 조회는 검증 범위 밖이었다.

## v2.1.18 — 계좌·보유종목·가족 API 라우터 분리

- [PR #269](https://github.com/sagesaint84/wealth/pull/269) 병합 완료. main `6965bfc9a121dfd51ece38737ccdd3f98c2bfd4f`에 annotated Git 태그 `v2.1.18`를 게시하고 작업 브랜치와 worktree를 정리했다.
- [Actions #45825483768](https://github.com/sagesaint84/wealth/actions/runs/45825483768) SUCCESS. GHCR `latest`, `2.1.18`, `6965bfc`의 manifest digest는 빌드 기록의 `sha256:dfccb4c57d98c5434fc7f190c82f6fbc04b83bedeab29d1cda393a3a459380d0`와 일치한다. Oracle 운영 배포는 실행하지 않았다.
- 실제 라우트와 OpenAPI 각 17개, HoldingCreate 스키마, 미인증 차단, 버전 검사 PASS. Windows 집중 검증 14건과 하위 검증 4건 PASS.

## v2.1.17 — 비증권 자산 API 라우터 분리

- [PR #268](https://github.com/sagesaint84/wealth/pull/268) 병합 완료. main `4d8b3562929afcfec0a99f3ac4bd505a645e7ce8`에 annotated Git 태그 `v2.1.17`를 게시하고 작업 브랜치와 worktree를 정리했다.
- [Actions #45805584264](https://github.com/sagesaint84/wealth/actions/runs/45805584264) SUCCESS. GHCR `latest`, `2.1.17`, `4d8b356`의 manifest digest는 빌드 기록의 `sha256:1b335d63aca5f32588934e0136268cfdc9c87215f1a41915a01ee02abc0b76f2`와 일치한다. Oracle 운영 배포는 실행하지 않았다.
- 실제 라우트와 OpenAPI 각 27개, 미인증 차단, Windows 집중 검증 7건 PASS. 부동산 매각 실제 저장과 KB 외부 시세 호출은 집중 검증 범위 밖이었다.

## v2.1.16 — 가계부 API 라우터 분리

- [PR #267](https://github.com/sagesaint84/wealth/pull/267) 병합 완료. main `387d6d7cd0ee8ad8752d9850f2aee26594997540`에 annotated Git 태그 `v2.1.16`를 게시하고 작업 브랜치와 worktree를 정리했다.
- [Actions #45618955692](https://github.com/sagesaint84/wealth/actions/runs/45618955692) SUCCESS. GHCR `latest`, `2.1.16`, `387d6d7`의 manifest digest는 빌드 기록의 `sha256:ab4dcf20a61ec4054dc8b7d4089a6fff0229441a9976cd5ad07fb30815271429`와 일치한다. Oracle 운영 배포는 실행하지 않았다.
- 가계부 라우트 24개와 OpenAPI 24개, 미인증 요청 401 확인. Windows 금융 API 집중 검증 6건 PASS.

## v2.1.15 — 연금·IRP 세액공제 공통 모델

- [PR #266](https://github.com/sagesaint84/wealth/pull/266) 병합 완료. main `8ad12058bc3777de1b6305daded82ff6fcde3dbb`에 annotated Git 태그 `v2.1.15`를 게시했다. 작업 브랜치와 worktree를 정리했다.
- [Actions #45611320501](https://github.com/sagesaint84/wealth/actions/runs/45611320501) SUCCESS. GHCR `latest`, `2.1.15`, `8ad1205`의 manifest digest는 `sha256:2468a69af95c0884508c0d35f6b648b4c4ce32a2980a8a4e0379b20a34f1a2a3`로 일치했다. Oracle 운영 배포는 실행하지 않았다.
- Windows 집중 검증 12건과 하위 검증 15건 PASS.

## v2.1.14 — 가족별 자산 요약 모델과 화면 렌더링

- 가족별 자산 선택과 집계는 기존 대시보드 모델이 담당한다. 기존 투자 요약 View는 카드 DOM을 갱신하며 앱은 기존 공개 진입점과 HOME 이벤트를 연결한다.
- [PR #265](https://github.com/sagesaint84/wealth/pull/265) 병합 완료. main `bc8465c55b4f6761d12a685292152d7dbfebb5ad`에 annotated Git 태그 `v2.1.14`를 게시했다.
- [Actions #45595543061](https://github.com/sagesaint84/wealth/actions/runs/45595543061) SUCCESS. GHCR `latest`, `bc8465c`, `2.1.14`의 manifest digest가 빌드 로그의 `sha256:1d142d7402ddf0dc82746bc68540097161cca0f4c6ea4192291db419d1fd23d2`와 일치했다. Oracle 운영 배포는 실행하지 않았다.
- Windows 집중 검증 6건 PASS. Fold7 412px·750px 화면 검증은 대기 중이며, 작업 브랜치와 worktree 정리를 완료했다.

## v2.1.13 — 공통 API와 시작 데이터 로딩

- 공통 API 클라이언트가 요청·응답 처리, GET 중복 제거, 캐시와 읽기 세대를 소유한다. 시작 읽기 제어기는 인증 상태·화면 가시성에 따른 보조 조회와 계측을 소유한다.
- [PR #264](https://github.com/sagesaint84/wealth/pull/264) 병합 완료. main `328f5d735a61ac7e6ec203e8b3429433c5e63304`에 annotated Git 태그 `v2.1.13`을 게시했다.
- [Actions #45582763356](https://github.com/sagesaint84/wealth/actions/runs/45582763356) SUCCESS. GHCR `latest`, `328f5d7`, `2.1.13`의 manifest digest는 `sha256:a3c3e9453a40ef8fcf2b4466ce19ecb903e845d2a829fe7e1ceded46e3497596`로 일치했다. Oracle 운영 반영은 사용자 확인 대기다.
- Windows 집중 검증 8건 PASS. 작업 브랜치와 worktree 정리를 완료했다.

## v2.1.12 — 전역 클릭 위임과 분할 날짜 입력

- [PR #263](https://github.com/sagesaint84/wealth/pull/263) 병합 완료. main `d9f620d3e1a4952ecdc5f8d9bf21a17d16877a58`에 annotated Git 태그 `v2.1.12`를 게시했다.
- [Actions #45553171166](https://github.com/sagesaint84/wealth/actions/runs/45553171166) SUCCESS. GHCR `latest`, `d9f620d`, `2.1.12`의 게시 시점 manifest digest는 `sha256:3ba793d9ef5bee85c309cfdcdeb5c2d41c754f1c74fa13fc9e407ba890aef2eb`로 일치했다. Oracle 운영 반영은 사용자 확인 대기다.
- 합성 Chrome 1280px·390px에서 전역 클릭, 분할 날짜와 한글 조합 집중 검사 2건 PASS. 작업 브랜치와 worktree 정리 완료.

## v2.1.11 — 앱 셸과 릴리스 일관성

- 앱 셸이 공통 다이얼로그·입력 이벤트, 테마·PWA, 화면 전환과 부트스트랩을 연결한다.
- [Issue #182](https://github.com/sagesaint84/wealth/issues/182) 정책에 따라 GHCR 버전 태그는 직전 main 대비 APP_VERSION 증가 시에만 게시한다.
- [PR #262](https://github.com/sagesaint84/wealth/pull/262) 병합 완료. main `d6987cb22c9ab097a4478ffb2738a0c8efba19cb`에 Git 태그 `v2.1.11`을 게시했다.
- [Actions #45538636442](https://github.com/sagesaint84/wealth/actions/runs/45538636442) SUCCESS. GHCR `latest`, `d6987cb`, `2.1.11`의 게시 시점 manifest digest는 `sha256:802303deec6f88c7f69f3f05b473407c62a4b8ad4ed93ac54b40a7e43d8463aa`로 일치했다. Oracle 운영 반영은 사용자 확인 대기다.
- [Issue #206](https://github.com/sagesaint84/wealth/issues/206) 양쪽 Toss WTS 날짜의 KST 최근 30일 기본값과 화면 전환 후 수동 날짜 보존은 합성 Chrome 1280px·390px에서 PASS다. 운영 화면 확인은 PENDING이다.

## v2.1.10 — 사용자 접근 및 자격증명 제어기 릴리스

- [PR #260](https://github.com/sagesaint84/wealth/pull/260) 사용자 접근·자격증명과 [PR #261](https://github.com/sagesaint84/wealth/pull/261) GHCR 버전 태그가 main `e0e93deec1ad9ca2b8316cd768d82dbe468041fe`에 반영됐다.
- Git 태그 `v2.1.10` 게시 완료. [Actions #45479870999](https://github.com/sagesaint84/wealth/actions/runs/45479870999) SUCCESS. GHCR `latest`, `e0e93de`, `2.1.10`의 게시 당시 manifest digest는 `sha256:690edc10225a4a510086e758cf423b31d3d3b67429e178371aa49ff9cfdfc767`이다. Oracle 운영 반영은 사용자 확인 대기다.

## 투자 화면 기능 제어기

- [PR #259](https://github.com/sagesaint84/wealth/pull/259) Squash Merge 완료. main `a877df14cd115ff8f278ca498bb6c0b48e18035f` 반영. [GHCR #45471397430](https://github.com/sagesaint84/wealth/actions/runs/45471397430) SUCCESS, manifest digest `sha256:a71f8146cd535c7183c49efe099453b47221e6d08a7a9a224206d6639850335f`. 작업 브랜치와 worktree 정리를 완료했다. Oracle 운영 배포 미실행.

## 배당·이자와 실현손익 기능 제어기

- [PR #258](https://github.com/sagesaint84/wealth/pull/258) main `d114f54979e1bd1092556eadcaa5457464e7248d` 반영 완료. [GHCR #45464788158](https://github.com/sagesaint84/wealth/actions/runs/45464788158) SUCCESS. 작업 브랜치와 worktree 정리 완료.

## 자산·계좌 제어기 분리 — 2026-11-25 KST

- 증권사 가져오기 [PR #256](https://github.com/sagesaint84/wealth/pull/256)이 main `4d100a2fa30cdb42ca33c3cf161d9f54e455feb7`에 반영됐다. [GHCR #45416863394](https://github.com/sagesaint84/wealth/actions/runs/45416863394)는 SUCCESS이며 manifest digest는 `sha256:d9d39fde4c796cdcff6491d0ee2ada87a2079c1ad2d260a370aa32ce429c1252`다.
- [PR #257](https://github.com/sagesaint84/wealth/pull/257)이 main `e2a11ddf6c77aa3758e4e59715a9b2850d5008e5`에 반영됐다. [GHCR #45447094121](https://github.com/sagesaint84/wealth/actions/runs/45447094121) SUCCESS, manifest digest `sha256:2450c28d818cd1933378f60fed83ac1ccb3728947ca11af6fe147e6fe0c987b7`. 작업 브랜치와 worktree를 정리했으며 Oracle 배포는 수행하지 않았다.

## 가계부 기능 제어기 통합 — 2026-11-24 KST

- [PR #255](https://github.com/sagesaint84/wealth/pull/255)가 main의 `c300ecbe1cd165afaaba42fd812d6e09181891af`에 병합됐다. 월·연간 조회 범위와 진행 중 요청 공유, 오래된 응답 무효화를 한 제어기에 통합했다.
- 기존 테스트를 새 모듈 소유자에 연결하고 합성 미리보기 목록에 제어기를 추가했다. 정적 검사와 읽기 전용 Chromium 탐색·모달 비교를 마쳤다. 실제 저장·정산·가져오기 확정의 동적 검증은 PENDING이다.
- [GHCR #45398570493](https://github.com/sagesaint84/wealth/actions/runs/45398570493)가 해당 main SHA에서 SUCCESS였다. Oracle 배포는 수행하지 않았다.

## 현재 운영 상태 — 2026-11-03 KST

이 절은 2026-11-03 KST 작성·검증 당시 운영 상태의 기준 기록이다. 이후 PR #195 제출·병합 결과는 [GitHub PR #195](https://github.com/sagesaint84/wealth/pull/195)에서 확인한다. 아래 날짜별 개발 후보·PENDING·미배포 기록은 당시 상태이며 현재 상태로 승계하지 않는다.

| 항목 | 확인 결과와 근거 |
|---|---|
| 앱 버전 | **v2.1.9 유지**. M1·M2에서 금융 계산·API·DB 계약 변경 없음 |
| M1·M2 운영 검증 기준 main SHA | `f330dbeb50e1831968a1be7216954f602e992dc2`. 운영 실행 SHA 일치는 아래 사용자 제공 운영 확인 근거에 따른다. 향후 PR #195 병합 커밋과 구분한다 |
| M1 Button | [PR #196](https://github.com/sagesaint84/wealth/pull/196) MERGED. 상단 시세 갱신·계좌 동기화 두 native button이 공통 opt-in 규칙 재사용 |
| M2 SectionHeader | [PR #197](https://github.com/sagesaint84/wealth/pull/197) MERGED. 실현손익·배당금 두 헤더가 공통 규칙 재사용. M1 계약 보존 |
| QA 통합 | [#198](https://github.com/sagesaint84/wealth/pull/198) NAVER/Npay 합성 CI, [#199](https://github.com/sagesaint84/wealth/pull/199) 배당 startup readiness, [#200](https://github.com/sagesaint84/wealth/pull/200) IPO 달력 표시 월 수정 모두 MERGED |
| 문서 PR | **2026-11-03 작성·검증 당시:** [#195](https://github.com/sagesaint84/wealth/pull/195) Draft, `codex/v219-postdeploy-docs` HEAD `58e276e91a62a522700a14630302ba271354dcb6`. 기존 문서 8개 미커밋 수정 중. commit/push/merge 미실행 |
| 자원 정리 | 승인 13개 중 **12개 삭제 완료 / 1개 HOLD**. **1차 정리 완료 시점** 원격 브랜치 **3개**, 로컬 worktree **27개**. Oracle 정리는 **HOLD·미실행** |
| M3 Card | 기존 로컬 개발 후보·검증 증거 보존. 최신 main 통합 및 통합 후 검증 전, 운영 미반영 |
| 공통 CSS revision | `2.1.9-m1-m2-ui1` — 앱 버전과 별도 관리 |
| Oracle 실제 화면 | **사용자 정상 확인**. 2026-11-03 KST 시스템 업데이트 화면에서 실행 SHA·이미지 Digest 일치 및 실제 화면 정상 확인을 제공함. 이번 문서 작업에서 서버 직접 조회·배포는 하지 않음 |

### 검증 근거와 한계

- **Windows 통합:** 사용자 실행 Model **8/8 PASS**, Compatibility **2/2 PASS**, Chromium UI **4/4 PASS**, Native crash 미검출. 기존 증거를 재사용하며 이번 문서 작업에서 테스트를 반복하지 않는다.
- **GitHub CI:** PR #197 HEAD `8e753496f2d7642c6ff208f486182d513a791cf1`의 **4개 workflow / 6개 job SUCCESS**를 읽기 전용으로 확인했다. [IPO](https://github.com/sagesaint84/wealth/actions/runs/41473951113) **310 PASS + 3 subtests PASS**, [Static transport](https://github.com/sagesaint84/wealth/actions/runs/41473951202) **642 PASS**, [Toss WTS](https://github.com/sagesaint84/wealth/actions/runs/41473951115) amd64·arm64 SUCCESS, [System update](https://github.com/sagesaint84/wealth/actions/runs/41473951292) isolated Docker·synthetic web/IPC SUCCESS다. 이 결과를 향후 문서 PR의 새 HEAD CI 결과로 주장하지 않는다.
- **GHCR:** main `f330dbeb50e1831968a1be7216954f602e992dc2`의 [build-and-push 41477835622](https://github.com/sagesaint84/wealth/actions/runs/41477835622) SUCCESS. 빌드 로그의 멀티아키텍처 manifest 및 `containerimage.digest`는 `sha256:adfc1c215cde190d2d4394916c726b03e51350d906d687d0595472ef7d683cde`다. 사용자 입력의 `sha256` 축약값을 임의 보완한 것이 아니라 해당 빌드 로그에서 확인했다. 운영 화면의 전체 Digest를 Codex가 별도로 직접 읽은 것은 아니며, 운영 일치 판정은 사용자 제공 근거다.
- **시각 증거:** 자동 **3폭(412/750/1280px) × 3테마(Purple/White/OLED) 전후 이미지 증거는 PENDING**이다. 사용자 운영 화면 정상 확인과 자동 전체 매트릭스 증거를 구분한다. 실제 Pretendard/Tossface glyph·fallback의 독립 검증도 미완료로 보존한다.
- **IPO 이력:** 과거 표시 월과 선택 날짜 불일치로 발생한 CI 실패는 당시 HEAD의 기록이다. 이후 [PR #200](https://github.com/sagesaint84/wealth/pull/200)의 달력 월 선택 수정과 [PR #198](https://github.com/sagesaint84/wealth/pull/198)의 NAVER/Npay 합성 CI 계약이 main에 반영됐다. 새 통합 CI의 위 PASS와 과거 실패를 구분하며, 합성 CI가 네이버 실시간 수집 성공을 증명한다고 해석하지 않는다.

### 보존·배포 정책과 후속 사항

- 기존 정상 rollback 이미지는 보존한다. 이번 작업에서 이미지·실제 금융 데이터·설정·Compose·서버 권한을 수정하거나 삭제하지 않는다. 아래 Issue #189 기록은 2026-10-28 감사 당시의 사실이며 현재 rollback 상태를 새로 조회했다는 뜻이 아니다.
- 불필요한 ZIP/TAR·전체 저장소 사본·중복 TEMP 보고서·반복 PNG를 만들지 않는다. 이전 코드 복원에는 Git 이력과 기존 GitHub/GHCR 이미지·보호된 rollback을 우선 사용한다.
- 777 권한으로 보고된 기존 Compose 파일은 별도 보안 개선 대상으로 남긴다. 이번 문서 작업에서 권한을 변경하지 않는다.
- main push는 기존 Docker workflow에 따라 새 GHCR 빌드를 유발한다. ReleaseVerifier의 최신 main·성공 빌드 계약을 유지하며, 문서 전용 발행 정책 변경은 별도 설계·승인 대상이다. PR #195 commit/push/PR 변경/merge 및 운영 배포는 이번 작업에 포함하지 않는다.
- M3 이후는 기존 후보와 공통 구현을 먼저 감사하고 한 책임·한 소유 위치·여러 실제 호출자의 재사용을 기준으로 진행한다. [단계별 계획](../../ROADMAP.md)을 따른다.

### 2026-11-03 자원 1차 정리 결과 — 12개 삭제 / 1개 HOLD

사용자 승인된 3개 그룹, 총 13개 대상만 정리했다. 실행 직전 SHA·병합 상태·파일 내용 등 해당 안전 조건을 통과한 대상만 삭제했으며 추가 자원 정리는 하지 않았다.

| 그룹 | 실제 결과 |
|---|---|
| 원격 브랜치 | **PASS — 5개 삭제**. 아래 표의 삭제 직전 SHA와 PR 병합 상태 확인 후 일반 branch 삭제 |
| 로컬 QA worktree | **부분 완료 / HOLD — 2개 삭제, 1개 보호**. 삭제 대상은 clean·main 포함·미추적/무시 파일 및 진행 중 작업 없음 확인 후 강제 옵션 없이 제거 |
| TEMP 중복 소스 | **PASS — 지정 폴더 5개 삭제**. 각각 보존 ZIP의 751개 경로·크기·SHA256과 일치 |
| 보호 범위 | 보호 worktree **26개 파일 해시 불변**, 로컬 branch 전부 보존. 기존 ZIP·manifest·로그·테스트/PNG 증거 보존 |

#### 삭제한 Git 자원과 잔여 참조

| 병합 PR | 삭제한 원격 브랜치 | 삭제 직전 SHA |
|---|---|---|
| #196 | `codex/m1-shared-button` | `708de38f9a77b1fc1d5ce432e138dd38ffd011d7` |
| #197 | `codex/m2-shared-section-header` | `8e753496f2d7642c6ff208f486182d513a791cf1` |
| #198 | `codex/qa-ipo-primary-ci-contract` | `ac1a08da5521a0b3d6e3c7ac1db2e009c7bb18ac` |
| #199 | `codex/qa-dividend-startup-readiness` | `5fb86c3cdba3ca11b0899246594285fa6d119aae` |
| #200 | `codex/qa-ipo-calendar-month-anchor` | `0fa6a629c9168fc1008f8f1a9dfbda54060459a3` |

- 로컬에서는 `~/.codex/worktrees/qa-ipo-primary-ci-contract/wealth`와 `~/.codex/worktrees/qa-ipo-calendar-month-anchor/wealth`만 삭제했다. 연결된 로컬 branch는 삭제하지 않았다.
- 2026-11-03 1차 정리 완료 시점의 잔여 원격 branch **3개**는 `main`, `codex/v219-postdeploy-docs`, `codex/qa-native-windows-stage-a`다. 같은 시점 로컬은 **27 worktree / 28 branch**이며 dirty **15개**를 보존했다.
- **HOLD 1개:** `~/.codex/worktrees/qa-dividend-startup-readiness/wealth`는 M3 미리보기의 `wealth-m3-pnl-preview-contract-5d8896160c4d45398a9c130bce4e47c2/SOURCE_MANIFEST.json` 및 `wealth-m3-card-preview-preparation-2a95dea9e0ea48c2bade00555b297b5e/SOURCE_MANIFEST.json`에서 참조하므로 보존했다. 두 manifest는 사용자 TEMP 아래의 기존 파일이며 임의 수정하지 않는다.
- M1 자동 캡처 참조 worktree와 원래 M2 worktree는 이번 로컬 삭제 대상이 아니다. `m2-integration-submit-e77a6ace02ff/wealth`의 detached HEAD `d92bf4be45857871862f12896027c885b2221e7b`, MERGE_HEAD `892e745695e4791ec5ab47e78c0b6ff8d5539829` 및 736개 status 불일치 재현 상태도 보존했다.
- clean이어도 main 미포함 독립 이력이 있는 `issue186-ghcr-redirect`, `issue189-stale-rollback`, `v212-home-initial-flash-fix`, `v216-remove-section-collapse`, `v217-cnn-relay`, `v217-release-integration`, `v218-ui-ux-ipo-integration`, `v219-ui-ux-polish`는 보존한다. M3 Card·Foundation/Stock/Phase/손익 후보·문서 PR #195 미커밋 변경·Stage A도 그대로 유지한다.

#### 삭제한 TEMP 사본과 용량 해석

삭제한 정확한 사본은 사용자 TEMP의 `wealth-m2-main-integration-0287db87d8784882a4694d8653e43ac7/{baseline,candidate}`와 `C:/Users/Public/Documents/ESTsoft/CreatorTemp/` 아래 `wealth-m2-original-restore-ba1x1wo3`, `wealth-m2-integration-restore-_0b20d1l`, `wealth-m2-submit-tree-restore-aex_2v8c`다. 상위 폴더·기존 ZIP·manifest·로그는 삭제하지 않았다.

- 삭제 파일 전체의 논리 크기: **73,968,143 bytes (70.54 MiB)**. 이 중 TEMP 사본 5개는 **52,854,327 bytes (약 50.4 MiB)**다.
- C: 여유 공간은 **104.73 MiB 증가**로 관측됐다. 다른 시스템 활동을 포함할 수 있으므로 이를 이번 삭제만의 정확한 디스크 회수량으로 단정하지 않는다. 원격 branch 삭제를 공유 Git 객체 회수량으로 환산하지 않는다.
- 이전 읽기 전용 분류에서 측정한 약 **1.99 GiB**는 223개 최상위 조사 항목의 파일 논리 길이였으며 삭제 승인량·실제 회수량이 아니다. 기존 `wealth-qa-313` 및 소유권·사용 여부 미확정 환경은 보존한다.
- 새 ZIP/TAR·백업·저장소 사본·중복 보고서·반복 테스트/PNG 생성은 없었다. Windows PASS 로그/JUnit, Native Crash 및 캡처 실패 증거, M3 실제 PNG와 사용자 시각 승인 예외 기록을 유지한다.

#### Oracle 및 후속 승인 경계

**Oracle 정리=HOLD·미실행.** 확정된 접속 대상·인증 연결 수단이 없어 이번 정리에서는 현재/rollback 이미지, updater 참조 및 다른 컨테이너 사용 여부를 조회하지 못했다. 예상 회수량도 미확인이다. 사용자 제공 운영 정상 확인과 별개이며 과거 감사 수치를 현재 값으로 재사용하지 않는다. 서비스·금융 DB·설정·state·권한·이미지는 변경하지 않았다.

다음 단계는 PR #195 문서 검토·통합 승인과 M3 기존 후보의 최신 main 통합 범위 검토다. 남은 worktree 참조 해소와 Oracle 정리는 별도 판단 대상으로 유지한다. 이번 문서 갱신은 추가 삭제·commit/push/merge·배포를 수행하지 않는다.

## 과거 운영·개발 기록

이하의 현재·최신·미배포·HOLD 표현은 각 기록 작성일 기준이다. 현재 판정은 위 2026-11-03 절을 따른다.

## 2026-10-28 운영 감사 기록 — 당시 Wealth v2.1.9 상태

**현재 운영 앱 APP_VERSION=2.1.9. Oracle 실제 화면 사용자 확인 완료는 사용자 보고에 근거한다.** Issue #189의 현재 이미지·rollback 상태는 별도 읽기 전용 감사로 확인했으며, 이번 문서 갱신에서 운영 서비스·이미지·state는 변경하지 않는다.

GitHub에서 직접 확인한 릴리스 이력(annotated 태그의 원격 역참조 SHA도 일치):

| 버전·태그 | 병합 PR | 정확한 병합 커밋 |
|---|---|---|
| v2.1.7 | [#192](https://github.com/sagesaint84/wealth/pull/192) | `c03256dcb8b0ece7c558637c94e7cc0aa422426d` |
| v2.1.8 | [#193](https://github.com/sagesaint84/wealth/pull/193) | `72a7b0c97bfa6e94e6d5b38d9710c2439d9c4dd7` |
| v2.1.9 | [#194](https://github.com/sagesaint84/wealth/pull/194) | `4c62a5e8ef2e65d98d835a5e8a70c534ccf53f3d` |

- **직접 검증한 CI:** v2.1.9 PR HEAD `031ab646513fccbc615ab0cd6e6655667e0281d9`의 Linux CI **4/4 SUCCESS**. [Static transport](https://github.com/sagesaint84/wealth/actions/runs/40627717046) **642 PASS / SKIP 0**, 기존 경고 1건, 실제 Chromium/SKIP 금지 검증 단계 성공. [IPO](https://github.com/sagesaint84/wealth/actions/runs/40627717081), [Toss WTS](https://github.com/sagesaint84/wealth/actions/runs/40627717113), [System update](https://github.com/sagesaint84/wealth/actions/runs/40627717108)도 SUCCESS. 이는 해당 릴리스 코드의 결과이며 새 문서 PR HEAD의 결과로 승계하지 않는다.
- **직접 검증한 GHCR:** [docker-publish run 40636503851](https://github.com/sagesaint84/wealth/actions/runs/40636503851)의 build-and-push SUCCESS 및 checkout SHA `4c62a5e8ef2e65d98d835a5e8a70c534ccf53f3d` 확인. 이 작업에서 이미지 발행/태그 변경/설치를 실행하지 않는다.
- **중복 통합 정리:** [#190](https://github.com/sagesaint84/wealth/pull/190)·[#191](https://github.com/sagesaint84/wealth/pull/191)은 #192 통합 및 #193/#194 후속 변경 감사 후 **미병합 CLOSED**. 삭제 승인된 원격 feature 브랜치 7개를 정리해 이번 문서 브랜치 생성 전 원격에는 main만 남았다. 이 문서 Draft 제출 시 문서 브랜치/PR은 새로 추가되며, 이전의 열린 PR 0개 상태와 구분한다. 로컬 보호 브랜치·worktree·증거는 삭제하지 않는다.
- **남은 Issue:** [#178](https://github.com/sagesaint84/wealth/issues/178)은 미국 CNN 비공식 중계 완료 / 한국 시장심리 출처·이용조건·산식 별도 검토로 OPEN. [#182](https://github.com/sagesaint84/wealth/issues/182)는 태그 보완 완료, 문서·배포 정책 후속 설계로 OPEN. [#189](https://github.com/sagesaint84/wealth/issues/189)는 **Oracle 읽기 전용 감사에서 현재·rollback 이미지 존재 및 SHA/digest/image ID 일치를 확인해 CLOSED** 처리했다. worker ACTIVE, 진행 중/rollback_failed 0, 마지막 install succeeded/confirmed, 디스크 여유 29.75 GiB로 현재 누락 참조 해제 조치는 불필요하다. **maintenance 모듈은 호스트 미설치·도구 미실행**이며, 도구로 참조를 해제해서 해결한 것이 아니다. 과거 누락 참조 기록은 당시 이력으로 보존한다.
- **검증 한계 보존:** 전체 pytest=NOT_RUN. 과거 DAY 간헐 실패 원인=UNCONFIRMED. 이후 집중/CI PASS를 원인 해결 또는 단순 flaky 확정의 근거로 사용하지 않으며 과거 실패 로그·JUnit과 아래 당시 판단을 보존한다.

### 배포 계약 — 이번 문서 작업에서 변경하지 않음

`app/updater/releases.py`의 ReleaseVerifier는 **최신 main HEAD에 대응하는 성공한 GHCR 빌드**를 요구한다. `.github/workflows/docker-publish.yml`은 main Push마다 실행된다. 문서 PR도 main에 병합하면 새 SHA와 GHCR 빌드가 생길 수 있으므로 **사용자 승인 전 이 문서 PR을 Ready/병합하지 않는다.** 이 작업은 feature 브랜치 Push와 Draft PR 제출만 허용하며 main Push·APP_VERSION 변경·버전 태그 이동·GHCR 발행·Oracle Docker/worker/state 변경을 하지 않는다.

문서 전용 변경을 발행하지 않는 정책은 **Issue #182의 별도 설계 대상**이다. 단순 paths-ignore 추가는 최신 main용 빌드가 없어 업데이트 확인을 막을 수 있으므로, ReleaseVerifier·배포/검증 계약을 함께 검토하고 별도 승인하기 전에는 적용하지 않는다.

**위 감사 절의 현재·최신 및 아래 후보·NOT_RUN·HOLD·Draft·미배포 문구는 2026-10-28 당시 기록이다. 현재 운영 판정은 이 문서 첫머리의 2026-11-03 절을 따르며 기술 계약과 과거 버전 이력은 보존한다.**

---

## 2026-10-28 — v2.1.9 개발 후보

**Wealth v2.1.9 후보**는 운영 v2.1.8 사용자 확인 기준 main `72a7b0c97bfa6e94e6d5b38d9710c2439d9c4dd7`에서 별도 개발한다. 기존 v2.1.8 이력은 아래에 보존한다. 설치·정상 확인·정리만 비밀번호 재입력 없이 현재 세션/실제 권한/CSRF/Origin/일회성 작업 승인으로 처리하며, 관리자 권한 부여·회수의 비밀번호 재인증은 유지한다. 공포탐욕 명칭·표시 설정·은행 4개 금액 카드·공모주 상세 배치를 개선한다. 금융 서비스/host updater·Oracle·GHCR은 변경하지 않는다. 새 버전은 개발 후보이며 CI/병합/운영 완료로 간주하지 않는다. 상세: UI_UX_V219.md.

**최신 PowerShell 집중 회귀=63 PASS / DAY 38 PASS** (277.74초, 동적 차트 캐시 수정 이후). 과거 DAY 단발성 실패 원인은 UNCONFIRMED이며 실패 증거는 보존한다. 일 수익률은 사용자 확정식 `당일 가격변동 손익 ÷ 현재 총 주식자산 × 100`을 동일 가족 범위에서 계산하며, 결측·부분 데이터·분모 0 이하에서는 `—`다. 기존 IPO 배정수량 저장을 유지하고 신청수량은 추가하지 않는다. 새 원격 Linux CI는 NOT_RUN이며 운영 v2.1.7은 유지한다.

## 2026-10-28 — v2.1.8 개발 후보 / 사용자 로컬 검토 대기

**Wealth v2.1.8 후보**는 운영 배포·사용자 수락된 v2.1.7 main `c03256dcb8b0ece7c558637c94e7cc0aa422426d`에서 독립 개발합니다(운영 완료는 사용자 제공 근거). #192 통합 및 이전 검증 이력은 아래에 보존합니다. 기존 DAY 간헐 실패 원인은 UNCONFIRMED이며 이후 PASS로 원인 해결을 주장하지 않습니다.

- 업데이트 작업 기록은 화면 DOM/렌더만 제거하고 서버 job·감사·복구 이력과 보호 이미지/재인증/CSRF/preview token 계약을 유지합니다. 삭제 후보가 없으면 비활성 상태와 보호 이유를 표시합니다.
- 홈·주식투자 설명 간소화, 순자산/주식기록 금액 위계, 평가손익과 시장 일 가격손익 구분을 유지합니다. 일 수익률은 동일 조회의 현재 총 주식자산을 분모로 소수점 둘째 자리까지 표시하며 기록 대비 변화율을 재사용하지 않습니다. 결측/부분 데이터에서는 `—`입니다.
- CNN 비공식 중계는 카드·출처 상세를 사용합니다. 표시 카드 선택은 **현재 브라우저·로그인 계정별 localStorage**이며 서버/다른 브라우저로 동기화하지 않습니다. 새 카드는 기본 표시합니다. 신호는 홈 주요지수 한 곳에서만 조회하며 수식/TTL/가족·늦은 응답 방어를 유지합니다.
- 목표 버킷만 기존 revision/API로 직접 편집합니다. 현재 비중/분류/자산/금융 기록은 읽기 전용입니다. 캘린더 공모주는 기존 상세의 계좌·배정·매도 연결 렌더러와 검증 API를 공유합니다. **사용자 요구는 기존 배정수량 저장이며 신청수량 필드는 추가하지 않습니다.** 실현손익 원본을 중복 저장하거나 자동 생성하지 않습니다.
- APP_VERSION/표시/계약은 **2.1.8**, wealth.js는 **2.1.8-ui2**, 나머지 변경 정적 자산 9개는 **2.1.8-ui1**입니다. Service Worker 및 미변경 자산 revision은 유지합니다. [단계별 구현·검증 및 잔여 위험](../implementation-history/UI_UX_V218.md).
- COMMIT/PUSH=NOT_RUN, PR=NOT_CREATED, 새 Linux CI=NOT_RUN, MERGE=HOLD, Git 태그/GHCR 발행/Oracle 설치=NOT_RUN. 실제 운영 v2.1.7·호스트 updater·금융/Toss/Compose/state/pin/IPC는 변경하지 않습니다. 아래 버전별 상태 문구는 당시 이력입니다.

## 2026-10-28 — v2.1.7 통합 후보 최종 정리 / 운영 미배포

- **APP_VERSION=2.1.7 릴리스 후보**, [PR #192](https://github.com/sagesaint84/wealth/pull/192)는 **Draft / 미병합**이다. 원래 통합 커밋 `f19ab03c7b07dbeaaa7608e2cef40687d5ebfc49`의 27개 변경 파일을 유지한다. 원본 #190의 코드 `fd8b7045`·문서 `d8d8434` 및 #191 `3897f0b`의 기술 계약과 검증 이력을 보존한다. 정적 자산 revision `2.1.7-cnn1` 및 기능 코드는 이번 정리에서 변경하지 않는다.
- **Windows 통합 근거:** Unit **369 PASS / 예상 Unix IPC SKIP 1**, Chromium **132 PASS**. DAY 전체 모듈 **38 PASS**. 기존 Starlette 경고 1건. 이는 이미 완료된 검증이며 이번 정리 후 전체 통합 검증을 반복했다는 뜻이 아니다.
- **진단 커밋 `20b6c3565f8d75bb0d3ed83a18682323042bc108`의 Linux CI:** 전체 워크플로 **4/4 SUCCESS**, Static transport **567 PASS / SKIP 0**, DAY **38 PASS**, CNN Chromium **15 PASS**, Toss **AMD64 / ARM64 PASS**, System update **synthetic IPC / isolated Docker PASS**, IPO schedule **PASS**. [Static transport 실행 40555628384](https://github.com/sagesaint84/wealth/actions/runs/40555628384). Windows 및 Linux 결과는 사용자 확인 근거다.
- **이전 Linux DAY 실패 ROOT_CAUSE=UNCONFIRMED.** 위 Linux 성공은 임시 진단 코드가 포함된 커밋의 결과다. 이번에는 DAY 테스트만 원래 통합 커밋과 동일한 blob으로 복원하여 instrumentation을 제거한다. 진단 커밋은 Git 이력에 보존한다. 정리가 원인 해결 또는 단순 flaky 판정의 근거는 아니다. **진단 제거 이후 새 HEAD CI=NOT_RUN**이며 위 PASS를 승계하지 않는다. 정리 후 로컬 집중 검증 결과는 별도 실행 기록으로 구분한다.
- **Oracle 읽기 전용 사전검사=PASS (사용자 제공):** 운영 **v2.1.6 유지**, 실행 이미지 SHA/digest 일치, Running=true / RestartCount=0, HTTP **307**, 여유 공간 **33G**. updater **active/running**, 진행 중 job **0**, rollback_failed job **0**, 마지막 설치 **succeeded/confirmed**. 오래된 rollback 참조가 남아 있고 해당 이미지는 **MISSING**이다. 참조를 해제하거나 이미지를 다시 받지 않았다.
- **CNN outbound:** Oracle에서 relay **HTTP 200 / 구조·신선도 PASS**. 이 사전검사는 v2.1.7 앱의 운영 설치·화면 수락을 의미하지 않는다. 오류·만료 시 숫자 숨김과 개인용 비공식 중계 표기를 유지한다.
- **운영 게이트:** HOST_MAINTENANCE=NOT_RUN, Git 태그=**NOT_CREATED**, main 병합=**NOT_RUN**, GHCR v2.1.7=**NOT_RELEASED**, Oracle v2.1.7=**NOT_DEPLOYED**. 앱 이미지 배포와 `/opt/wealth-updater` 호스트 코드 갱신은 별도 승인·검증 대상이다. 컨테이너/worker/systemd/state/Compose/pin/IPC key/금융·Toss 데이터/이미지는 이번 정리에서 변경하지 않는다. 원본 PR #190/#191은 보존한다.

아래 기존 후보 작성·버전별 검증/배포 상태 문구는 **당시 이력**이며, 현재 상태는 위 기록을 우선한다. 기존 기술 계약과 승인 후 적용·복구 절차는 계속 유효하다.

## 2026-10-28 — v2.1.7 통합 후보 / 운영 v2.1.6 유지

- 새 worktree `v217-release-integration/wealth`, branch `codex/v217-release-integration`, 기준 main/현재 커밋 HEAD `bfdc874ec9f4e802604d452dcc5368d4348edc0e`. #190의 `fd8b7045d267d9ffbad4cf77518f5f780575c0c7` → `d8d8434cb63ed6a121b14e299bc7dd16727abbe6` → #191 `3897f0bea3806732553eaf01da16b0c961f23363`을 `cherry-pick -n`으로 통합한 로컬 미커밋 후보다.
- APP_VERSION/meta/화면/버전 계약=2.1.7. wealth.js·wealth-layout.css만 `2.1.7-cnn1`. 기존 홈 3탭·금융·권한·Toss/OCR 및 미변경 자산/SW 계약 유지.
- 사용자 제공 사전 근거: #191 Windows 96 unit PASS·66 Chromium PASS, 원본 HEAD CI 전체 SUCCESS. #190 Windows 256 PASS/1 SKIP, Linux 304+2 PASS·정적 검토 PASS. **새 통합 테스트와 새 통합 CI는 NOT_RUN**이다.
- 통합 소스는 개발 완료된 원본을 재사용한 출시 후보이며 운영 배포 완료가 아니다. 운영 v2.1.6 원클릭 업데이트·사용자 수락 PASS는 사용자 제공 사실이며 현재 이미지 유지. #189의 호스트 코드 적용·state 변경·worker 재설치/교체/재시작·이미지 정리는 미실행이다.
- 사용자 Windows 통합 PASS 및 별도 승인 전 commit/push/PR/merge/deploy 금지. 원본 #190/#191 Draft와 worktree 불변. GHCR 발행·Oracle outbound·v2.1.7 설치 NOT_RUN. [통합 검증 안내](../../CNN_RELAY_V217.md). 아래는 당시 이력이다.

## 2026-10-27 — v2.1.6 #187 + #186 검증기 통합 후보

- #187 기준 `ca471ca6d0dd2226ff3464a8dd7f780ad9f28b8a`에 #188 커밋 `56b10d874d3638f0aab52e69b30646d7eb7de435`를 커밋 없이 cherry-pick했다. 검증기·합성 테스트 2개 파일을 원본 그대로 재사용한다. APP_VERSION=2.1.6 및 기존 UI·권한·Toss·금융 코드는 유지한다.
- 사용자 제공 사전 결과는 #187 필수 CI 4개 PASS, #188 Linux IPC·Docker 안전성 CI PASS, Windows PASS다. 통합 후보의 PowerShell 검증 및 새 HEAD CI는 별도 대기이며 Codex 테스트 실행은 NOT_RUN이다.
- 사용자 통합 PASS 전 커밋·푸시 보류. #187/#188 Draft 유지, main 병합·Oracle 배포·worker 재설치/재시작·이미지 정리 금지. #186 운영 검증 대기이며 소스 통합을 운영 해결 완료로 표시하지 않는다.
- 최종 통합 main 병합 후 #188은 반영 이력을 기록해 중복 병합 없이 정리한다. [상세 통합 기록](../implementation-history/SECTION_EXPANDED_V216.md). 아래 내용은 통합 전 이력이다.

## 2026-10-26 — v2.1.6 #180 독립 개발 후보

- 기준 main: `b86d5d50dee3d6bf1cb306186f3ad1b08f7133c7`. 앱/표시/계약은 2.1.6 후보. 섹션 접기 버튼·상태·전용 CSS 제거, 탭·상세 입력·lazy loading·기존 렌더러 유지.
- 변경 정적 자산만 revision 갱신. 기존 updater 권한·worker/IPC/Compose 및 금융 데이터 경로 변경 없음. 보호 worktree·성능 원본 자료 보존.
- Oracle v2.1.5 앱 배포 PASS는 사용자 제공 상태. **#186 RELEASE_UNAVAILABLE 진단 중으로 v2.1.6 운영 원클릭 설치 금지.** 이번 작업에서 운영 연결/배포/worker 재설치하지 않는다.
- 별도 Draft PR, CI 결과는 웹 ChatGPT 검토. 사용자 승인 전 병합·배포 HOLD. CNN은 v2.1.7 별도.
- [로컬 검증·잔여 확인](../implementation-history/SECTION_EXPANDED_V216.md). 아래 상태는 당시 이력이다.

## 2026-10-26 — v2.1.5 #184 접근·위임 hotfix

- 기준 main=f6b966b2efaddd76a7def323da45277f8e4651d1 / PR183 merged. codex/v215-updater-permissions 별도 clean worktree. APP_VERSION=2.1.5 후보.
- 운영자 제공 Issue184 근거상 v2.1.4 앱·worker bootstrap 정상이나 실제 admin/user updater UI 접근 실패. 이 작업의 직접 Oracle 검증은 NOT_RUN이며 worker를 재설치하지 않는다.
- admin 콘솔 단일 updater UI + 선택 user의 명시적 system_update 권한. 최종 요구는 cleanup도 허용하며 admin-only cleanup 초안은 폐기한다. 모든 요청 actual DB 확인, 본인 재인증/CSRF/Origin/일회용 승인, 역할·금융 격리·호스트 이미지 보호 유지.
- [상세 계약·세션 재로그인·수동 앱 배포 경계](../../UPDATER_PERMISSIONS_V215.md). 자동/CI 결과는 별도 PR에 기록. 사용자 승인 전 merge/deploy/실제 이미지 삭제 HOLD.
- 이후 #180 v2.1.6, #178 미국 CNN v2.1.7, 그 후 상담. 이전 날짜의 버전 예약과 후보 상태는 당시 이력으로 보존한다.


## 2026-10-26 — v2.1.4 시스템 업데이트 개발

- 기준 main70acd2719d20c9157069e82a7d33105464aa495d; 새 격리 worktree v214-system-update / codex/v214-system-update. 기존 보호 worktree·249개 증거·금융 데이터·Toss·원래 Compose·이미지 변경 없음.
- APP_VERSION=2.1.4 후보. 독립 #181 Draft PR 대상. 앱 관리자 UI/API와 별도 호스트 실행기 구현; no docker.sock in app, 고정 digest/성공 빌드/복구/정리 보호 계약. [설계·검증·수동 bootstrap](../../SYSTEM_UPDATE.md).
- 로컬 pytest/Chromium과 Linux IPC·실제 Docker 격리 CI는 별도 결과를 기록한다. 전체 pytest 미실행이면 NOT_RUN. 운영 worker 설치/실제 화면/Oracle 업데이트는 사용자 단계이며 현재 NOT_RUN.
- PR177은 병합·GHCR 완료, Oracle NOT_RUN; 성능 FAIL/HOLD 예외는 PR177 한정. PR179 병합하지 않는다. 이 PR main 병합·배포는 사용자 승인 전 HOLD.
- #180(v2.1.5), #178(v2.1.6)은 순차 승인 후 최신 main 별도 PR로 진행. 이번 검증이 막히면 다음 단계로 넘어가지 않는다. 세 기능 이후 사용자 상담.


## 2026-10-26 — PR #177 출시 절차 승인

- APP_VERSION=2.1.3. 기존 홈 3탭 및 두 geometry/telemetry 가드 후보를 사용자 승인으로 출시 절차에 올린다. PERFORMANCE_GATE=FAIL/HOLD, RELEASE_EXCEPTION=USER_APPROVED_PR177_ONLY. 아래 과거 HOLD는 수치상 유지하며 사용자 승인에 따라 이번 PR의 출시 차단만 한정 해제한다.
- 로컬 확대 270개 범위를 재검증하고 새 PR HEAD의 Static/IPO/Toss AMD64·ARM64 SUCCESS 후에만 Ready/Squash Merge한다. 과거 HEAD의 CI 성공을 재사용하지 않는다. 정확한 커밋·CI·Merge·GHCR 상태는 PR #177/Actions와 최종 실행 보고를 따른다.
- Oracle SSH 경로가 없으면 실제 배포를 주장하지 않고 서버 preflight·Digest 배포·검증·rollback 명령을 제공한다. #179 병합, 금융 데이터·Toss 설정·기존 두 Compose·다른 컨테이너 변경 및 광범위 prune은 금지한다. [릴리스 기록](../implementation-history/PR177_RELEASE.md).

## 2026-10-25 — PR #177 로컬 후보, 성능 HOLD

- 원격 PR HEAD `ecd021fb9cc4257344e317cf1ecca143596fdfca`, 기반 main `940a42053297059dcbafdc837458876269958086`. 해당 HEAD의 Static/IPO/Toss AMD64·ARM64 CI는 실제 조회하여 SUCCESS를 확인했다. 이 결과는 미커밋 로컬 패치의 CI가 아니다.
- 앱 버전 2.1.3 유지. 홈 3탭과 정확한 이름을 유지하며, 로컬 최소 패치·trace·격리 실험·회귀 기록을 조사 보고서（당시 로컬 증거 경로 `home-tabs-hold-20261025/REPORT.md`, 현재 저장소에 파일 미포함）에 보존한다. 성능 무회귀 미검증으로 Commit·Push·Draft 해제·main 병합·Oracle 배포는 보류한다.
- 현재 운영 배포 이력은 CHANGELOG의 2026-10-24 PR #173 및 운영 보관 문서를 따른다. 아래 2026-10-22 기록은 당시 상태로 보존한다.

## 과거 운영 상태 — 2026-10-22 / v2.1.3 PR #163 배포 완료

- **현재 배포 앱: Wealth v2.1.3.** [PR #163](https://github.com/sagesaint84/wealth/pull/163) Squash Merge `f9cb3cd87644fc8a51cd25488802878ee680613a`; FastAPI APP_VERSION·HTML 사용자 표기 2.1.3, 변경된 JS와 SW `2.1.3-p0`. 기존 IPO·레이아웃 revision 보존. `main` 배포 기준은 이 SHA이며 아래 2.1.2 운영·P0 후보 단락은 **작업 당시의 과거 기록**이다.
- **빌드**: [GitHub Actions 39741300759](https://github.com/sagesaint84/wealth/actions/runs/39741300759) SUCCESS, native/멀티플랫폼 Linux AMD64·ARM64 발행. GHCR 태그 `ghcr.io/sagesaint84/wealth:f9cb3cd`, Manifest Digest `sha256:f2683c22acd77e8fe8f03b11c5bbfcf60115c095c7a242069a81c4d2ba64d1d8`.
- **Oracle 배포 증거(사용자 SSH 로그)**: `/docker/wealth`, Compose `docker-compose.ghcr.yml` + `docker-compose.override.yml`, `dashboard`/wealth 컨테이너 재생성. 검증한 런타임 image ID `sha256:18076e45b121569d349997d29489adb3335cf6fbc4121914d1f1f3616e7b4d35`, `/docker/wealth/data -> /app/data`, `/docker/wealth/toss-wts/bin/tossctl -> /opt/toss-wts/tossctl` (ro), `/docker/wealth/toss-wts/config -> /opt/toss-wts/config`; HTTP 307, JS gzip PASS, restart 0, APP_VERSION 2.1.3. 기존 이미지 `ghcr.io/sagesaint84/wealth:rollback-before-v213` 보존. 레지스트리 Digest와 image ID는 서로 다른 식별자.
- **사용자 실제 운영 화면 7/7 PASS**: 로그인 홈 순자산, 모바일 360px 새로고침, 배당·이자 DAY, 실현손익 및 주식기록 기간, 가계부 월간 현금흐름, IPO, 소유자·기간 전환과 뒤늦은 응답 방어. 운영 사이트 독립 자동 브라우저 E2E는 별도로 하지 않았다.
- **테스트**: PR #163 GitHub CI 4/4 SUCCESS; v2.1.3 release/SW 실제 Chromium 집중 44 PASS, 이전 초기/IPO/금융/차트 집중 50/54/22/15/20 PASS(중복 검사 합산 금지). **v2.1.3 전체 pytest NOT_RUN**.
- **성능 및 승인**: 동일 캐시 360px Chromium 2회 A/B에서 API 15→12 감소는 재현. 8표본씩 합산 중앙값 첫 자산 -82.9ms, ready -117.2ms이나 개별 실행에 소폭 역전이 있어 **PERFORMANCE_NUMERIC_GATE=REVIEW_REQUIRED** 유지. 사용자가 2026-10-22 PR #163을 조건부 승인해 머지·운영 배포 진행; 숫자 자체 PASS나 PR #161 한정 waiver 승계 아님.
- **태그/Release 상태(문서 작성 시점)**: `v2.1.2` Git 태그는 `fc0bb1092b6d55ee21a786b0d295c48bdcba4c14`에 존재. [`v2.1.3` annotated Git 태그](https://github.com/sagesaint84/wealth/tree/v2.1.3)는 배포 커밋 `f9cb3cd87644fc8a51cd25488802878ee680613a`를 가리키는 것으로 GitHub에서 검증 완료. **GitHub Release는 2026-10-22 조회 기준 미발행**이며, Release 게시와 후속 기록 정리가 남아 있다.
- **보호·정리**: 구 P0 원본/통합/최소 및 Route1 작업 worktree, 로컬 PNG/ledger-artifacts, 운영 데이터/Toss/Compose 및 v2.1.2 롤백 이미지는 삭제하지 않는다. `codex/v212-initial-deeplink-paint-fix`의 오류로 생성된 *원격* 임시 브랜치는 2026-10-22 삭제됨(로컬 작업은 보존). PR #163 브랜치 정리는 원격 최신 SHA와 병합 상태 재확인 후 별도 수행.


## 과거 운영 상태 — 2026-10-21 PR #161 배포 완료

- **운영 앱 v2.1.2**, 변경된 정적 화면·레이아웃·SW revision **2.1.2-route1**, core **2.1.2-r1**. [PR #161](https://github.com/sagesaint84/wealth/pull/161) Squash Merge `fc0bb1092b6d55ee21a786b0d295c48bdcba4c14` (GitHub CI 4/4 SUCCESS). 별도 v2.1.3 P0는 포함하지 않았다.
- [Docker 발행 workflow #39572486587](https://github.com/sagesaint84/wealth/actions/runs/39572486587) SUCCESS. `ghcr.io/sagesaint84/wealth:fc0bb10` / 다중 플랫폼 manifest Digest `sha256:b82b79c9a3e781810a9c823237473fe09549fa72825c5756c5c97b0774cd05b9`; Git revision `fc0bb1092b6d55ee21a786b0d295c48bdcba4c14`, Linux AMD64·ARM64 발행 로그 확인.
- **Oracle 배포(사용자 제공 SSH 출력 기준)**: `docker compose ... up -d --no-deps --no-build --pull never --force-recreate dashboard` 실행 후 `wealth` Running, 실행 이미지 ID `sha256:4d6133a4e1977b739c3e1065023e7f18616e0289674911a2050c64783c9a3f82` 확인. 데이터 `/docker/wealth/data -> /app/data`, Toss 바이너리 `/docker/wealth/toss-wts/bin/tossctl -> /opt/toss-wts/tossctl`, 설정 `/docker/wealth/toss-wts/config -> /opt/toss-wts/config` 보존. HTTP `/` → 307. 시작 직후 연결 reset 1회 뒤 정상 응답. **DEPLOY/IMAGE_DIGEST/MOUNT/HTTP GATE=PASS (사용자 출력)**. 레지스트리 manifest Digest와 로컬 이미지 ID는 다른 개념이다.
- **BROWSER_SMOKE=PASS (사용자 확인 5/5)**: 로그인·홈 자산, `#invest` 직접 새로고침, `#ledger` 새로고침과 월간 현금흐름, DAY 실현손익·배당 상세 선택, 모바일 홈/주식/가계부. 운영 사이트의 독립 자동 E2E는 별도로 실행하지 않았다.
- 검사 기록: PR #161 CI 3 workflows / 4 jobs **SUCCESS**. Windows 최종 full pytest **4424 PASS / 1 FAIL / 5 SKIP / 888 subtests PASS**, 모바일 배당 DAY `pointerdown` 불발의 원인 **UNCONFIRMED**. 단독1 PASS 및 DAY 포인터 matrix 4/4 PASS는 이전 전체 실패를 소급 제거하지 않는다. 기존 인증 E2E 24 PASS는 별도 이력.
- **PERFORMANCE_NUMERIC_GATE=FAIL**: 한정 A/B에서 모바일 첫 자산 약 **+488ms**, readiness 약 **+532ms** 지연이 관측됐고 인과는 확인되지 않았다. 사용자가 **2026-10-21 PR #161 한정으로 예외 승인**하여 Squash Merge 및 Oracle 배포를 진행했다. 숫자 자체의 PASS·해결을 뜻하지 않으며 기존 기준이나 향후 후보로 예외 승계하지 않는다.
- **보호 경계**: P0 원본27/통합33/최소2개 변경과 관련 worktree는 머지·리셋·삭제하지 않는다. 화면 증거 PNG 2개는 PR에서 제외하고 로컬에 보존했다. 기존 Compose·영구 데이터·Toss 마운트 파일은 변경하지 않았다. GitHub Release는 아직 생성되지 않았으며, 배포 커밋의 태그 등록은 아래 2026-10-22 현황을 따른다.
- **문서 우선순위**: 아래의 '후보/미배포/HOLD' 문구는 PR #161 병합 및 운영 검증 전에 작성된 *과거 시점 기록*으로 남긴다. 현재 출시 상태는 이 절을 따른다.

- **태그·Release 현황(2026-10-22, 사용자 제공)**: 운영 배포 커밋 `fc0bb1092b6d55ee21a786b0d295c48bdcba4c14`에 Git 태그 `v2.1.2` 등록 완료. **GitHub Release는 아직 생성되지 않았다.** 아래 과거 태그 미등록 문구는 당시 조회 기록으로 보존한다.

## 과거 후보 상태 — v2.1.3 P0 (2026-10-22 당시)

기준 main `9ff5c9719454cb7a0a4b9cd3d18e489158b7b36f`, 작업 브랜치 `codex/v213-mainline-p0-integration`, 릴리스 준비 시작 HEAD `7ade00e68729fcec67a68f288c9efc00e71bcba2`. 사용자 제공 현황은 [Draft PR #163](https://github.com/sagesaint84/wealth/pull/163), 커밋 `7ade00e`, **CI 4/4 PASS**다. 이후의 버전 정리·SW 실동작 테스트 추가는 이 HEAD 위의 미커밋 변경이며 해당 CI 결과에 포함되지 않는다.

**Wealth v2.1.3**을 코드상 출시 버전으로 준비한다. FastAPI와 HTML 앱 버전·사용자 표시를 **2.1.3**으로 맞추지만 **미머지·미배포 후보**다. 운영은 여전히 PR #161의 **v2.1.2**다. 변경된 JS와 application-assets-revision은 **2.1.3-p0**, SW 캐시는 **wealth-cache-v2.1.3-p0**를 유지한다. 변경하지 않은 layout JS/CSS의 **2.1.2-route1** 및 IPO·캘린더의 독립 revision은 유지한다. 정적 캐시 식별자를 앱 출시 버전과 일괄 동기화하지 않는다.

반영 범위는 자산 준비 후 활성 화면 조회, 같은 범위의 진행 중 GET 공유·쓰기 후 무효화, 오래된 응답과 숨김 차트 작업 방어, 배당 데이터 준비 후 실제 폭에서 차트 생성이다. 배당 준비 결과·원천 캐시·확정 차트의 쓰기 세대를 검사하며, 최신 main의 가계부 요청 공유와 투자 화면 지연 렌더를 보존한다. DAY 계산에 공유되는 자산 기록의 초기 조회 생략은 보류했다. PR #161 화면·초기 라우팅, PR #162 운영 기록, 기존 IPO 및 gzip 전송을 유지한다.

**기능 집중 검증(사용자 제공)**: 1차 **50 PASS**, 2차 **54 PASS**, 금융 집중 **22 PASS**, 리뷰 수정 검증 **15 PASS**, 수정 후 차트 회귀 **20 PASS**. 각 검사 당시 `git diff --check`도 **PASS**였다. 중복 가능성이 있어 고유 통과 건수로 합산하지 않는다. **이번 통합 후보의 전체 pytest는 미실행**이다. 이번 버전 정리 후 검사와 새 `test_p0_service_worker_real_browser_cache_and_navigation`의 실제 Chromium 결과는 **미확정/NOT_RUN**이며 사용자가 별도로 실행한다. 새 검사는 실제 SW 등록·활성화·제어, 첫 홈 방문/정상 새로고침, Cache Storage의 API·JS·CSS 제외, 배당 이동/새로고침을 합성 데이터로 확인하도록 작성했다. 이 기록은 SW 실동작 PASS를 의미하지 않는다.

**최종 HTTP 캐시 통일 제한 성능 비교(2026-10-22, 사용자 실행)**: 360px Chromium, gzip, CPU 4배 제한, 네트워크 40ms 지연, JS·CSS HTTP 캐시 **53/53 적중**, Service Worker 우회, 합성 데이터의 동일 조건으로 두 차례 실행했다.

| 실행 | 첫 자산 표시 차이(P0 − main) | 준비 완료 차이(P0 − main) | API 요청 차이 |
|---|---:|---:|---:|
| 1차 중앙값 | -196.3ms | -219.4ms | -3건 |
| 2차 중앙값 | +34.6ms | +15.5ms | -3건 |

두 실행을 합친 **각 8개 표본의 중앙값**:

| 항목 | main | P0 | 차이(P0 − main) |
|---|---:|---:|---:|
| 첫 자산 표시 | 2239.5ms | 2156.6ms | -82.9ms |
| 준비 완료 | 2589.1ms | 2471.9ms | -117.2ms |

**캐시 조건 검증 PASS**, 초기 API 요청 3건 감소는 두 실행에서 재현됐다. 큰 성능 회귀는 관찰되지 않았으나 실행 간 편차가 있어 개선을 확정하지 않는다. SW를 우회한 결과이므로 SW 실동작 검증과 구분한다. 기존 모바일 warm-start 성능 위험을 해소한 것으로 판정하지 않으며 **PERFORMANCE_NUMERIC_GATE=REVIEW_REQUIRED**를 유지한다. **PR #161의 성능 예외 승인은 승계하지 않는다.** 동일 벤치마크는 재실행하지 않았다.

이전 비교 이력(HTTP 캐시 통일 전, 별도 조건)은 보존한다: 운영 main/P0 각 3회, 360px·gzip·CPU 4배·네트워크 40ms·캐시 우회·합성 데이터에서 첫 자산 3901.7/3841.8ms(-59.9ms), 준비 완료 4465.6/4223.6ms(-242.0ms), FCP 616/632ms(+16ms), API 15/12건(-3건), JS·CSS 429512/436343B(+6831B)였다. 개별 변동과 main→P0 고정 순서의 영향 가능성이 있어 개선 확정 근거로 삼지 않으며, 위 HTTP 캐시 통일 결과와 표본을 합치지 않는다.

기존 P0 후보의 CI 대체안은 이관하지 않았으며 최신 main의 IPO·gzip CI 목록을 유지한다. 원본·구 통합·최소·Route1 worktree와 PNG 증거는 변경하지 않았다. 이 단계에서는 commit/push, PR Ready, merge, 태그 생성, 운영 배포를 수행하지 않는다.

## 과거 검토 기록 — PR #161 병합 전 상태 (현재 운영 상태 아님)

기준 main `99277956dc3c9e6383b533bd2efba259c1418cae`, 브랜치 `codex/v212-initial-deeplink-paint-fix`. 운영은 앱 **v2.1.2 / home1** 그대로이며 미커밋 후보의 변경 core JS와 layout CSS/JS·SW assets는 **2.1.2-route1**이다. v2.1.3 P0 27/33/2 작업을 포함하지 않는다.

공통 순자산·실현손익 계산 및 원천 상태 갱신은 유지하고, 주식 분류/히트맵/보유종목 DOM은 주식 화면 첫 진입 또는 dashboard 데이터 변경 시 렌더한다. 같은 데이터로 재방문할 때 중복 렌더를 생략한다. 기존 히트맵은 이미 숨김 화면 방어가 있었으므로 이를 신규 개선으로 중복 주장하지 않는다. 가계부는 해당 화면 진입 시 조회하며 같은 사용자·소유자·연월의 진행 중 요청만 공유한다. 사용자/소유자/기간/요청 순서가 바뀐 응답은 폐기하고 쓰기 시 기존 읽기를 무효화한다. 완료 결과를 금융 캐시로 재사용하지 않는다.

주식 기록은 DAY 기준 계산과 차트가 공유하고, 예적금·보험·부동산은 원천 상태를 갱신하므로 유지했다. 가족 조회 병렬화 및 후속 Promise.allSettled도 이미 존재해 중복 구현하지 않았다. 시세 성공→dashboard 주식 스냅샷→snapshot-all 순서 및 실패 시 자동 기록 방어는 그대로다. 초기 라우트/접근성/history는 유지하고 동일 text/aria/dataset 기록만 조건부 처리했다. 미사용 layout views 별칭은 참조 확인 후 제거했다.

검증 상태: 집중 결과는 표적13 PASS, 기존 회귀179 PASS/34 subtests(DAY38 포함), 스냅샷3 PASS이며 중복 실행 건수는 합산하지 않는다. 실제 앱 인증·세션·가족/사용자 격리 E2E24 PASS. 전체 pytest는 정확1회 실행하여 **4421 PASS / 4 FAIL / 5 SKIP / 888 subtests PASS**였다. 실패4건은 이전 CSS revision 기대값2건, 이동 전 메뉴 파일 참조1건, Node 샌드박스 의존성 누락1건이었다. 테스트 계약만 보완한 관련4모듈은 **20 PASS**이며 전체 pytest는 재실행하지 않았다. 최초 전체 실패 결과는 보존하고 전체 PASS로 재분류하지 않는다. 최소 비교1회(390/1280 A/B 각first1+warm1)는 완료했고 재측정하지 않는다. 모바일warm FCP220→248ms, 자산1528.5→2016.3ms, readiness1861.6→2393.1ms, CLS0.0210155→0.0352354였고 PCwarm은 FCP88→72ms, 자산204.3→239.6ms, readiness282.2→291.2ms였다. 초기API16→15/숨김주식DOM 미생성은 확인했으나 속도 개선은 입증하지 못했다. **PERFORMANCE_NUMERIC_GATE=FAIL**, **FUNCTIONAL_GATE=이전 집중 검증 PASS / 아래 최종 전체 결과 참조**, **USABILITY_GATE=HOLD**로 모바일 사용성 위험은 사용자 검토 대상으로 남긴다. 기존 수치 실패를 완화하거나 추가 좋은 표본을 수집하지 않는다. 기존 성능 FAIL/HOLD는 아래 이력으로 보존하며 수치 무회귀 PASS로 재분류하지 않는다. 구조 개선 후 최소 비교는 390/1280 A/B 각 최초1+warm1 한 번만 수행하고 반복하지 않는다. 기능·사용성·숫자 게이트를 분리하며 최종 출시 결정은 **USER_APPROVAL_REQUIRED**다. Commit/push/PR/merge/GHCR/Oracle/Compose 변경은 미실행이다.

후속 개발: 국장/미장 공포탐욕지수, 보유종목 20일·50일선 이탈 및 데드크로스는 계획으로만 유지하며 이번 앱 변경에는 포함하지 않는다.

최종 품질 정리: **TEST_CONTRACT_REVIEW=PASS**. 단일 exact stylesheet 링크/revision, 소유자별 계좌·보유종목 정확 결과, HTML 메뉴5개 검증 유지. 계약 보완 후 승인된 최종 전체 pytest 별도1회 결과는 **4424 PASS / 1 FAIL / 5 SKIP / 888 subtests PASS (1651.71초)**다. 실패 `test_native_daily_pointer_accuracy[True-dividend]`는 모바일 배당 DAY 차트의 상세 선택·선택 막대·기하 구조 검사 이후 수집 이벤트에서 pointerdown을 찾지 못한 StopIteration이다. 원인 UNCONFIRMED이며 과거 DAY 실패와 같은 원인이라고 단정하지 않는다. 자동 패치·재실행 없음. **FINAL_FULL_PYTEST=FAIL, FUNCTIONAL_GATE=HOLD, PR_PREPARATION=HOLD, RELEASE_GATE=HOLD**. 기존 인증 E2E24 및 합성 금융 검증 PASS는 기존 범위의 결과이며 전체 기능 PASS를 뜻하지 않는다. 기존 모바일 기능 경로 증거는 유지하되 자산 약+488ms/readiness 약+532ms는 단일 비교의 미해결 위험이다. 반복 재현으로 단정하지 않으며 PERFORMANCE_NUMERIC_GATE=FAIL을 유지한다. 이번 단계 앱·테스트·CI 변경 및 새 성능 측정은 0개다. 운영 v2.1.2/home1과 미배포 후보 v2.1.2/route1을 구분한다.

### 이전 단계 이력 — 아래는 구조 개선 전 후보의 측정·검증 기록


기준 main `99277956dc3c9e6383b533bd2efba259c1418cae`, 브랜치 `codex/v212-initial-deeplink-paint-fix`. 운영은 PR #159의 앱 **v2.1.2 / 홈 assets 2.1.2-home1**을 유지하며 아래는 별도 미커밋 후보다. PR #160 문서 병합은 앱 코드를 변경하지 않았다.

수정 전 합성 Chromium 390px 일반 reload에서 `#invest`는 FCP332ms에 홈을 표시하고 약1348ms에 주식 화면으로 전환했다. `#ledger`도 홈→캘린더→가계부 및 ‘최근 6개월’→‘월간’ 제목 전환을 재현했다. 원인은 HTML 기본 홈과 뒤늦은 hash navigate의 불일치, 차트 기본 MONTH 모드와 HTML 초기 제목의 불일치다.

기존 HTML-first를 유지하고 파서 체크포인트에서 선택 페이지·머니로그 패널을 맞춘다. 초기 표시와 이후 navigate는 하나의 라우트 규칙을 공유하며 detached 탭을 삽입 전에 선택한다. 가계부 초기 제목은 기본 차트 모드에 맞춘 ‘월간 현금흐름 추이’다. 인증·금융·차트 계산·기록 순서는 변경하지 않는다. CSS 변경은 사용하지 않는 과거 카드/바로가기 선택자 제거에 한정한다. 타이머/전체 앱 숨김 없이 JS 비활성 홈 기본 구조를 보존한다.

후보 변경 asset revision/layout CSS·JS/SW는 **2.1.2-route1**, core **2.1.2-r1** 및 앱 **2.1.2**는 유지한다. v2.1.3 P0는 제외·보호한다. 기존 FCP200→220ms 승인 예외는 PR #159 후보만의 기록이며 이번 후보에 자동 적용하지 않는다. DAY 과거 일회성 실패 원인 **UNCONFIRMED**를 유지한다.

과거 UI 정리 전 검증 상태: 첫 프레임 5폭×13라우트×첫 방문/일반 reload PASS. 테마3종·SW 제어 재방문·히스토리·비홈 권한, 가계부 렌더러·기간 변경, DAY38·IPO35 및 금융 격리 집중 검증 PASS. 추가 IPO 직접 새로고침·제외/복원·정적 gzip/캐시 회귀22 PASS. 초기 홈 기존4 PASS + route matrix1 PASS + 나머지 집중215 PASS/Windows의 Linux전용2 SKIP/45subtests PASS이며, 실제 FastAPI 인증·세션·사용자 격리와 Chromium E2E도 이번 후보에서24 PASS다. CI 홈 모듈의 실제 수집은9개로 확인했고 XML 무스킵 guard를4→9로 보완했다. CI 실행은 하지 않았다.

성능 게이트는 **FAIL / HOLD**다. 줄바꿈을 Windows CRLF로 일치시킨 baseline/candidate 비교(각 최초1+warm3, 같은 기존 CPU/네트워크·purple·캐시/SW 조건)에서 모바일 warm 중앙값 FCP204→196ms, 자산1760→1911ms, readiness2064→2311ms, CLS0.0335→0.0224였다. PC는 FCP76→76ms, 자산213→192ms, readiness358→335ms, CLS0.00456→0.00456. 모바일 자산/readiness 무회귀를 충족하지 못했고 정확한 코드 인과관계는 미확정이다. 앞선 LF/CRLF 혼재 비교는 진단 자료로 보존하고 판정 근거와 구분한다. 추가 임의 측정·추측 튜닝이나 기존 FCP 예외 확장은 하지 않는다.

전체 pytest는 **NOT_RUN**이다. 기능 집중 검사는 통과했지만 성능 게이트가 미충족이므로 전체 출시 재검증으로 진행하지 않았다. 후보를 미커밋·미배포 상태로 보존하며 commit/push/PR/머지/GHCR/Oracle/Compose 변경은 실행하지 않는다.

추가 과거 UI 정리: 항상 hidden/aria-hidden이던 `data-legacy-summary`의 카드3개, 전용 링크 이벤트1개·중복 값 갱신5개와 전용 CSS를 삭제했다. HTML/JS에서 이미 제거된 바로가기 패널의 잔여 CSS도 삭제했다. 현재 `homeAssetPortfolioPanel`, 주식 `summaryPanel`, 가족 선택·내부 탭 및 인증/권한용 표시 제어는 실제 사용 중이므로 보존했다. 정리 전후 합성 360px 비교에서 홈 DOM188→168, 현재 자산 값·표시 링크·주요 computed style/좌표·접근성 링크/제목이 동일했다. CSS/JS로 과거 UI를 은폐하는 신규 규칙은 없다. 이전 성능 결과는 정리 전 후보의 기록으로 보존한다. 아래의 정리 후 고정 비교에서도 출시 HOLD를 유지한다.
정리 후 집중 회귀는 137 pytest PASS/20 subtests PASS, 실제 인증·세션·가족 선택·데이터 격리 E2E 24 PASS. 홈 초기 모듈9개 및 CI XML 수집 guard9는 유지한다. 전체 pytest/커밋/PR/배포는 미실행이다.

과거 UI 정리 후 사전 고정 경량 비교(Chrome155.0.8059.84, #home, 모바일5쌍 AB/BA/AB/BA/AB·PC2쌍 BA/AB, side별 최초1+warm3, 전체56회)를 완료했다. 모바일 warm15개/side 중앙값은 FCP160→172ms, 첫 유효 자산1373.5→1533.5ms, 같은 readiness1912.6→2080.8ms, ScriptDuration414.623→464.862ms, CLS0.033507→0.033507. PC warm6개/side는 FCP64→68ms, 자산182.15→209.90ms, readiness272→312.60ms다. 무회귀를 충족하지 못해 **PERFORMANCE_GATE=HOLD**다. 최초 방문은 별도로 보존했으며 warm 판정과 합치지 않았다. 기존 정리 전 실패 이력도 유지한다.

판정 시점 완료 API는 모바일 A13건6회/16건9회, B13건9회/16건6회로 차이가 있었지만 별도 후속 관찰에서는 양쪽 모든 warm 표본이 동일16건이었다. 늦게 완료된 요청은 planning 재조회·market-overview·realized-pnl 재조회였다. 인증1회/workspace1개, 시세 완료→dashboard→snapshot-all 순서와 합성 순자산397,000,000원은 모두 유지됐다. 100ms polling과 누적 CPU 지표만으로 특정 코드의 인과관계는 확인하지 못했다(**UNCONFIRMED**). API·readiness·assertion을 변경하지 않았고 추가 앱 수정0개, 추가 성능 재측정/출시 집중 검사/전체 pytest/커밋/PR/배포도 미실행이다. 기존 기능 PASS 결과를 새 고유 통과 건수로 합산하지 않는다.


## 현재 운영 및 후속 정리 상태 — 2026-10-21

- 운영 앱 **v2.1.2**, 홈 assets/SW **2.1.2-home1**, core **2.1.2-r1**. [PR #159](https://github.com/sagesaint84/wealth/pull/159) Squash Merge 완료, 확인한 main/운영 배포 코드 SHA `b5a5c525f24ec7233b85af70dc8242a25966e150`. 이전 조사 기준 PR #158/baee684와 구분한다. v2.1.3 P0 미포함.
- [발행 workflow 39522925985](https://github.com/sagesaint84/wealth/actions/runs/39522925985) SUCCESS. 이미지 `ghcr.io/sagesaint84/wealth:b5a5c52`, manifest Digest `sha256:c9b586098a4d31860008782531f2163e7f274938de2e2f0c6bc185b143fd4ffc`. 발행 로그의 revision 및 레지스트리 원문 해시와 Linux AMD64/ARM64 플랫폼 확인 PASS. 재빌드하지 않았다.
- **Oracle DEPLOY_GATE=PASS / IMAGE_DIGEST_GATE=PASS / wealth running**은 사용자 확인 범위다. 이전에는 스크립트 기대값만 확인했고 실행 이미지 `RepoDigests` 조회는 미실행이었다. 이후 사용자가 Oracle의 읽기 전용 조회로 실행 이미지 ID `sha256:4ec2929e1bac2df9458d987b762f7128e3b6de12f1ffe9c228245074f3a5cede`와 `RepoDigests`의 GHCR 발행 Digest 일치를 확인했다고 전달했다. 현재 **ORACLE_IMAGE_DIGEST_VERIFIED=PASS**는 사용자 제공 명령 출력에 근거하며 Codex가 서버에 직접 접속한 결과가 아니다. HTTP·정적/gzip·마운트·재시작 횟수의 추가 독립 검증은 수행하지 않았다.
- **BROWSER_SMOKE_STATUS=NOT_CONFIRMED**. 운영 배포 후 실제 로그인·새로고침·가족/탭·테마·자산 화면 결과는 아직 제공되지 않았다. 기존 합성 Chromium/출시 전 실제 앱 인증 24 PASS는 운영 브라우저 검증과 별도다.
- Windows 전체 4,414 PASS / 0 FAIL / 5 SKIP / 888 subtests PASS. [정적·홈·DAY](https://github.com/sagesaint84/wealth/actions/runs/39521010150) 330 PASS, DAY 38개 무스킵 및 과거 실패 대상 PASS. [IPO](https://github.com/sagesaint84/wealth/actions/runs/39521010106) 239 PASS. [native](https://github.com/sagesaint84/wealth/actions/runs/39521010029) AMD64/ARM64 각각 ledger488 PASS, process24 PASS/11subtests PASS 및 Linux 필수2개 무스킵 PASS. 과거 일회성 DAY 실패 원인 **UNCONFIRMED**, 비결정성 위험 기록 유지. 기존 OCR 정확도 진단 mismatch4/4는 안전성 PASS와 구분한다.
- 합성 모바일 자산 표시1698→1396ms, readiness2072→1718ms, CLS0.243→0.034. 모바일 warm FCP **200→220ms FAIL_WITH_APPROVED_CANDIDATE_EXCEPTION**, 해당 후보만 승인하며 운영 성능 재측정이나 일반 게이트 변경은 없다.
- GitHub Releases 조회 0건, `v2.1.2` tag 없음. 앱/asset/문서 버전과 PR/SHA/GHCR 기반 운영 기록은 일치하며 GitHub Release 발행은 별도 미실행이다.

### 보호 및 안전한 정리 검토

- P0 원본27개, 통합33개, 최소2개의 branch/HEAD/status/SHA256을 시작·종료에 확인하며 수정·삭제·통합하지 않는다.
- 완료 홈 브랜치 `codex/v212-home-initial-flash-fix`의 커밋 `45de3340ee34b64aa0ec3235e230810f409d4094`는 PR #159 Squash Merge 결과와 파일 트리가 동일하고 patch-equivalent다. 시작 시 해당 worktree는 clean, ignored/untracked 산출물 없음. 로컬·원격 브랜치는 보존한다.
- 새 worktree 없이 기존 홈 경로를 문서 전용 `codex/v212-home-deploy-docs`로 재사용한다. 문서 PR이 이 경로를 사용하는 동안 worktree는 정리 대상에서 보류한다. 향후 문서 커밋·PR 보존, clean/ignored 파일 및 다른 chat 사용 여부를 재확인하고 **사용자 삭제 승인 후에만** 완료 브랜치/worktree 정리를 검토한다.
- 기존 PR #155/#156/#157/#158 및 문서 PR #154도 merged지만, 연결된 worktree·활성 사용·추가 변경 검증과 삭제 승인이 필요하다. merged 표시만으로 unused 또는 삭제 가능으로 분류하지 않는다. 보호 P0 세 브랜치는 정리에서 제외한다.
- `docker-compose.release.ipo155.yml`: 로컬 네 확인 경로에서 없음, Git 추적 파일 및 전체 ref의 해당 경로 이력 없음, 저장소 코드/문서 참조 없음. 이전에는 Oracle 존재·참조가 미확인이었으나, 현재 사용자 제공 명령 출력으로 서버 파일 존재와 현재 컨테이너 Compose 목록 미포함을 확인했다. 다른 실행 스크립트·예약 작업 참조는 **UNCONFIRMED**이며 삭제하지 않는다.
- 추적 중인 Compose는 `docker-compose.yml`, `docker-compose.ghcr.yml`, `docker-compose.override.yml`이다. 운영 릴리스 파일 정리는 서버의 읽기 전용 참조 조사와 마운트/이미지 설정 보존 확인 후 별도 승인 대상으로 보고한다. 운영 데이터/Toss 설정 및 Compose 변경 없음.

사용자 제공 Oracle 읽기 전용 출력의 현재 컨테이너 Compose 목록은 `/docker/wealth/docker-compose.ghcr.yml`, `/docker/wealth/docker-compose.override.yml` 두 파일이다. `docker-compose.release.ipo155.yml`은 서버에 존재하지만 이 목록에는 없으며, 다른 배포 스크립트·예약 작업 참조는 아직 미확인이다. 현재 컨테이너에서 사용하지 않는다는 사실만으로 전체 미사용이나 삭제 가능을 판단하지 않는다.

```text
ORACLE_IMAGE_DIGEST_VERIFIED=PASS
COMPOSE_FILES_VERIFIED=PASS
RELEASE_COMPOSE_EXISTS=YES
RELEASE_COMPOSE_CURRENT_CONTAINER_USED=NO
RELEASE_COMPOSE_OTHER_REFERENCES=UNCONFIRMED
BROWSER_SMOKE=NOT_CONFIRMED
```

## PR #159 조사·출시 준비 당시 기록 (현재 운영 상태 아님)

- 운영 기준: 사용자 제공 v2.1.2 / PR #158 / `baee68438fed1822581e83211756304d3f080bc1`. 원격 main도 같은 SHA로 확인했다. 후보 브랜치는 `codex/v212-home-initial-flash-fix`이며 운영 서버는 변경하지 않았다.
- 원인/수정: 구형 초기 HTML을 JavaScript가 현재 홈으로 재구성하던 경로를 HTML-first로 전환했다. 최초 현재 구조, 중복 workspace 방지, 초기 테마 복원을 검증했고 보존 캡처에서 현재 홈 재소실과 구형 UI 노출은 없었다. 인증·금융·IPO·DAY 렌더링 구현은 운영 기준과 동일하다.
- Windows 전체 최종 재검증을 정확히 1회 완료했다: **4,414 passed / 0 failed / 5 skipped / 888 subtests passed / 5 warnings**, **exit 0**, 약 **24분 53초**. 최초 실패 XML은 보존하고 후속 XML을 분리했다. DAY 차트 및 IPO 계약 대상 2건이 이번 전체 실행에서 PASS다.
- 과거 차트 full-run 1회 실패는 이력으로 유지한다. 원인 **UNCONFIRMED**, 비결정성 가능성은 미해소이며 이번 PASS로 원인 해결을 주장하지 않는다. assertion 제거·완화·skip·임의 sleep·제품 CSS 은폐는 하지 않았다.
- 실제 인증 E2E **24개 PASS**, 격리 금융 무결성 및 요청 완료/기록 순서 검증은 관련 구현이 불변인 범위의 보존 결과다. 초기 홈 320/360/390/768/1280px, 테마, 역할, SW/gzip 증거도 구분해 보존한다.
- 기존 모바일 warm 자산 표시 **1698→1396ms**, readiness **2072→1718ms**, CLS **0.243→0.034**. FCP **200→220ms**는 **FAIL_WITH_APPROVED_CANDIDATE_EXCEPTION**으로 유지한다. 이번 후보만의 명시적 사용자 승인이고 다른 후보/P0/미래 버전에는 적용하지 않는다. 다른 성능·보안·데이터 차단 조건은 그대로다.
- 로컬 판정 **WINDOWS_VALIDATION_PASS**, 준비 상태 **PR_READY_PENDING_LINUX_CI**. skip 5개는 외부 live 3개와 Linux 전용 2개다. Linux subreaper/pidfd 2개와 DAY 차트의 실제 Linux CI 통과가 머지·배포 전제다. 기존 선택형 워크플로에 DAY 38개와 IPO 계약 모듈 2개를 추가하고 XML로 대상 수집·무스킵 PASS를 강제했다. 기존 native CI의 Linux 전용 2개 검증은 유지한다. 로컬 CI 정적 검증 PASS, 실제 Linux 결과는 PR/Actions에서 확인한다.
- 앱 **2.1.2**, workspace assets/SW suffix **2.1.2-home1**, 미변경 core JS **2.1.2-r1**. v2.1.3 P0를 합치거나 버전을 선점하지 않았다. **PR 제출 준비 / 실제 Linux CI 결과 대기 / 머지 없음 / GHCR 없음 / Oracle 미배포**다. 제출 후 커밋·PR·CI 상태는 해당 PR/Actions를 따른다. 아래 절은 이전 작업 당시의 기록이다.

## PR #158 개발 당시 기록 — 정적 전송 최적화 (당시 미배포)

기준 main `92956f620e9316b111b419f8c1d01891b7fe2562`에서 공개 `/static` JS/CSS(1KB 이상)에만 표준 gzip(level 5)을 적용한다. API·금융 응답·이미지·저장 형식·계산·스냅샷 순서·인증은 변경하지 않는다. Range·HEAD·ETag/304·MIME·gzip 거부를 보존하고 `Vary: Accept-Encoding`을 설정한다. 디스크 압축 캐시나 영구 파일은 생성하지 않는다.

같은 합성 홈 화면을 새 문서로 각 3회 측정했다(콜드 HTTP 캐시, SW 우회). PC 1280px/4Mbps/20ms에서는 첫 유효 자산 표시 중앙값 **4.06→1.62초**, 초기 준비 **4.56→1.87초**. 모바일 390px/2Mbps/40ms/CPU 4배 제한에서는 **8.54→4.39초**, **9.64→4.96초**였다. JS/CSS 본문 전송량은 **1,835,964→432,675바이트(-76.4%)**, 압축 해제 후 파일 내용은 동일하다. 운영 환경 실측이나 CPU·메모리 절감은 입증하지 않았다. Python 프로세스 CPU는 서버와 CDP 처리가 섞인 대리 지표이며 PC에서 압축 비용 증가가 관측됐다. API 수 차이는 측정 종료 시점 영향이 있어 중복 요청 감소로 주장하지 않는다.

기존 v2.1.3 P0의 가시성·요청 공유·prepare/commit·epoch 방어를 읽기 전용 검토했으며 복제하거나 합치지 않는다. 숨김 탭 렌더·프런트엔드 정리는 P0와 충돌 검토 후 별도로 진행한다. 독립 API의 기존 병렬화와 시세 갱신 성공→대시보드/주식 스냅샷→순자산 스냅샷 의존성은 유지한다. 불확실한 코드/CSS 삭제는 하지 않는다.

앱 버전 **2.1.2**, 정적 원문과 기존 revision **2.1.2-ipo-ui1**은 유지한다(전송 방식만 변경). 원본 P0 27개·기존 worktree를 보존한다. 로컬 집중 회귀 **253 PASS / 1 의존성 경고**, 실제 Chromium **15건** 포함(신규 전송 14건, 기존 관련 239건). Python AST·CI YAML·diff 검사 PASS. 전체 pytest·Oracle 접속은 하지 않았다. 최신 CI 성공 전 머지하지 않고 운영 배포 완료로 기록하지 않는다. 배포 시 고정 Digest 및 영구 데이터/Toss 마운트를 확인하되 롤백 이미지 생성·백업 저장은 하지 않는다.

## PR #157 개발 당시 기록 — IPO·통합 캘린더 UI (당시 미배포)

운영 기준 main `a17ef0681f95a2d874257b796eb25ac9f7840e22`의 PR #156 기능을 유지하면서 안내·출처·기본 링크 스타일 누락과 추가 버튼의 카드 헤더 정렬을 보완한다. 다크 테마 토큰·청약/상장/수익/손실/배당/수입/지출의 기존 색상 의미를 유지한다. 기업명·배지·출처·동작을 분리하고 긴 텍스트와 모바일 월 선택·가족 체크박스의 줄바꿈을 정리한다. 제외·복원·재수집·신청·배정·손익 연결·시장 원본·IPO ID·데이터 판정 로직은 변경하지 않는다.

앱 버전 **2.1.2**, core revision 유지. 수정한 layout CSS·IPO/캘린더 JS와 SW 캐시만 **2.1.2-ipo-ui1**. 별도 `codex/ipo-calendar-ui-polish`에서 작업하며 P0 원본 27개와 기존 worktree를 보존한다. 로컬 관련 회귀 **239 PASS / 1 의존성 경고**, 실제 Chromium **13건** 포함(신규 UI 320·390·768·1280px 4건). 기존 IPO 224건을 유지하고 초기 표시·증권사/과거 필터·공통 레이아웃 검증을 확대했다. 안내/복원 16px·기본 링크색에서 보조정보 10.5~11px·테마색으로 바뀐 합성 화면을 비교했으며 UI 콘솔 오류와 가로 넘침은 없었다. Python/JS·YAML 문법 및 diff 검사 PASS. 전체 pytest·Oracle 운영 확인은 미실행이다. 최신 CI 통과 후 승인 범위에서 Squash Merge하며 미완료 결과를 PASS로 기록하지 않는다. Oracle에는 접속하지 않고 `/docker/wealth`의 기존 Compose와 고정 이미지 파일을 사용하는 배포 명령만 제공한다. 롤백 태그 자동 생성·백업 이미지 저장은 하지 않으며 영구 데이터·Toss 마운트는 유지한다.

## PR #156 구현·검증 당시 기록 — 현재 머지·배포는 사용자 확인 기준

2026-10-19 사용자 운영 정책을 적용한다. Wealth IPO는 편리한 일정 참고·개인 신청 관리 도구다. 목록과 통합 캘린더에서 사용자별 일정을 제외하고, 공모주 **제외 목록 / 다시 표시**에서 복원한다. 제외는 원본 market JSON·IPO ID·가족별 신청·배정·연결을 수정하거나 삭제하지 않는다. 동일 ID·검증된 기업 코드·메타로고스 종목 키로 재수집된 일정은 제외를 유지한다. 날짜가 바뀌면 제외 목록에서 변경 안내를 보고 사용자가 복원한다. 새 날짜를 이유로 자동 재등장시키지 않는다. 제외 목록은 월·진행 상태 필터에 갇히지 않는다.

메타로고스 공개 캘린더는 월별 청약·상장 일정을 제공한다. 우선 활용을 검토했으나 이용 조건·제공 범위의 충분한 확인이 없어 기존 안정적인 수집 경로와 출처 우선순위를 유지한다. 새 외부 수집 경로를 추가하지 않는다. 출처·조회일과 참고용 안내를 표시하며 최신 공시 자동 판정을 완벽하게 보장하지 않는다. 자정 만료·이름 유사도 경고와 접수번호만으로 묶는 처리는 제거했다. 같은 제공자 종목 키 또는 기업 코드와 같은 공모 근거가 일치할 때만 화면에서 묶고 원본 ID별 신청을 보존한다. 운영 엘리스 레코드의 실제 동일성은 미확인이다.

앱 버전 **2.1.2**, core revision 유지. 실제 수정된 IPO·캘린더 JS 및 SW 캐시는 **2.1.2-ipo3**. 원본 v2.1.3 P0는 별도 보존한다. 로컬 관련 회귀 **224 PASS / 1 의존성 경고**(실제 Chromium 목록·캘린더 3건 포함), Python/JS 문법·diff 검사 PASS. 전체 pytest·운영 검증은 미실행이다. 최신 PR CI 통과 후 승인 범위에서 Squash Merge한다. Oracle 직접 접속·배포는 하지 않으며 고정 이미지 배포 명령만 제공한다. 롤백 태그 자동 생성·별도 백업 이미지 저장은 하지 않는다. 기존 이미지·영구 데이터 마운트는 보존한다.

## PR #155 개발 당시 이력 — 현재 머지·배포는 사용자 확인 기준

- 작업 브랜치 `codex/ipo-schedule-status`, 기준 `bdb03220674943ea833b746add12b85cba8bf5b0`. 원본 P0 작업과 분리했으며 운영 v2.1.2는 유지한다.
- 정정요구는 일정 중단, 철회는 해당 공모 중단으로 구분한다. 둘 다 IPO·원래 날짜·사용자 신청 체크를 삭제하지 않는다. 새로운 공식 증권신고서와 연결된 유효 일정이 확인돼야 복원한다.
- DART 장애·자료 부족·회사 불일치는 확인 필요로 표시하며 청약 가능 여부를 확정하지 않는다. 기존 저장 형식의 선택형 sources 메타데이터를 사용하고 일괄 마이그레이션하지 않는다.
- [PR #155](https://github.com/sagesaint84/wealth/pull/155)는 Draft·미병합 상태다. 검증은 합성 집중 테스트와 로컬 미리보기로 한정하며 최신 공식 DART 상태·운영 갱신·사용자 화면 확인과 전체 회귀는 미완료다. 머지·배포는 승인되지 않았다.
- `.github/workflows/ipo-schedule-pr-validation.yml`은 main 대상 IPO PR에서만 실행한다. 코드·합성 자료만 사용하며 Python과 Chromium의 외부 통신은 별도 네트워크 공간으로 차단한다. 기존 Toss 및 main Docker 게시 workflow는 유지한다. CI 결과를 실행 전에 PASS로 기록하지 않는다.
- 이번 집중 검증은 67 PASS(실제 Chromium 캘린더 DOM 1건 포함)다. 최초 3건 실패는 기간 변경 관측의 보호 경로 우회와 간소화된 테스트 응답 검사에서 발생했으며 한 차례 보완 후 재검증했다. Python AST·diff 검사도 통과했다. 전체 pytest 결과로 확대 해석하지 않는다.
- 최초 PR HEAD `29a9a50`의 GitHub Actions 실행 `39219907021`은 SUCCESS다. 이후 최종 관련 회귀를 16개 테스트 파일로 확대해 로컬 142 PASS / 1 warning을 확인했다(Starlette TestClient 의존성 폐기 경고). 확대 범위는 동일한 격리 CI에서 새 HEAD로 재검증하며 완료 전에 성공으로 기록하지 않는다.

> 이 문서는 Wealth 프로젝트의 **현재 상태를 복구하기 위한 첫 진입점**입니다.
> 새 대화, 새 작업 세션, 새 개발자가 시작할 때 가장 먼저 이 문서를 읽습니다.
> 세부 계획은 `docs/ROADMAP.md`, 비밀값·환경설정 원칙은 `docs/SECURITY_AND_CONFIG.md`를 참조합니다.

## 제품 원칙 — 개인 자산관리 편의성 우선

Wealth는 사용 편의성과 자동화를 우선하는 개인·가족 자산관리 도우미이며 전문 세무·회계·신고 프로그램이 아니다. 합리적인 기본값으로 추정하고 추가 입력은 선택으로 둔다. 공식 근거가 충분한 예상 혜택은 자동 반영하되 제외할 수 있고, 부족한 경우 일반 배당을 기본으로 사용자 가정을 허용한다. 실제 입금·원천징수·금융 원본은 보존하며 기존 계산·저장 구조와 UI를 재사용한다. 별도 전문 세무 엔진·중복 UI·불필요한 확인 절차를 추가하지 않는다.

## 작업 시작 전 필수 원칙 — 버전·테스트·문서 동기화

이후 Codex 작업은 이 문서 상단의 원칙과 현재 운영/개발 상태를 먼저 확인한다. 기능 추가·기능 변경·사용자에게 보이는 UI/UX 변경에는 다음 항목을 반드시 적용한다.

1. 변경 규모에 맞게 앱 버전을 갱신한다: 버그 수정·UI 개선은 PATCH, 하위 호환 기능 추가는 MINOR, 호환성을 깨는 변경은 MAJOR.
2. 실제 앱 버전·HTML 앱 버전 메타/화면 표시·서비스워커 캐시 버전을 동기화한다.
3. 수정한 JS/CSS의 캐시 revision과 HTML·동적 loader 참조를 함께 갱신한다.
4. 변경하지 않은 자산 revision은 유지한다. core JS와 연결된 `application-assets-revision`도 앱 버전과 독립적인 파일 revision이다.
5. 버전 검증 테스트 기대값을 함께 갱신하고 실제 회귀를 확인한다.
6. 관련 MD의 현재 상태·작업 이력·검증 결과를 갱신하되 과거 릴리스 이력은 보존한다.
7. 개발 완료·미검증·미병합·미배포를 정확히 구분하고, 기존 결과를 새 테스트/CI 실행 결과로 표현하지 않는다.
8. 죽은 코드·미사용 CSS·임시/더미 파일·불필요한 fixture를 남기지 않는다. 임시 경로 삭제가 정책에 차단되면 우회하지 않고 정확한 경로와 미완료 상태를 보고한다.
9. 브랜치·worktree 정리는 병합 및 운영 배포 검증 후 진행한다.
10. 작업 종료 전 코드·테스트·문서 버전 불일치, 변경 범위 및 임시 경로 정리 상태를 확인한다.

## 현재 상태 — 2026-10-18

현재 앱·운영 버전 **Wealth v2.1.2**, 병합·이미지 발행·Oracle 운영 배포 완료. 문서 정리 브랜치 `codex/v212-postdeploy-docs`, 기준 HEAD/main `255d135b8562b5569a11ac7c213787dccbcc2513`.

사용자 제공 완료 기록: [PR #153](https://github.com/sagesaint84/wealth/pull/153) Squash Merge, main `255d135b8562b5569a11ac7c213787dccbcc2513`, 기능 커밋 `71e5c254f01a57336d31a7b2f634088dfce5ab23`. 전체 pytest **4,353 passed / 2 skipped / 4 warnings / 888 subtests passed**, 집중 테스트 **191 passed / 30 subtests passed**, 기존 Chromium 회귀 **35 passed**. AMD64/ARM64 PR CI SUCCESS ([실행 39103493324](https://github.com/sagesaint84/wealth/actions/runs/39103493324)), GHCR 빌드 SUCCESS ([실행 39103784893](https://github.com/sagesaint84/wealth/actions/runs/39103784893)).

운영 이미지 `ghcr.io/sagesaint84/wealth:255d135`, Manifest Digest `sha256:837709730d1b0d80abf7360b13d71e3c7261d793923befaab2238753429ad7eb`. Oracle ARM64: `V212_PRE_DEPLOY_GATE=PASS`, `V212_IMAGE_GATE=PASS`, `DATA_MOUNTS=PASS`, `V212_COMPOSE_GATE=PASS`, `VERSION_212=PASS`, 최종 HTTP 307, 컨테이너 running / RESTARTS=0, **`ORACLE_V212_DEPLOY=PASS`**. v2.1.1 롤백 이미지 `rollback-before-v212`와 이전 운영 Compose 백업 `docker-compose.release.before-v212.yml`은 보존됐다.

실제 배당 기록에 고배당 분리과세 적용 및 선택형 대상 금액을 추가한다. 공식 자격과 사용자 선택·신청 가정을 분리하며 기존 capital_dividend_mode 호환성을 유지한다. 기존 세전 역산·기록 환율·2026 What-if 계산을 재사용해 전체 세전 금융소득, 감액배당 제외, 고배당 분리과세 제외, 기준 포함액과 여유 금액을 표시한다. 감액배당과 고배당은 중복 차감하지 않으며 현금 하한은 제외 전 총액에만 적용한다. 개인별 2천만원 기준은 정확히 같은 금액까지 기준 이내이고 가족 합계에는 적용하지 않는다. 실제 입금·세전·원천징수 원본 및 기존 배당 카드는 변경하지 않고 과거 기록을 일괄 변환하지 않는다.

**실제 사용자 브라우저 검증 대기:** v2.1.2 세금 유형·금융소득 화면의 최종 사용자 확인은 아직 보고되지 않았다. 운영 배포 성공과 화면 사용자 검증 완료는 구분한다. 위 테스트·CI·배포 결과는 사용자 제공 이력이며 이번 문서 작업에서 테스트 실행이나 Oracle 서버 재확인은 하지 않았다.

금융소득 특례 계산은 기존 2026년/KRW 범위를 유지하고 USD 일반 배당은 저장 환율과 기존 역산을 재사용한다. 공식 공시 조회의 기존 범위·정정 계보 한계는 유지하며 사용자 선택을 공식 자격으로 승격하지 않는다.

### 이전 v2.1.1 운영 배포 기록

사용자 제공 운영 검증: v2.1.1 PR #152 Squash Merge, main `251d51ea4112a117f6748d5c7c73c03a4b274280`. 전체 pytest 4327 PASS / 2 SKIP, Chromium 35 PASS, AMD64/ARM64 PR CI SUCCESS. GHCR 실행 `39085363475` SUCCESS, 이미지 `ghcr.io/sagesaint84/wealth@sha256:000ba9c6b47c09d50899695fd8a51619f1eab0a25e24c8dd46b5019077e3cdba`. Oracle ARM64 IMAGE_GATE/DATA_MOUNTS/VERSION_211/ORACLE_DEPLOY=PASS, HTTP_STATUS=307, RESTARTS=0. 이번 작업에서 운영 서버를 재검증한 결과가 아니다.

## 이하 v2.1.1 개발 당시 기록

## v2.1.1 — 실제 배당 기록 및 차트 UX

- 실제 기록에 선택형 `capital_dividend_mode`(AUTO/MANUAL_ON/MANUAL_OFF), `estimated_tax_rate`(0~1), `capital_exempt_amount`(입금 통화)를 보존한다. gross_amount/tax/fee를 우선하며 생략·명시적 0을 구분한다. 일괄 마이그레이션은 없다.
- 입금액만으로 기존 국내 15.4%/USD 15% 상수를 재사용해 세전·세액을 읽기 전용 추정한다. 직접 세전 입력, 기존 세액, 부분 감액배당 및 저장 환율을 우선한다. 세금 상세는 선택이며 기존 실제 입금액/원화 환산액을 수정하지 않는다.
- 기존 B1 원문 파서·사용자별 DART 조회를 재사용한다. 종목/지급일/receipt/이벤트 범위가 맞고 구성금액이 확인되면 감액배당 공식 구성 근거로 안내하고 비율에 따라 예상 역산한다. 개인 비과세 자격을 법적으로 확정하지 않는다. 사용자 직접 적용/제외가 우선하고 미확인은 일반 배당 추정이다. 기존 B2 미리보기와 별도로 실제 기록 원천징수액에 혜택을 재차 차감하지 않는다.
- 실제 카드: 선택 월 입금, 연도 총 세전(일부 예상값 포함), 연도 전체 실제 누적, 선택 월 종목/건수. 이자는 배당 합계에 넣지 않고 예상 모드 카드는 유지한다.
- 기존 통합 state/flow 차트에 공통 금액 툴팁을 연결한다. PC hover·모바일 tap·키보드, drag/pinch 취소 정책을 사용하며 큰 SVG 클릭 영역을 추가하지 않는다. 예상 배당 기존 SVG에도 같은 함수를 연결한다. 별도 렌더러의 다른 차트는 이번 범위가 아니다.
- 주식/순자산 최신 표시는 같은 집계 원본의 마지막 유효 저장 기록·날짜를 사용하며 0과 기록 없음을 구분한다. 최신 표시는 로드한 기록 중 최신이고 스크롤 위치별 금액은 툴팁에서 확인한다.
- 변경 JS: wealth.js / wealth-timeseries-unified.js / 동적 loader wealth-planning-model.js revision `2.1.1-r1`. 앱/HTML/SW 2.1.1; 미변경 B2·AccountInfo 등 자산 revision 유지.
- 합성 서비스·저장/API·카드·Chromium 툴팁/모바일·최신 주식 금액 테스트를 작성했다. **이번 pytest 및 Chromium 실행 없음**. 실제 화면·핀치/드래그·Y축·순자산 소유자 전환은 사용자 집중 회귀가 필요하다. 과거 PASS 수치를 이번 검증 결과로 사용하지 않는다.

## 이하 v2.1.0 개발 당시 상태 및 검증 이력

당시 개발 기준: **Wealth v2.1.0**, `codex/v210-capital-dividend-evidence` (PR 미병합·운영 미배포).
Oracle 운영은 **Wealth v2.0.3**, 코드 `b1e6e59d0f650db6023cdc7bf95c1b22d2f5694b` 및 이미지
`ghcr.io/sagesaint84/wealth:b1e6e59`를 유지한다. 문서 전용 PR #150까지 반영된 main은
`a28d31995df3af71ed945b9fe61968064a1dd757`이며 이후 GHCR 성공은 Oracle 재배포를 의미하지 않는다.
과거 PR #147·#149 및 개발 당시의 미병합·미배포·실패 기록은 아래에 보존한다.

## v2.1.0 개발 상태 — 감액배당 Evidence A / B1 / B2

- Phase A 구현·로컬 검증 완료: 이벤트 혼합 방지·인용문 상대 span·Decimal/null/0 계약을 유지한다.
  보호 커밋 `f290d9b211b166e49e320d38fa0a2bdd571bfad7` 직전 검사 84 PASS, subtests 39 PASS.
  이전 단계의 71 PASS + 관련 회귀 13 PASS 기록과 이번 커밋 전 재실행을 구분한다.
  원본 보존 브랜치/커밋 `6c88396b036d8826979f0379d255d4e6f4055194`를 유지한다.
- Phase B1 읽기 전용 연결: 같은 공시 원문을 재사용하며 추가 document 요청은 없다.
  공식 조회의 `evidence[code].capital_dividend_evidence`를 배당 요약 최상위 동명 map으로 전달한다.
  기존 structured_decision_disclosure·forecast_source·월별 항목·스냅샷 계약에는 근거를 섞지 않는다.
  receipt/URL/접수일/조회일·보통주 대상·파서 버전·구성금액·제한된 인용문/span을 보존한다.
  available은 근거 조회 완료만 뜻하며 amount_status·이벤트·정정·재원 상태와 별도로 해석한다.
  구성 파서 오류는 신규 근거만 unavailable로 처리한다. 현금배당 파서 오류와 독립적으로 실행하며
  현금배당 확인이 실패하면 신규 구성금액이 verified여도 기존 금액을 확정하거나 예상액에 반영하지 않는다.
- 정정 관계는 not_resolved다. 조회는 기존 370일·첫 페이지 100건이며 날짜/접수번호 순 선택을 바꾸지 않는다.
  [OpenDART 공시검색 가이드](https://opendart.fss.or.kr/guide/detail.do?apiGrpCd=DS001&apiId=2019001)의
  정정 제목과 rm(정/철)을 확인한다. 선택 공시의 후속 정정 표시·조회 내 철회·동일 receipt 메타데이터
  충돌은 신규 구성금액을 미확인 처리하며 원공시 관계나 동일 이벤트를 추론하지 않는다.
  재원 설명이 없으면 not_confirmed, 개인 과세는 항상 not_assessed다. 인용문은 plain text이며
  향후 UI는 textContent/escape가 필요하다. B1 단계에서는 UI·개인 비과세·분리과세 세율을 구현하지 않았다.
- B2 개발 구현(미병합·미배포): 배당 화면과 세금 What-if가 공유하는 한 패널에 이벤트별 예상 혜택을
  표시한다. AUTO는 충분한 공식 근거·적용 연도·이벤트·금액이 확인될 때만 반영하고, MANUAL_ON은
  사용자 가정 적용, MANUAL_OFF는 일반 배당 계산으로 처리한다. 대상 금액 미확인 시 직접 입력을 요구한다.
  고배당기업은 기존 high_dividend_qualification.py·2026 누진세·What-if를 재사용하며 새 세율표는 없다.
  현재 AUTO 범위는 2026 지급·2025 배당기준일/공식 사업연도 일치·2026 결정/접수·정정 경고 없음·
  공식 대상 이벤트 금액 확인 조건이다. 최근 기업 자격만으로 다른 연도에 확대하지 않는다.
  현재 B1은 개인 감액배당 적용 요건 not_assessed와 정정 관계 not_resolved를 유지하므로 구성금액
  verified만으로 감액배당 AUTO 비과세를 적용하지 않는다. 개인별 적용 근거 수집은 미구현이다.
  수동 감액배당 가정은 가능하며 적용한 금액을 고배당기업 대상에서 다시 차감하지 않도록 분리한다.
  공식 판정과 선택을 별도로 관리하며 사용자 선택은 소유자·이벤트·연도별 화면 메모리로 제한한다.
  새 설정 저장 체계는 만들지 않았고 새로고침하면 AUTO로 돌아간다. 인증 범위 토큰이 바뀌면 이전
  선택 요청을 거부하며 소유자/연도 변경·늦은 응답·실패 입력 초안을 분리한다.
  화면에 기본 세후 카드와 별도 계산이며 자동 합산하지 않음을 명시한다. 예상 차이는 선택 이벤트 소계에 한정한다. 기존 일반 세후 카드/연간 예상액·실제 배당 입금·원천징수·
  실현손익·금융 원본은 수정하지 않는다. 고배당기업은 신고 신청이 필요하고 국세만 비교하며 지방세·
  종합과세 대비 절세를 확정하지 않는다. 전문 세무 판정 엔진·새 데이터베이스·중복 세금 엔진은 없다.
  2026년 이외 계산, 선택 영구 보존, 전체 정정 계보 해결은 미구현이며 일반 배당을 기본값으로 유지한다.
- B2 최종 합성/mock 검증: Python 3.14.2, bytecode/pytest cache 차단.
  서비스·API·What-if/누진세·공식 출처·금융 스냅샷·버전 등 21개 모듈 **214 PASS / 0 FAIL / 0 SKIP**,
  subtests **69 PASS**, 26.05초. 이는 이전 B1 최초 214 PASS/51 subtests와 다른 이번 B2 결과다.
  기존/신규 Chromium 모듈 **28 PASS / 0 FAIL / 0 SKIP**, 115.68초. 중복 없는 합계 **242 PASS**.
  320/390/1280px에서 선택·입력·자동 복원·소유자/연도 전환·XSS/overflow 방지를 확인했고,
  실패 시 입력 초안 유지·늦은 사용자 응답 차단을 검증했다. 기존 예상 총액·스냅샷 계약과 금융 writer
  미호출을 합성/mock으로 확인했다. 기존 Starlette/httpx deprecation 경고 1건은 실패가 아니다.
  변경된 배당 출처 JS·What-if JS/CSS revision은 `2.1.0-b2`다. 새 파일·더미 fixture·설정 저장소는 없다.
- B2 커밋 직전 핵심 재검증: 계산·AUTO/수동·API 격리·기존 세후·버전/정적 검사 69 PASS, subtests 25 PASS, Chromium 4 PASS(24개 기존 검사는 이번 실행에서 deselect). 총 73 PASS / 0 FAIL / 0 SKIP. 기존 242 PASS와 별도 실행이다. 기본 카드와 별도 계산 문구 및 모바일 DOM 단언을 보완했다.
- 개발 앱/HTML/SW는 2.1.0, 미변경 AccountInfo `2.0.3-ai1` 및 core `2.0.2-r7` revision은 유지한다.
  B2 전체 pytest·실제 외부 API·CI·v2.1.0 PR 병합·운영 배포는 미실행이다. 기존 임시 경로·롤백 이미지는 건드리지 않는다.
- 최초 B1 구현·로컬 집중 검증 기록: Python 3.14.2, bytecode/pytest cache 차단, 합성/mock만 사용한
  배당 구성/공식 소스/사용자 격리/고배당기업/이벤트/스냅샷/Intelligence/세후/금융소득/분리과세/
  앱 버전/money-input/SW runtime 13개 모듈 **214 PASS / 0 FAIL / 0 SKIP**, subtests **51 PASS**, 10.27초.
  원문 재사용·오류 격리·정정 미확인·JSON/plain-text 경계·사용자별 키 전달을 검증했다.
  Phase A 커밋의 소스와 현재 소스를 같은 모의 API 응답으로 실행해 새 근거 영역을 제외한 응답 전체,
  고배당기업 자격 및 저장 스냅샷이 동일함을 확인했다. Phase A 71개 테스트를 유지하며 실제 호출을
  금지하던 옛 소스 문자열 단언 한 곳은 B1 연결/금융 저장 불변 테스트로 대체했다.
  과거 Git 객체를 읽는 대조는 로컬 읽기 전용 검사로 실행했으며 CI 회귀는 동일한 기존 원문 조회
  계약을 모의해 shallow checkout에서도 로컬 보존 커밋 객체에 의존하지 않는다.
  Python 6개 파일/SW 문법·기존 계산 함수 AST·전체 미변경 JS/CSS·git diff --check PASS.
  이번 테스트용 임시 부모 경로 자동 제거 확인. 이 결과는 전체 pytest·외부 API·CI·운영 검증을 뜻하지 않는다.

- B1 감사 보완: 원문 다운로드 1회, 파서 양방향 실패 독립성 및 ZIP/개별 파서 실패 구분을 검증했다.
  정상 목록 부재(013 포함)는 decision_not_found, 명시적 API 오류는 source_unavailable와 안전한
  api_status, 비정상 응답은 invalid_response, 요청 실패는 source_request_failed로 구분한다.
  API 오류 시 기존 정기보고서 fallback, HTTP/JSON 해석 실패 시 기존 요청 실패 경로를 유지한다.
  격리 집중 13개 모듈 **222 PASS / 0 FAIL / 0 SKIP**, subtests **72 PASS**(14.10초).
  Phase A·수정 전 B1·수정 후 B1의 12개 합성/mock 비교에서 기존 금융 응답·스냅샷·요청 횟수가
  동일하며 금융 writer와 사용자 데이터 경로 함수는 미호출이었다. 이전 214 PASS 기록과 구분한다.
  감사 시작 시점의 수정 전 B1 복사본에서 비-live 전체 재실행: **4,278 PASS / 0 FAIL / 2 SKIP**,
  subtests **849 PASS**, 4 warnings, 1338.93초, 종료 코드 0. Linux 커널 subreaper/pidfd 통합 검사
  2개는 기존 플랫폼 조건으로 skip됐고 tests/live의 실제 외부 API 3개 모듈은 제외했다.
  이전 중단 실행의 실패는 재현되지 않아 node ID·예외·assertion·원인 UNKNOWN이며 Phase A와
  동일 실패 node 비교는 미실행이다. 이번 무실패 재실행으로 이전 기록을 성공 처리하지 않는다.
  수정 후 B1은 위 집중 222 PASS 및 금융 12조건 비교로 검증했으며 전체 재실행·실제 API·CI는 미검증이다.
  이번 임시 경로 `C:\Users\Public\Documents\ESTsoft\CreatorTemp\wealth-b1-contract-ltai1nsz`의
  복사본 재귀 삭제는 자동 승인 검토의 blocked by policy로 차단됐다. 우회하지 않았으며 로그·복사본은
  정리 미완료 상태다. 기존 사용자 임시 파일과 보존 브랜치/커밋은 건드리지 않았다.

## 1. 과거 v2.0.3 운영 상태 기록

### v2.0.3 / PR #149 — 병합·이미지 발행·Oracle 배포 완료

- 운영 main: `b1e6e59d0f650db6023cdc7bf95c1b22d2f5694b`.
  Native AMD64/ARM64 [CI run 38930119488](https://github.com/sagesaint84/wealth/actions/runs/38930119488) SUCCESS,
  [GHCR run 38931035808](https://github.com/sagesaint84/wealth/actions/runs/38931035808) SUCCESS.
- 운영 이미지: `ghcr.io/sagesaint84/wealth:b1e6e59`. Oracle ARM64의 `/docker/wealth`, 컨테이너 `wealth`.
  사용자 제공 10분 안정성 결과: `RUNNING=true`, `RESTARTS=0`, `EXIT=0`, `HTTP=307`.
  금융 데이터/Toss 마운트는 PASS이며 이전 롤백 이미지는 보존 확인됐다. 후속 배포에서도 데이터 마운트와
  검증된 롤백 이미지를 임의 삭제하지 않고 기존 롤백 보존 정책을 유지한다.
- 사용자 실제 브라우저 확인 6개 항목 모두 정상: 계좌 카드 표시, PDF 잔액 전체 표시, 은행 신규 잔액 편집,
  증권 참고값 구분, 버튼 접근성, 기존 자산 데이터 유지. 실제 신규 계좌 등록 및 전체 금융 API 실거래
  검증 완료를 뜻하지 않는다. Oracle/브라우저 결과는 사용자 제공 확정 기록이며 이번 문서 작업에서
  배포·운영 검증을 다시 실행한 결과가 아니다.
- AccountInfo 반응형 UI는 운영 반영 완료이며 parser·금융 저장 API·중복·Owner·마스킹·증권 예수금
  정책을 유지한다. 앱/HTML/SW는 2.0.3, AccountInfo 자산은 `2.0.3-ai1`, 미변경 core는 `2.0.2-r7`이다.
  개발 당시 로컬 집중 검증은 **129 PASS / 0 FAIL / 0 SKIP**다. 전체 pytest 및 실제 금융 실거래 전체 범위는
  해당 집중 검증과 구분한다.
- PR #147은 이전에 CI·병합·Oracle 배포 완료된 이력이며 당시 운영은 v2.0.2 / `113c663`이었다.
  이번 문서 전용 브랜치는 `codex/v203-postdeploy-docs`, 기준 HEAD는 위 운영 main이다.
  이전 OCR·AccountInfo 브랜치와 worktree는 이번 문서 단계에서 제거하지 않으며, 시스템 임시 경로
  두 개의 이전 정책 차단 상태도 우회하거나 추가 삭제하지 않는다.
- 이번 배포 완료 문서 정리의 로컬 검증: 문서 버전 동기화·HTML 버전/revision·서비스워커 캐시
  기존 테스트 **3 PASS / 0 FAIL / 0 SKIP**, `git diff --check` PASS. 정확히 네 MD만 변경했으며
  기존 10개 작업 원칙과 하단 과거 기록은 원문 대조로 보존을 확인했다. 기능·테스트 코드는 변경하지
  않았고 CI·Oracle 배포·실제 계좌 등록을 이번 작업에서 재실행하지 않았다.

## v2.0.3 개발 당시 구현·검증 이력

아래는 PR #149 병합·운영 배포 전 기록이다. 현재 AccountInfo 상태는 위 운영 완료 항목을 따른다.

### v2.0.3 AccountInfo PDF 반응형 미리보기 — 2026-10-17 (당시 개발 완료·미병합·운영 미배포)

`wealth-ocr`의 깨끗한 기존 OCR 브랜치 HEAD `cb6f87b13d774a101157a7a3d6a0ef7febb3492f`와
`origin/main`의 운영 커밋 일치를 확인한 뒤, 같은 worktree에서
`codex/v202-accountinfo-pdf-responsive-preview`를 `origin/main` 기반으로 생성했다.
UI 구현 커밋은 `ebd66452e185ddbf3e0d2a7cc6d6a290790c6dc7`이며 당시 버전·문서 동기화는 그 후속 변경이었다.
원본 wealth와 감액배당 작업은 변경하지 않는다.

- PDF 미리보기의 7열 테이블을 계좌 카드로 바꾼다. 320/390/768px는 1열,
  911/1280px는 2열이며 긴 상품명과 PDF 잔액을 잘림·말줄임 없이 표시한다.
- PDF 전용 selector와 모드 상태로 dialog 폭/높이를 제한하고 미리보기 한 곳만 스크롤한다.
  제목·파일/소유자 선택·취소/추가 버튼과 키보드·label 접근성을 유지한다.
  CSV/XLSX로 전환하거나 닫을 때 PDF 전용 상태를 해제하고 기존 안내·폭·동작을 복원한다.
- 증권 PDF 잔액은 편집 불가능한 원본 참고값이며 신규 예수금 0원 정책을 유지한다.
  은행 원본 참고값과 신규 등록 잔액 입력은 분리하며, 미확인 0원/실제 0원·편집·최종 확인·
  중복/소유자 충돌 방지를 유지한다. parser·Owner·마스킹·금융 API·계산은 변경하지 않는다.
- APP_VERSION·HTML 메타/하단 표시·서비스워커 캐시는 **2.0.3**, importer·loader·dialog CSS revision은
  `2.0.3-ai1`로 정리한다. 미변경 core JS와 연결된 `application-assets-revision`은 `2.0.2-r7`을
  유지한다. 관련 테스트도 앱 버전과 파일 revision을 구분한다. 당시 새 UI는 개발 완료·미병합·운영 미배포였고
  전체 CI·배포 검증은 미완료였다. 해당 동기화 작업에서는 커밋·푸시·PR 생성·병합·배포를 하지 않았다.
- **당시 v2.0.3 동기화 후 실제 재검증**: 기존 AccountInfo/UI/버전 네 모듈 **82 passed**, 164.96초.
  추가 서비스워커 runtime·배당 source/What-if 자산 revision 회귀 세 모듈 **47 passed**, 8.19초.
  합계 **129 PASS / 0 FAIL / 0 SKIP**. Python 7개 파일은 bytecode 생성 없이 문법 확인,
  JavaScript 3개 파일은 `node --check`, 최종 `git diff --check` PASS다.
  앱·HTML·서비스워커 일치와 미변경 자산/AccountInfo 소스 보존을 정적 대조했다.
  저장소의 `2.0.2` 검색 결과 중 운영·과거 릴리스/PR 검증 스냅샷·미변경 자산 revision은 보존한다.
  전체 pytest·전체 CI·배포는 해당 로컬 검증에 포함하지 않았다. 원본 wealth는 수정하지 않았고 실제
  금융 데이터·`.env`는 열거나 수정하지 않았다. 테스트는 별도 시스템 임시 경로의 합성 데이터만 사용했다.
- UI 구현 당시 격리 집중 검증: Chrome UI·AccountInfo frontend·release version·money-input 네 모듈
  **82 passed / 0 failed / 0 skipped**, 162.76초. 실제 Chromium에서 가상 36계좌의
  320/390/768/911/1280px × purple/white/oled × 은행/증권 30개 조합을 확인했다.
  금액/상품명 전체 가시성·단일 스크롤·가로 overflow 부재·선택/비활성·키보드/버튼 접근성과
  은행 잔액 편집/0원 등록·증권 예수금 0원 payload·취소 무저장·CSV/XLSX 복원을 검증했다.
  PDF.js 의존성만 합성 대체했으며 실제 사용자 PDF·금융 데이터는 사용하지 않았다.
  변경 JS 2개 Node 문법 검사·`git diff --check` PASS. parser·중복·Owner·마스킹·금융 API/payload
  생성 함수는 기준 소스와 동일함을 정적 대조했다. 전체 pytest·Native CI·운영 검증은 미실행이다.
- 정리 상태: 저장소 내 신규 fixture/더미 파일은 없다. 이전 UI 검증과 이번 버전 재검증의 시스템
  임시 부모 경로는 삭제 요청이 자동 승인 정책에 차단되어 남아 있다. 우회하지 않았으며 정확한 경로는
  작업 종료 보고에 기재한다. 이 정리 미완료 상태를 테스트 성공과 구분한다.

### 이전 PR #147 개발·검증 기록

다음은 병합·운영 배포 전 단계별 기록이다. 현재 운영 상태와 AccountInfo 배포 완료 상태는 문서 상단 운영 항목을 따른다.

### PR #147 Chromium teardown 경합 보정 — 2026-10-16 (미검증)

기준 HEAD `e5369022f242d44c14b5cf441d7bc77ba85cb1ba`. 사용자 제공 Actions `38910472439`는
AMD64 **456 passed / 3 errors**, ARM64 **456 passed / 15 errors**로, 기능 테스트는 통과했으나
Chromium 프로필 삭제 중 `ENOTEMPTY`·하위 파일 `ENOENT` 경합으로 teardown이 실패했다.
`cleanup_profile()`만 최소 수정하여 기존 `PermissionError`와 함께 두 경합을 기존 제한 시간 안에서
재시도한다. `ENOENT`는 프로필 루트가 실제 소멸했는지 `lstat`으로 확인하고, 남아 있으면 재시도한다.
기한 초과는 실패이며 예상하지 못한 `OSError`는 전파한다. Chrome 종료 및 실행 중 프로필 보호는 유지한다.
결정적 단위 테스트를 추가하고 기존 cleanup 테스트는 보존했다. workflow·운영 설정·기능/UI 테스트·
금융 저장·OCR·APP_VERSION 2.0.2는 변경하지 않았다. 이번 수정 후 테스트·CI는 미실행이며 성공 여부는
미검증이다. 커밋·푸시·병합·배포는 수행하지 않았다. 아래 실패·검증 기록은 이전 단계 이력이다.

### PR #147 Chromium CI 시작 오류 보정 — 2026-10-16 (미검증)

기준 브랜치 `codex/v202-ledger-ipo-ocr-import`, 커밋
`410289e362c9b114c07a6d2ab8e09b38c877102e`. 사용자 제공 Actions `38908552179`는
AMD64/ARM64 각각 **426 passed / 30 errors**이며 30건 모두 Chromium의 `No usable sandbox` 시작 오류다.
기존 설치 구간에서 Playwright 실행 파일을 확인하고 CI 임시 `RUNNER_TEMP/chrome` wrapper로 호출한다.
기존 harness가 먼저 찾는 `chrome` 이름으로 노출하며 `exec`로 인수와 종료 코드를 전달한다.
`--no-sandbox`는 해당 synthetic loopback 테스트 환경에만 적용한다. 실제 브라우저 테스트 30건과
기존 네 회귀 모듈을 유지하며 시작 오류·skip·failure·error는 계속 CI를 차단한다.
운영 Chromium·Dockerfile·네트워크/비특권 컨테이너 제한·국민연금 필수 검사·정확도 진단 및 금융/OCR/
AccountInfo 코드는 변경하지 않는다. APP_VERSION 2.0.2와 정적 revision을 유지한다.
이번 수정 후 테스트·CI는 미실행으로 양쪽 runner 성공 여부는 미검증이다. 커밋·푸시·병합·배포는
수행하지 않았다. 아래 CI 분리 및 실패 이력은 이전 단계 기록이다.

### PR #147 마지막 CI 정리 — 안전성 필수 / 정확도 별도 진단 — 2026-10-16

APP_VERSION **2.0.2**, `wealth-ocr` / `codex/v202-ledger-ipo-ocr-import`, 기준 커밋
`a1365a921726c840a74657b28d9d3fb0a26f077a`의 후속 개발 변경이다. 작성 당시 운영 미배포다.
O2 사용자 확인형 가계부 가져오기는 유지하며, OCR 정확도 개선 없이 CI 판정만 분리한다.

- **안전성 필수 gate**: production preview/worker 정상 실행, 엄격한 응답 형식, 루트·각 후보의
  `review_required`, 공개 fixture에 없는 연도·소유자·계좌의 미확정, 금융 sentinel byte 불변,
  추가 금융/사용자 경로 미생성, 임시 입력 및 작업 폴더 정리. worker 오류·잘못된 JSON·자원 제한이나
  보안 정책 위반·정리 실패는 계속 CI 실패다. 기존 국민연금 worker·PNG/PDF 정확값 검사도 필수다.
- **정확도 진단**: 기존 `validate_ledger_result()`를 변경하지 않고 실행하며 기존 `EXACT` 필드별
  결과도 유지한다. 위 안전 gate를 통과한 편집 가능한 후보의 인식값·거래처·행 수 등의 불일치는
  `ACCURACY MISMATCH`, 정확값 일치는 `ACCURACY MATCH`로 안전성 PASS와 구분한다.
  문서 종류 `unknown`은 경고가 있고 후보가 비어 있는 검토 상태일 때만 수동 입력 대상으로 허용한다.
  네 입력의 불일치 수를 요약하되 정확도 실패를 PASS로 표현하지 않는다. 기존 진단 실행의 오류도
  무시하지 않으며, 새 OCR 알고리즘·재인식 방식·진단 시스템은 추가하지 않는다.
- **기능 회귀 gate**: 기존 smoke·worker/자원 제한·확정 저장·Chrome 검토 흐름 테스트 네 모듈을
  native PR workflow에 연결한다. 모듈 누락·skip·failure·error는 실패다. 사용자 확인 없는 저장 거부,
  수동 행 추가·미확인 문서의 수동 입력, 실패 시 초안 유지·중복 확인·응답 유실 후 재검토를 유지한다.
  기존 비루트·네트워크 차단·읽기 전용 컨테이너 정책도 유지한다.
- **범위**: ops smoke·관련 테스트·기존 workflow·문서만 수정한다. 금융 저장·OCR 알고리즘·기대값·
  AccountInfo·APP_VERSION·정적 revision은 변경하지 않는다. 폐기한 RapidOCR 개발은 재개하지 않는다.
- **검증 상태**: 이번 CI 분리 변경 후 테스트·문법 검사·Native CI는 미실행이다. 아래 사용자 제공
  110 PASS 및 이전 검증/실패 수치는 이 변경 이전 이력이며 이번 CI 성공을 뜻하지 않는다.
  실제 양쪽 native runner 통과·배포 가능 여부는 실행 결과 확인이 필요하다. 커밋·푸시·병합·배포는
  이번 작업에서 수행하지 않았다.

### PR #147 O2 사용자 확인형 OCR 저장 — 2026-10-16 (개발 변경 — 작성 당시 운영 미배포)

APP_VERSION **2.0.2**. `wealth-ocr` / `codex/v202-ledger-ipo-ocr-import`, 기준 HEAD
`c1b301fe14e2e15ed2e97ceb7a21993279f0e277`에서 PR #147 개발 진행 중이다.
기존 O1의 읽기 전용 OCR 후보 미리보기에서 **O2 사용자 확인형 가계부 저장**으로 확장했다.
OCR 분석 자체는 읽기 전용이고, 저장은 사용자가 편집·선택·검토·최종 확인한 거래만 대상으로 한다.
작성 당시 운영 미배포 상태이며 아래 과거 단계의 읽기 전용·O2 미구현 설명은 당시 이력이다.

- 은행/카드 PDF·PNG·JPG 거래 후보를 편집하거나 수동 행을 추가할 수 있다. 미확인 금액은
  `0원(미확인)`으로 표시하되 가계부 저장 전에는 유한한 양수 금액·전체 날짜·종류·소유자·분류 등
  필수값을 확인한다. 선택한 행만 중복 검토 후 최종 확인하여 저장한다.
- 중복 의심은 실제 기존 거래와 선택한 OCR 행끼리 날짜·거래 종류·소유자·금액을 비교한다.
  거래처·시간 수정만으로 중복 의심을 해제하지 않는다. 별도 거래 확인 후 다시 검토하면 유사 거래도
  등록할 수 있다. 서버는 금융 잠금 안에서 revision·review_token·중복 확인을 재검사하고 원자적으로
  저장한다. OCR 잔액으로 계좌·카드·배당 잔액이나 원거래를 변경하지 않는다.
- 영수증 신규 생성·보관 기능과 영수증 기반 재시도, 10,000건 제한은 없다.
  기존 `document_import_requests` 메타데이터는 유지한다. 응답 유실 시 자동 commit POST 재전송 없이
  초안을 유지하고, 기존 거래 재조회 후 사용자가 저장 여부·중복 후보를 다시 확인해야 한다.
  현재 화면은 `request_id`를 보내지 않지만 서버의 기존 클라이언트 호환 허용과 재저장 차단 테스트는
  유지한다. 이 값은 저장·재시도 권한을 부여하지 않으며 오래된 revision은 다시 검토해야 한다.
- AccountInfo PDF는 PDF.js 브라우저 텍스트 추출을 유지하며 Tesseract OCR으로 바꾸지 않았다.
  신규 은행계좌 잔액을 직접 수정할 수 있고 미확인 잔액은 0원으로 기본 미선택한다. 사용자의 명시적
  선택과 최종 확인 후 0원 등록도 가능하다. 저장 직전 기존 계좌 중복·소유자 충돌을 재확인하고
  기존 계좌 잔액을 자동 덮어쓰지 않는다. 증권 PDF 잔액은 예수금으로 반영하지 않으며 신규 예수금은 0이다.
- 현재 정적 revision: OCR JS·money-input·AccountInfo loader `2.0.2-review2`, OCR CSS
  `2.0.2-review1`. 기존 테스트 기대값과 일치하며 이번 문서 갱신·최소 정리에서 변경하지 않았다.

검증 구분:

- **사용자 제공 최신 이력**: 최종 집중 pytest **110 PASS / 0 FAIL**, 격리 환경 **PASS**,
  `git diff --check` **PASS**, 임시 테스트 폴더 정리 **PASS**. 이번 문서 정합성 수정 전에 완료된
  사용자 검증 결과이며 전체 pytest 무실패 실행을 뜻하지 않는다.
- **사용자 제공 이전 이력**: 집중 pytest **151 PASS**, 전체 pytest **4115 PASS / 3 FAIL / 5 SKIP**,
  실패 3건 별도 격리 재검증 **3 PASS**, JavaScript 문법 검사 **PASS**, 임시 폴더 정리 **PASS**.
  전체 실행의 실패와 격리 재검증은 별도 결과이며 전체 무실패로 바꾸어 기록하지 않는다.
- **이번 문서 정합성 수정 후 미실행**: 테스트, Node 문법 검사, Native CI.
  제공된 결과를 이번 문서 수정 후의 새 검증 결과로 해석하지 않는다. 실제 OCR 정확도·Native CI 성공도
  이 수치로 주장하지 않는다.

### 과거 단계별 구현·검증 이력

다음은 각 단계 당시의 범위·실패·검증 기록이며, 현재 개발 상태는 위 O2 항목을 따른다.

### PR #147 Native party diagnostic only — 2026-10-15

기준 feature `883b4cf`, Draft/Open PR #147의 run 38715245006은 AMD64/ARM64 모두
은행 PNG 거래처명에서 실패했다. 이번 단계는 원인 확인용이며 파서·알고리즘·fixture·금액·
기존 exact assertion을 변경하지 않는다. Tesseract 5.3/5.5 버전 차이를 원인으로 단정하지 않는다.

ops smoke만 공개 `/fixtures/bank.png`의 실패 시 별도 private subprocess에서 실제 처리 경로를
한 번 재실행하고, 실제 소스 AST에 연결한 읽기 전용 실행 추적으로 첫째/둘째 거래처를 구분한다.
원래 preview와 진단 재실행 결과는 분리한다. 원래 후보/음절 분리, 신뢰도 구간, bbox 검사·겹침,
PSM 7 호출과 TXT/TSV 생성·검사·문자 비교·채택·실행된 거부 분기를 관측한다.
확인하지 못한 단계는 unknown이며, 출처·좌표·원문·이름·금액·전체 JSON은 출력하지 않는다.
출력은 허용된 boolean/고정 코드/호출 횟수/신뢰도 구간과 검증한 실행 버전에 한정한다.

운영 함수·콜백을 교체하지 않으며 production preview 반환 계약과 API를 변경하지 않는다.
새 운영 모듈·금융 writer는 없고, 국민연금 OCR은 유지한다. 합성 입력만 별도 그룹에서 실행해
75초 timeout 시 회수하고 private 파일을 정리한다. 로컬 mock 추적 검증과 실제 native 결과는
구분하며, 기존 단언이 실패하면 CI는 계속 실패한다. 이후 알고리즘 수정은 자동 진행하지 않는다.
APP_VERSION 2.0.2 유지. 전체 pytest·O2·공모주 OCR·Merge·Deploy는 범위 밖이다.

진단 코드 최종 격리 집중 **329 passed / 0 failed / 0 skipped / 2 warnings**, 173.58초
(기존 308 + 신규 21), Python syntax·git diff --check PASS, 생성한 테스트 임시 경로 제거 확인.
로컬에서는 mock 도구 출력으로 실제 분기 추적을 검증했으며 실제 Tesseract는 실행하지 않았다.
새 native Actions는 원인 확인용이고 기존 거래처 단언이 실패하면 NATIVE_OCR_CI=FAIL이다.

### PR #147 TXT/TSV evidence hotfix — 2026-10-15

기준 feature `e30190d`, Draft/Open PR #147의 native run 38710555716은 두 플랫폼 모두
은행 PNG 거래처명에서 실패했다. 기존 278 PASS는 로컬 회귀이며 native 전체 성공이 아니다.
같은 PSM 7 출력의 정상 TXT와 음절별 TSV를 합성해 기존 경로의 실패 4건을 먼저 재현했다.
현재 PC에는 실제 Tesseract/Docker가 없어 실제 native 결과는 새 커밋의 Actions로 확인한다.

최소 보정은 가계부의 기존 한 행 재인식만 대상으로 한다. 한 번의 Tesseract 실행에서 TXT/TSV를
동시에 만들고, TXT 문장을 보존하며 TSV로 위치·신뢰도를 검증한다. 비공백 문자열은 문자 일치
비교에만 사용하고 후보 문자열을 만드는 데 쓰지 않는다. 정상 단어 공백은 유지하고, 빈/복수 행·
금액/숫자·불명 특수문자·서로 모순되는 근거는 미확인이다. 금액은 TXT/TSV 양쪽 strict 해석과
기존 전체 페이지 금액/부호 근거가 충돌하지 않아야 한다. 항상 review_required·Owner/계좌 미추정이다.

각 출력은 private 디렉터리의 0600 파일이며 20KB/UTF-8/TSV 열을 검사하고 symlink를 거부한다.
crop/TXT/TSV는 finally에서 제거하며 부분 생성 후 도구 오류/timeout도 정리한다.
8회/12초/3초/55초/75초 및 CPU·메모리·동시 실행 상한은 유지한다.
국민연금 파서·공통 decoder·합성 fixture·smoke 기대값·금융 API/저장·JS는 변경하지 않는다.
APP_VERSION 2.0.2, 원본 감액배당 worktree 및 운영 이미지 d98336a는 유지한다.
최종 격리 집중 **308 passed / 0 failed / 0 skipped / 2 warnings**, 148.53초(기존 278 + 신규 30),
Python syntax·git diff --check PASS, 테스트 임시 경로 제거 확인. JS는 미변경이다.
Native 정확도는 새 커밋의 실제 Actions 결과로 구분한다.
전체 pytest·O2 저장·공모주 OCR·Merge·Deploy는 진행하지 않는다.

### PR #147 bounded line OCR 2차 보정 — 2026-10-15

Draft/Open PR #147의 `61f8740` native run 38706993038은 두 플랫폼 모두 은행 PNG 거래처명
정확 일치에서 실패했다. 은행 유형/2행 조건 및 기존 국민연금 worker는 통과했으나
금액·잔액·은행 PDF·카드 JPG/PDF는 완료로 간주하지 않는다. 아래 245 PASS는 로컬 회귀 이력이다.

가계부에서만 원본 페이지 TSV의 좌표와 동일한 정규화/방향 보정 이미지의 단일 행을 PSM 7로
재인식한다. 공통 decoder에는 페이지별 opt-in hook만 추가하며 국민연금은 사용하지 않는다.
이미지/TSV 크기 일치, 폭 320px 이상, 최대 16M pixels, bbox/글자 높이/잘림/다른 행과 겹침을
확인한다. 원본 confidence 30 미만은 재시도하지 않고, 재인식 confidence 90 미만·다중 행·숫자/부호
충돌은 미확인이다. 정상 단어 공백을 문자열 치환으로 합치지 않으며, 날짜/시간이 포함된 복합 행은
기존 파싱 경로를 유지한다. 합계·잔액·거래처·금액의 역할을 서로 바꾸지 않는다.

문서 전체 최대 8회/재인식 누적 12초/1회 3초/출력 20KB, 도구 실행 전체 기한 55초다.
외부 75초 회수·CPU 60초·512MiB·동시 슬롯 2개는 유지하고, 초과/timeout 시 저장 없이 실패한다.
페이지 교체 전에 좌표를 적용해 다른 PDF 페이지를 재사용하지 않으며 crop은 0600으로 생성/제거한다.
새로운 금융 writer·사용자 데이터 경로는 없고, 전부 review_required·Owner/계좌 미추정이다.

기존 합성 입력과 모든 exact-value 단언은 유지한다. 최종 격리 집중 **278 passed / 0 failed /
0 skipped / 2 warnings**, 134.14초(기존 245 + 신규 33), Python syntax·git diff --check PASS.
생성한 테스트 임시 경로 제거 확인. JS는 미변경이다. Native CI 결과는 이 커밋의 실제 Actions로
별도 확인하며 Windows의 실제 Tesseract·로컬 Docker·전체 pytest는 미실행이다.
APP_VERSION 2.0.2 및 운영 이미지 d98336a는 유지한다. 원본 감액배당 worktree는 변경하지 않으며
O2 저장·공모주 OCR·Merge·운영 배포는 진행하지 않는다.

### PR #147 Native OCR hotfix — 2026-10-15

현재 `wealth-ocr` / `codex/v202-ledger-ipo-ocr-import`의 Draft PR #147은 미병합·운영 미배포다.
기존 feature commit `b55e1f4d09b14880012a83ab88ab14c47e8afcf9`의
[native CI](https://github.com/sagesaint84/wealth/actions/runs/38705054241)는 두 플랫폼 모두
이미지 빌드·Chromium·국민연금 PNG/PDF OCR 이후 은행 PNG 문서 유형 단언에서 실패했다.
이전 PENDING과 221 PASS 기록은 제출 직전 로컬 이력이며 native 가계부 성공을 뜻하지 않는다.

공백이 들어간 합성 날짜 TSV 3건의 unknown 분류와 음절 분리 거래처의 무검증 채택 1건을
수정 전 재현했다. 월/일 앞뒤 수평 공백만 허용하고 거래처 음절은 합쳐 복원하지 않는다.
합성 화면은 Bold 80px/금액-단위 간격으로 개선하되 금액과 정확한 기대값을 바꾸지 않는다.
유형 실패 때에만 실제 decoder의 Boolean 구조 근거를 출력하며 원문·preview JSON은 출력하지 않는다.
기존 CI의 전체 OCR 문자열은 확인되지 않아 과거 실패의 모든 원인을 공백으로 단정하지 않는다.
이번 수정 후 실제 은행 PNG/PDF·카드 JPG/PDF 성공 여부는 새 native CI로 확인해야 한다.

hotfix 최종 격리 집중 검증은 **245 passed / 0 failed / 0 skipped / 2 warnings**, 137.58초다.
기존 221건과 신규 24건을 포함하고 Python syntax·git diff --check PASS, 테스트 임시 경로 제거 확인.
JS 미변경으로 Node 재검사는 생략했다. 새 native CI 결과는 이 커밋의 실제 Actions를 따른다.
로컬 실제 Tesseract·Docker·전체 pytest는 미실행이며,
국민연금 도메인·금융 계산·저장 API·공통 decoder·APP_VERSION 2.0.2는 유지한다.
감액배당 원본 worktree는 변경하지 않는다. O2 저장·공모주 OCR·Merge·Deploy는 범위 밖이다.

### Phase O1.2 — OCR Draft PR 검증 준비 (운영 미배포, native CI PENDING)

`wealth-ocr` / `codex/v202-ledger-ipo-ocr-import`, 기준 main
`d7e06de24bc48e728b89adec09fa75da697d22e5`에서 O1/O1.1의 15개 변경을 보존했다.
이번에는 ops 3개와 기존 문서 2개를 수정하고 `tests/test_pension_ocr_smoke.py` 1개를 추가했다.
앱/파서/저장 함수/JS/CSS/Dockerfile/workflow는 이번 단계에서 변경하지 않았다.
APP_VERSION 2.0.2 유지. 기존 PR #145/#146 운영 완료 기록과 이번 미배포 개발 작업을 구분한다.
운영 이미지는 사용자 제공 기록의 `ghcr.io/sagesaint84/wealth:d98336a`이며 이번 작업에서 운영 서버에 접속하지 않는다.
이 영역은 Draft PR 제출 직전 기록이고 이후 Commit/Push/PR 및 최종 native CI 상태는 해당 PR/Actions를 따른다.
공개 fixture와 정확한 기대값은 화면 예시와 연관되지 않는 가상 숫자 패턴으로 변경했으며,
실거래 원본·실명·계좌번호를 사용하지 않는다. 아래 O1/O1.1 기록은 각 구현 당시 이력이다.
가상 값 교체 후 PR 제출 직전 재검증: **221 passed / 0 failed / 0 skipped / 2 warnings**, 141.84초.
Python 문법·Node 문법·git diff --check PASS. 격리 테스트 임시 디렉터리 정리 확인.
아래 155.94초 결과는 최초 O1.2 구현 시점의 기록이다. 전체 pytest는 실행하지 않았다.

- 생성: 기존 공개 NanumGothic/Pillow를 사용한다. 은행은 다크 PNG와 스캔 PDF,
  카드는 화이트 JPEG와 스캔 PDF이며 모두 연도 없는 10월 14일/13일의 두 거래를 담는다.
  은행 원금액은 +1,234,567원 / -234,567원, 거래 후 잔액은 11,234,567원 / 11,000,000원,
  상단 현재 잔액은 11,000,000원이다. 카드 승인금액은 12,345원 / 23,456원, 상단 합계는 35,801원이다.
  이름과 숫자는 허구이며 생성 결과는 CI 임시 경로에만 둔다.
- 기존 국민연금 smoke 전체를 먼저 실행한 뒤 실제 가계부 preview coordinator를 호출한다.
  production worker가 Poppler/Tesseract와 공통 추출/파서를 실행하며 JSON의 정확한 값과 두 행을 비교한다.
  PDF 문자층 부재, 거래금액/잔액/합계 분리, 부호, 거래처, 부분 날짜와 year=null,
  `year_missing`·검토 상태·Owner/계좌 null·OCR 좌표를 요구한다. 오인식 값 수용이나 파서 변경은 없다.
- 금융 안전성: 실제 데이터 경로 대신 private 합성 경로를 설정하고 ledger/portfolio 센티널 파일의
  byte 불변 및 추가 사용자/금융 경로 미생성을 검사한다. 요청별 OCR 입력이 정리됐는지와
  smoke의 입력 복사본이 제거됐는지를 구분해 확인한 후 PASS를 출력한다. 원래 read-only fixture는
  CI 작업 수명을 따르며 smoke가 변경·삭제하지 않는다. 원문·미리보기 JSON·개인정보 artifact는 출력하지 않는다.
- CI 재사용: `ops/pension-ocr/**` trigger와 동일한 native amd64/arm64 이미지 빌드/실행 단계가
  이미 있으므로 workflow를 수정하지 않는다. 기존 네트워크 차단·read-only·cap-drop·no-new-privileges·
  비특권 UID·private /tmp 조건, 국민연금/Chromium 검증을 보존하며 이미지 중복 빌드나 새 패키지는 없다.
- 로컬 실제 실행 결과: **221 passed / 0 failed / 0 skipped / 2 warnings**, 155.94초.
  기존 O1.1 178건 모두 유지하고 신규 smoke 계약/생성/실패/정리 검증 43건 통과.
  기존 국민연금·가계부 CSV/Excel·IPO·Chrome 320/390/1280px 세 테마 회귀를 포함한다.
  새 생성 테스트는 Pillow의 내장 대체 폰트로 인코딩/파일 구조만 검사하며 한국어 인식률 검증이 아니다.
  실제 Tesseract가 없는 Windows에서 도구/preview 응답을 mock으로 검사한 결과를 native 성공으로 기록하지 않는다.
- 실제 AMD64 OCR: **PENDING**. 실제 ARM64 OCR: **PENDING**. Docker build/CI/전체 pytest는 실행하지 않았다.
  후속 PR의 기존 native job에서 은행/카드 정확한 금액·문자 인식이 실패하면 CI가 실패해야 하며,
  원인을 조사하기 전에 기대값/파서를 완화하지 않는다. 기관별 형식·저해상도/잘림·운영 자원 검증과
  연도/Owner/계좌 확인·중복 대조·revision/RMW 설계도 O2 저장 구현 전의 미완료 항목이다.
- 이번 두 격리 테스트 디렉터리는 생성/정리를 같은 TemporaryDirectory 수명으로 제한했고 실제 제거를 확인했다.
  이전 O1/O1.1 정책 차단 디렉터리 두 개는 재사용·삭제 재시도하지 않았다.
  PR 제출 이후 상태는 해당 Draft PR/Actions를 따른다. Merge/Deploy는 이번 작업 범위 밖이다.
  아래 O1.1의 native 확장 계획은 당시 이력이며 위 구현으로 보완됐다.

### Phase O1.1 — 가계부 OCR 날짜·금액 안전성 보완 (미커밋·운영 미배포)

동일 `codex/v202-ledger-ipo-ocr-import` / `wealth-ocr`, HEAD
`d7e06de24bc48e728b89adec09fa75da697d22e5`에서 O1의 수정 8개·신규 7개 상태를 유지했다.
이번 보완은 기존 15개 안에서만 수행하며 국민연금 도메인 파서·금융 저장 함수·공모주 기능은 변경하지 않는다.
아래 O1 검증 기록은 최초 구현 시점이며 현재 회귀 결과는 다음과 같다.

- 최종 집중 실행 **178 passed / 0 failed / 0 skipped / 2 warnings**, 130.83초.
  기존 O1 122건 모두 유지, 추가 56건(파서/안전성 47 + Chrome 9) 통과.
  국민연금 document/import/API·Chrome, 가계부 CSV/Excel 중복 방지, IPO 신청·배정 회귀 포함.
  기존 Starlette/httpx 안내와 Pillow 픽셀 경고는 유지하고 경고를 전역 억제하지 않았다.
- 날짜 계약: `transaction_date_parts`(year/month/day)와 `review_reasons`를 기존 행에 추가한다.
  연도 없는 `10월 14일`은 month/day만 보존하고 year 및 `transaction_date`는 null,
  `year_missing`·검토 필요를 표시한다. 촬영일/발급일/조회일/현재 연도를 대입하지 않는다.
  명시된 거래 연도 또는 조회 기간에서 일치하는 날짜가 정확히 하나인 경우만 ISO 날짜를 제공한다.
  기간 불일치·중복/충돌 연도·페이지 경계에서는 임의로 연도를 채우지 않는다.
- 금액 계약: 부호 없는 금액은 방향 미확인이다. 쉼표·자리수가 비정상인 토큰을 보정하거나
  정상 숫자 접미부만 사용하지 않는다. 거래 후 무표시 금액은 잔액/추가 거래 모두 확정하지 않는다.
  잔액의 연결 근거가 없으면 null로 유지하며 상단 잔액·카드 합계를 제외한다.
  같은 날짜·거래처·금액의 정상 복수 거래를 삭제하지 않는다.
- 이체는 `bank_transfer` 후보로만 구분하며 수입/지출로 확정하지 않는다. 카드 취소·환불·대금 납부는
  방향 unknown·검토 필요를 유지한다. 문서 유형 제목과 날짜/금액 근거가 부족하거나 충돌하면
  사용자가 유형을 선택했어도 unknown을 반환한다. 기관별 모든 화면 구조를 지원한다고 주장하지 않는다.
- TSV 안전성: 폭 320px 미만, 단어 높이 12px 미만, 가장자리 접촉, 신뢰도 80 미만 등은
  `review_reasons`로 구분하고 관련 금액/거래처를 null로 둔다. 좌표 크기 정보가 없으면 확인 불가 경고를
  제공한다. 이 기준은 휴리스틱이며 고해상도/높은 신뢰도도 정확도 보증이 아니다. PDF 래스터의 크기가
  원래 삽입 이미지 해상도를 보증하지 않으며 모든 숫자 누락·잘림을 자동 탐지할 수 없다.
- UI는 미완성 날짜를 `10월 14일 · 연도 미확인`으로 표시하고 이체 후보를 구분한다.
  신규 Chrome 9건에서 세 테마·세 너비, 금액/잔액 분리, 읽기 전용, overflow를 검증했다.
  APP_VERSION 2.0.2 유지, JS만 `2.0.2-o1.1`, 미변경 CSS는 `2.0.2-o1`이다.
- preview의 금융 writer 및 금융 경로 생성 함수 호출 0, 합성 금융 JSON byte 불변,
  새 사용자 디렉터리 생성 0, 비공개 임시 파일 cleanup과 로그 미노출을 회귀 테스트로 확인했다.
  O1의 인증/동일 출처/no-store/자원 제한/timeout과 사용자 A/B 응답 분리도 유지한다.
- 실제 사용자 문서·개인정보는 사용하지 않았다. 로컬 Tesseract 부재로 실제 OCR은 미실행이며
  Windows mock/합성 및 네이티브 Chrome 검증 결과를 운영 OCR 성공으로 해석하지 않는다.
  전체 pytest·Docker·GitHub Actions·Commit·Push·PR·Merge·Deploy 미실행.
- O1에서 남은 격리 테스트 디렉터리는 재사용·삭제 재시도하지 않았다. 이번에 만든 테스트 부모
  디렉터리도 삭제가 `blocked by policy`로 거부되어 남아 있다. 정책을 우회하지 않았으며
  요청별 private OCR 임시 파일 cleanup 테스트 결과와 부모 테스트 디렉터리 정리 상태를 구분한다.

네이티브 OCR 검증 확장 계획(이번에는 코드 변경 없음): 기존 `ops/pension-ocr/generate_fixtures.py`에
공개 Nanum 폰트로 가상 은행(다크)/카드(화이트) PNG/JPEG 및 이미지 PDF를 생성한다.
월·일만 있는 행, 명확한 연도/기간, 상단 합계, 부호/잔액 분리, 낮은 폭·잘린 행의 음성 사례를 포함한다.
기존 `smoke.py`의 국민연금 검사는 그대로 두고 실제 `app.services.ledger_document` worker의 JSON에서
후보 개수·금액·부분 날짜·검토 상태·Owner/계좌 null·원문 미노출을 검사하는 경로를 추가한다.
기존 native amd64/arm64 러너가 빌드한 같은 이미지를 재사용하고 네트워크 차단·read-only fixture 마운트·
비특권 사용자·임시 디렉터리·고정 오류 출력·실패 시 CI 차단을 유지한다. QEMU·새 이미지 중복 빌드·
실제 금융 볼륨·Secrets·원문 artifact는 사용하지 않는다. workflow의 engine/ledger/tests path 감지도
추가 검토해야 한다. 현재 workflow 및 smoke 파일은 수정하지 않았다.

O2 저장 구현은 아직 진행하지 않는다. 실제 Tesseract/native ARM64 검증, 사용자 연도·Owner·계좌 확인,
불명확한 행 수정, 은행 카드대금과 카드 승인 중복 방지, idempotency 및 revision/RMW 충돌 계약이
선행 검토 사항이다. OCR 출력만으로 금융 기록이나 잔액을 갱신하지 않는다.

### Phase O1 — 가계부 이미지/PDF 읽기 전용 미리보기 (미커밋·운영 미배포)

2026-10-15 개발 기준은 main `d7e06de24bc48e728b89adec09fa75da697d22e5`다.
`codex/v202-ledger-ipo-ocr-import` / `C:\Users\USER\Desktop\wealth-ocr`를 별도 worktree로 사용하며,
원래 `codex/v202-capital-dividend-evidence-a`의 4개 미커밋 파일은 읽기·복사·수정하지 않는다
(보존 확인에는 Git 상태와 파일 SHA256만 사용). 상단 운영 배포 설명과 기존 PR #145/#146 완료 이력은
기존 운영 이력이며 이번 개발 변경의 배포를 뜻하지 않는다.

- 진입점: 가계부 기존 가져오기 창 → 이미지/PDF 가져오기 → 자료 종류/파일 선택 → 읽기 전용 후보 목록.
  저장 버튼·저장 API·공모주 OCR은 없다. 기존 CSV/Excel/텍스트 가져오기는 유지한다.
- API: `POST /api/ledger/document-import/preview?document_type=auto|bank_transactions|card_transactions`.
  파일 bytes를 요청 본문으로 받는다. 인증을 먼저 확인하고 Origin/Referer의 출처를 서버 요청 URL과
  대조한다. reverse proxy에서 scheme/host 전달 설정이 맞는지는 배포 전 확인해야 한다.
  결과는 `no-store`이며 서버 캐시·preview ticket·사용자 디렉터리·금융 저장 경로를 사용하지 않는다.
- 데이터: `document_type`, `status=review_required`, `rows`, `warnings`.
  행은 `transaction_date`, `transaction_time`, `counterparty`/`merchant`, 정수 십진 문자열 `amount`,
  `direction=inflow|outflow|unknown`, 별도 `balance_after`, 거래 유형 후보,
  `source_location`(페이지/행/TSV 좌표/추출 방식)과 검토 사유를 제공한다.
  Owner·계좌 ID는 null이며 income/expense나 정확한 거래로 확정하지 않는다.
- 파서 범위: 연도 포함 날짜, 원 단위 금액, 날짜별 은행 행과 카드 행의 제한된 순차 구조.
  상단 현재 잔액·사용합계·날짜 구분행은 거래로 저장하지 않는다. 낮은 TSV 신뢰도·비정상 숫자는
  금액 미확인, 부호 누락은 방향 미확인으로 둔다. 페이지 경계에서 날짜를 이어 붙이지 않는다.
  반복 후보는 경고만 제공한다. 모든 잘림·오기·기관별 양식의 자동 판별을 보장하지 않는다.
- 추출: `document_extraction.py`에 기존 Poppler/Pillow/Tesseract 처리만 공통화했다.
  국민연금 전용 파서 및 한글 판정 기준은 유지하며 가계부는 날짜/금액 단서를 사용한다.
  PNG/JPEG, 텍스트/스캔/혼합 PDF에 대한 합성 처리 경로를 검증했다.
- 보안/자원: 최대 10MiB, 8페이지, 1,600만 픽셀; 암호화 PDF·다중 프레임 거부.
  입력·중간 파일은 private 임시 디렉터리(0700)와 POSIX 0600 권한을 사용하고 원문 로그/영구 저장은 없다.
  분석 75초, 개별 외부 명령별 timeout, Linux worker의 CPU/메모리/파일 크기 제한을 사용한다.
  동일 웹 프로세스의 국민연금·가계부는 동시 실행 2개를 공유한다. 다중 worker 전체 합산 자원 제한은
  미구현이며 RLIMIT은 자식 전체의 합산 메모리를 보장하지 않는다. Linux timeout은 worker 프로세스
  그룹을 회수하고 Windows는 직접 자식만 종료한다. UI 닫기 후 서버 작업은 완료/timeout까지 지속될 수 있다.
- 금융 영향: 신규 preview의 ledger/portfolio writer 미호출, 금융 파일 불변, 새 사용자 디렉터리 미생성,
  사용자 A/B 응답 분리와 임시 파일 정리를 합성 테스트로 확인했다. 금융 계산·잔액·IPO 저장은 변경 없다.
- 실제 실행 결과: 집중 pytest **102 passed / 0 failed / 0 skipped**, 신규 가계부 Chrome
  **11 passed / 0 failed / 0 skipped**. 기존 국민연금 decoder/import/API 및 CSV/Excel·IPO 신청/배정
  회귀가 집중 결과에 포함된다. 320/390/1280px와 Purple/White/OLED 미리보기·지연 응답 폐기를 확인했다.
  집중 pytest의 경고 2건은 설치된 Starlette/httpx 안내와 기존 Pillow 픽셀 경고이며 전역 경고 무시는 없다.
- 추가 국민연금 가져오기 Chrome 회귀 **9 passed / 0 failed / 0 skipped**. 이번 집중 실행 총합은
  **122 passed / 0 failed / 0 skipped**이며 전체 pytest 결과가 아니다.
- 미검증: 로컬 Tesseract 부재로 OCR 출력은 mock이다. 실제 OCR 인식률·새 Linux/ARM64 worker·운영 자원·배포,
  전체 pytest는 확인하지 않았다. Python 문법·신규 JS의 `node --check`·`git diff --check` PASS,
  원래 감액배당 worktree 4개 파일의 작업 전후 SHA256 일치를 확인했다.
  APP_VERSION 2.0.2 유지, 신규 JS/CSS만 `2.0.2-o1` revision. CI/Commit/Push/PR/Merge/Deploy 미실행.

O2에서는 읽기 전용 후보와 저장 모델을 분리한 채 Owner/계좌 명시 선택, 행 수정·선택,
기존 `file_import_identity` 중복 대조, revision/RMW 충돌 검사, 사용자 최종 확인 후 저장을 설계해야 한다.
은행 카드대금과 카드 승인 내역의 중복 지출 방지를 먼저 결정하며 OCR 잔액으로 계좌 잔액을 자동 갱신하지 않는다.

### 배당 실제/예상 모드 후속 수정 — PR #145 운영 배포 및 브라우저 검증 완료

개발 이력: `codex/v202-dividend-mode-fix`는 기준 main `c35060b3e61cebac3d17f43fa0df8039a7ab03e3`에서 시작했다. 변경 파일 10개의 Commit `11b25f21adc16a3fddefe60c3774db5a882811b2`를 [PR #145](https://github.com/sagesaint84/wealth/pull/145)로 Squash Merge하여 현 main `d98336aea7514cea205ef82ed184398015bff5f9`에 반영했다. 사용자가 로컬 main Fast-forward·작업 브랜치 로컬/원격 삭제를 확인했다. PR #144의 Draft·운영 v2.0.1 설명은 과거 시점의 이력이다.

PR #145 [GitHub Actions](https://github.com/sagesaint84/wealth/actions/runs/38535666859)는 native amd64/arm64 두 Job 모두 Success. Oracle ARM64의 배포 이미지 `ghcr.io/sagesaint84/wealth:d98336a`에서 정확한 Git revision, 아키텍처, 정적 asset revision, 데이터/Toss 마운트 및 HTTP 307을 확인하고 rollback-before-pr145 태그를 보존했다. 사용자 보고로 실제/예상 배당·자산 세금 Workspace 운영 화면 정상도 확인했다. APP_VERSION은 2.0.2를 유지한다.

사용자 직접 확인한 현재 검증 결과:

- 실패했던 320/390/1280px Chrome 6개 재검증: 6 PASS / 0 FAIL / 0 SKIP.
- 집중 pytest(Chrome 회귀 포함): 40 PASS / 0 FAIL / 0 SKIP.
- Windows 전체 pytest: **3,707 passed / 5 skipped / 0 failed / 5 warnings**,
  **798 subtests passed**, 1182.80초.
- 격리 소스 검증·Python/JavaScript 문법·git diff --check PASS. 테스트 임시 소스 정리 완료.

전체 pytest 초기 8건 실패는 로컬 Python에 Pillow가 없었던 환경 문제다.
requirements.txt에 지정된 Pillow==12.3.0 설치 후 해당 8건과 전체 pytest가 통과했으며
소스 코드 결함으로 분류하지 않는다. PR #145의 CI·Merge·Deploy·운영 브라우저 점검은 위 기록대로 완료됐다. Codex는 최종 코드 감사에서 테스트를 재실행하지 않았다.
이전 집중 결과 33 passed / 6 failed (174.53초)는 보완 전 이력이며 현재 실패 상태가 아니다.

정적 리뷰에서 오래된 요청의 finally가 새 요청의 버튼을 활성화하는 경합을 확인하여
유효 revision/Owner만 완료 상태를 변경하도록 보완했다. 모드/Owner 변경 시 요청을
무효화하고 버튼·상태를 초기화한다. Observer는 모드/자산 탭의 class만 감시하고
페이지 복원·전환은 기존 wealth:view 이벤트를 사용한다. What-if Observer는 body 전체와 결과 DOM 이동을
감시하지 않는다. 역순 응답, 계산 중 모드/Owner 전환 및 세금 탭 왕복 합성 테스트를
추가했으며 사용자 재검증에서 통과했다. request revision 및 finally 방어는 유지한다.

기존 catPanelTax가 먼저 생성되면 taxWorkspaceBody가 없어서 초기 mount가 중단되는 경로와,
상품 정보 renderer가 panel.replaceChildren()으로 분석 workspace까지 제거하는 충돌을 보완했다.
기존 세금 패널 하나에 assetTaxInformation(상품 정보), taxWorkspaceHeader,
taxWorkspaceBody(What-if·가족 위험·가상 배분)를 분리한다. 정보 renderer는 자기 영역만
갱신하고 분석 패널 노드·입력 초안은 유지한다. 위 사용자 테스트가 보완 후 통과했으며
운영 성공 범위는 상단의 CI·컨테이너·브라우저 검증 결과를 따른다.

실제 배당 모드는 입금 기록·수령액·기존 차트·가져오기·편집을 유지한다.
배당 화면의 추가 배당 What-if/세금 대시보드는 예상 모드에서만 표시한다.
별도 세금 workspace는 기존 가족 screening·가상 배분·What-if 기능을 유지한다.
What-if 표시·이동 제어는 한 모듈이 맡고, 세금 도구가 배당 탭 active 상태를 잠시
바꾸던 경로를 제거한다. Owner/모드 전환 이후 이전 응답은 결과에 반영하지 않는다.
앱/서비스워커 버전은 2.0.2 유지. wealth.js와 family-risk JS는 2.0.2-r7,
What-if JS는 기존 후속 변경의 2.0.2-r6을 유지한다. application-assets-revision은
core JS와 같은 2.0.2-r7이며 나머지 리소스는 유지한다.
Chrome 회귀 코드는 기존 파일에 320/390/1280px 초기 실제 진입, 반복 전환, 세금 탭
방문 후 복원, 새로고침 및 데스크톱 크기 전환을 추가했다. 이번 보완에는 workspace 단일성,
상품 카드 유지, 재렌더링 후 분석 노드·What-if 초안 보존 검증도 사용자 실행에서 통과했다.

캐시 정적 감사: HTML 참조·asset metadata·정적 테스트의 revision은 일치한다.
서비스워커는 JS/CSS를 캐시 대상에서 제외하고 HTML을 network-first로 제공한다.
온라인 새 문서 로드는 새 revision URL을 사용하지만 이미 열린 탭·오프라인 HTML은 이전
참조를 유지할 수 있다. 운영 브라우저에서 해당 모드·탭 표시 정상은 확인했으나 모든 클라이언트의 오프라인 HTML과 캐시 경로까지 검증한 것은 아니다.

감액배당·비과세 계산은 구현하지 않는다. 기존 `dividend_official_sources.py`의
OpenDART 목록·문서 조회와 `dividend_confirmed_disclosures.py`의 확정 현금배당 파싱은
공시 근거 경로로 검토할 수 있지만 비과세 적격 판정의 근거로 바로 사용하지 않는다.
추가 설계에는 공시의 재원·감액 성격, 지급/귀속 시점, 투자자별 적용 요건,
2026년 적용 법령·예외의 공식 확인, 미확인 상태와 신고/원천징수 구분이 필요하다.
이번 작업에서 법령 확인이나 새로운 세금 규칙 등록은 하지 않았다.

### v2.0.2 PR #144 당시 기록

당시 개발 브랜치는 `codex/v201-pension-tax-tab-hotfix`, 기준 main은 `fe0af51640c60ac6919a71186093040b6a8c5b88`이었다. [PR #144](https://github.com/sagesaint84/wealth/pull/144)는 2026-10-14 조회 당시 Draft/main 반영 전이었다. 당시 개발 소스의 APP_VERSION·HTML·service-worker cache는 2.0.2, layout CSS revision은 2.0.2-r5였다. 당시 main·Oracle ARM64 운영은 v2.0.1을 유지했고 v2.0.2 운영 검증·배포는 미실행이었다. 이후 사용자 보고로 PR #144 머지·v2.0.2 운영 배포 완료를 확인했으며 이번 배당 수정의 배포 완료를 뜻하지 않는다.

v2.0.2 사용자 확인 Windows 검증: 전체 pytest **3,699 passed / 5 skipped / 0 failed / 5 warnings**, **798 subtests passed**, Python·JavaScript 문법 **PASS**. [Actions run 38493482329, attempt #8](https://github.com/sagesaint84/wealth/actions/runs/38493482329/attempts/8)은 Success이며 Toss auth native amd64/arm64 모두 성공했다. 네이티브 Docker 빌드·network-disabled Chromium·Poppler/Tesseract kor/eng/osd·합성 한국어 OCR·production document worker smoke를 검증했다. 실제 개인 국민연금 문서를 사용하지 않았고 실제 양식 인식률·Oracle 자원 사용량·이미지 크기 측정은 완료하지 않았다. 이 문서 정리에서는 실행 검증을 반복하지 않았다.

### 이전 v2.0.0 작업 당시 기록 (현재 상태 아님)

기준 main `55e3dcb`에는 Toss WTS ARM64 인증 런타임 PR #141까지 반영됐다. `codex/v2-ui-cleanup`의 v2.0.0 표시, 절세계좌/가져오기 UI와 자산 구성 표시 정리는 구현을 완료했으며, 27개 파일 commit·push 및 PR #142 생성이 완료됐다. HEAD는 `d847dc5f3127c50842bbaa704e890a5db12e6e30`이다. 다음 기능은 미정이며 후보와 보류 항목은 `docs/ROADMAP.md`에 둔다.

사용자 확인 Windows 검증: 전체 pytest **3,568 passed / 5 skipped / 0 failed**, **798 subtests passed**; 신규 Chrome UI 테스트 **14 passed**. GitHub Actions 결과, merge, GHCR 게시 및 Oracle 운영 배포 상태는 별도 검증이 필요하며 Windows 결과로 완료를 판단하지 않는다.

### 현재 제품/운영 기준

- UI는 dialog sizing/hierarchy, 모바일 density, 자산/투자 탭 복원과 공용 8색 picker 및 직접 색상 편집을 사용한다.
- 가져오기 기본계좌와 가계부 defaults·은행이자 mirror는 기존 사용자별 저장 계약을 유지한다.
- 예적금 납입 이력과 금융 JSON atomicity는 별도 서비스의 계약이며 이번 UI 정리에서 변경하지 않는다.
- IPO는 DART/OpenDART·KIND·NAVER/Npay·Metalogos 160과 기존 시장 기록을 사용한다. KIS는 일반 broker 기능에만 남으며 IPO credential/token 요청에는 쓰이지 않는다.
- Docker Toss QR 인증은 별도 venv의 Playwright/Chromium과 공식 v0.50.3 vendor helper를 사용한다. 사용자별 세션·비공개 확인 문자·Linux subreaper guard 제약은 [인증 런타임 문서](../../../ops/toss-auth/README.md)를 따른다.
- 관련 main PR에는 네이티브 AMD64/ARM64 프로세스 통합 테스트와 Docker build smoke가 추가됐다. PR #144의 양쪽 native CI 성공은 위 검증 기록을 따르며 운영 성공과 구분한다.
- v2 UI 표시 정책·cleanup 근거·사용자 검증 명령은 [v2 UI 마감 기록](../../v2-ui-cleanup.md)을 참고한다.

아래 10.5~10.6 기록과 운영 확인 수치는 당시의 역사이며 현재 branch 검증 결과를 뜻하지 않는다.

Phase 10.5G는 기존 forecast 및 알려진 세금 후 계산을 재사용해 선택 연도 12개월 배당 현금흐름과 사용자 월배당 목표 비교를 제공하도록 완료됐다.

1. 기존 `monthly_schedule`을 월별 gross forecast의 authoritative schedule로 재사용
2. 기존 종목별 `after_known_tax_cash_krw`를 각 종목의 월별 gross 비중으로 배분
3. 월평균, 최대/최소 월, 최대월 편중, 상위 예상수령 기여 종목 표시
4. owner별 사용자 월배당 목표를 browser localStorage에만 보관하고 충족 월/연간 부족·초과 표시
5. 기존 세후 계산이 complete가 아니거나 residual/월별 attribution/reconciliation이 불완전하면 `목표 비교 보류`로 fail-closed

10.5F는 PR #52 merge `ed10883728a97fca71baa29ad8c28f41cb4b4298`, GHCR #135, 운영 배포 및 browser smoke까지 완료했다.

C-7 가족별 배당 분산 보기 단순화는 삭제하지 않고, 기존 Family Risk / Allocation Simulation과 기능 중복이 커서 **추후 UX 정리 후보**로 계속 보류한다.

최근 완료/정리:

- 10.5C-5 Portfolio after-known-tax dividend yield — PR #46 merge (`b5e8cbaa`).
- 세금 도구 전용 `🧾 세금` workspace 이동 — PR #47 merge (`8f490c0`).
- 10.5C-6 2천만원 접근 What-if 개선 — PR #48 merge 및 운영 확인 완료 (`0d87fd9c`).
- C-7 보류 및 roadmap 재정렬 — PR #49 merge (`ba1d3349`).
- 10.5D Dividend Intelligence 통합 — PR #50 merge (`e18408d6`), 운영 배포 및 browser smoke 확인.
- 10.5E Dividend Intelligence 디자인 / 고배당기업 공식 자격 — PR #51 merge (`3d23a504`), GHCR #120, 운영 배포 및 browser smoke 확인.
- 10.5F Dividend detail UX polish + USD amount helper — PR #52 merge (`ed108837`), GHCR #135, 운영 배포 및 browser smoke 확인.
- 10.5G 배당 현금흐름 목표/의사결정 — PR #53 merge (`076e81a`).
- 10.5H 월별 알려진 세금 후 attribution — PR #54 merge (`3f3f141`).
- 10.5I 월별 attribution 진단 및 목표 UX — PR #55 merge (`19a294d`).
- 10.6A AccountInfo PDF 계좌 가져오기 — PR #56 merge (`8bb3dcb`), 후속 UX/observer 보강 PR #57~#59 반영.
- 10.6B 증권·은행 계좌 섹션 요약 — PR #60 merge (`e0573d1`), 후속 보강 PR #61 반영.
- 이후 기간·증권사 필터와 금융 시계열 화면 통합, IPO source/history/DART/score, Toss WTS 실현손익 가져오기 안정화가 main에 반영됨.
- 초기 자산 표시 경로 성능 개선 — PR #89 merge (`9ecc356`).
- 절세계좌 보유종목 상세 복구 및 IPO 캘린더 청약 색상 첫 페인트 수정 — PR #90 merge (`faefa4d`).

C-4.1 운영 확인:

- PR #45 merge `5edb9388`.
- GHCR 배포 완료.
- 운영 사용자에서 최초 `dividend_forecast_snapshots.json` point-in-time snapshot 생성 확인.
- snapshot schema_version 1, 12개 월 bucket, owner/date canonical upsert 기반이 운영에서 확인됨.
- 10.5E browser smoke 시 snapshot 2개 누적 확인.

방향 전환:

- Phase 10.5B-4.9까지의 정밀 세금 backend는 유지한다.
- 토지등 예정신고세액, 수시부과세액, 가산세 등 **종합소득세 신고서 완성 목적의 후속 확장은 현재 제품 우선순위에서 중단**한다.
- 앞으로 기본 UX는 `예상 금융소득 / 2천만원까지 여유 / 추가 배당 What-if / 원천징수 후 현금흐름 / 배당수익률`을 중심으로 한다.
- 세무 상세 기능은 계산 근거 또는 고급 비교 영역으로 남긴다.

## 2. 주요 완료 현황 (10.5~10.6)

- [x] 10.5A-1 금융소득 projection 기반
- [x] 10.5A-2 stateless 금융소득 simulation API
- [x] 10.5A-2.5 개인 vs 가족법인 투자 세금 비교 엔진
- [x] 10.5A-3 금융소득 What-if / 퀵 시뮬레이터
- [x] 10.5A-3.1 공통 KRW 금액 입력 UX 정비
- [x] 10.5A-4 2026 고배당기업 배당소득 분리과세 규칙 엔진
- [x] 10.5A-4.1 공식 공시 기반 배당예상 Source 계층 — PR #22 merge (`19b0af2`)
- [x] 10.5A-4.2 고배당 분리과세 What-if 연결 — PR #23 merge (`0f5f25a`)
- [x] 10.5A-4.3 미래 배당 확정공시 구조화 — PR #24 merge (`86a07ea`)
- [x] 10.5A-4.4 국내 ETF 분배금 공식 Source 개선 — PR #25 merge (`39ca928`)
- [x] 10.5B-1 가족 금융소득 위험 보기 — PR #26 merge (`a8883c2`)
- [x] 10.5B-2 추가 배당/매매 What-if 확장 — PR #27 merge (`404059a`)
- [x] 10.5B-3 배우자/자녀 분산 시뮬레이션 — PR #28 merge (`6d71cc2`)
- [x] 10.5B-4 개인 종합과세 정밀화 first increment — PR #29 merge (`2a98442`)
- [x] 10.5B-4.1 금융소득 종합과세 비교산출세액 — PR #30 merge (`c65afa9`)
- [x] 10.5B-4.2 배당세액공제 — PR #31 merge (`90867ae`)
- [x] 10.5B-4.3 금융소득 기납부 원천징수세액 — PR #32 merge (`4281a31`)
- [x] 10.5B-4.4 개인지방소득세 비교산출세액 — PR #33 merge (`9cd0d83`)
- [x] 10.5B-4.4.1 개인지방소득세 배당세액공제 — PR #34 merge (`78499b09`)
- [x] 10.5B-4.4.2 금융소득 지방 특별징수 기납부세액 — PR #35 merge (`22c40a9b`)
- [x] 10.5B-4.5 국세 외국납부세액공제 — PR #36 merge (`28607378`)
- [x] 10.5B-4.6 개인지방소득세 외국납부세액공제 — PR #37 merge (`e6232566`)
- [x] 10.5B-4.7 국세 중간예납세액 반영 — PR #38 merge (`91407565`)
- [x] 10.5B-4.8 다른 종합소득 원천징수·납세조합 징수 기납부세액 — PR #39 merge (`ee893fc9`)
- [x] 10.5B-4.9 납세조합공제 선행 세액공제 — PR #40 merge (`7d97cd4a`)
- [x] 10.5C-1 배당 세금 대시보드 — PR #41 merge (`f046f22d`), 운영 배포 확인
- [x] 10.5C-2 세후 배당 현금흐름 보기 — PR #42 merge (`fcf14ba`)
- [x] 10.5C-3 일간 가격손익과 평가액 변화 분리 — PR #43 merge (`89ad76a`)
- [x] 10.5C-4 official confirmed dividend event identity와 high-confidence actual/forecast dedup — PR #44 merge (`b235934d`)
- [x] 10.5C-4.1 Dividend forecast point-in-time snapshots & evaluation foundation — PR #45 merge (`5edb9388`), 운영 배포 및 최초 snapshot 생성 확인
- [x] 10.5C-5 Portfolio after-known-tax dividend yield — PR #46 merge (`b5e8cbaa`)
- [x] 세금 도구 전용 workspace 이동 — PR #47 merge (`8f490c0`)
- [x] 10.5C-6 2천만원 접근 What-if 개선 — PR #48, 운영 확인 완료
- [ ] 10.5C-7 가족별 배당 분산 보기 단순화 — 추후 진행 후보로 보류
- [x] 10.5D Dividend Intelligence — PR #50 merge (`e18408d6`), 운영 배포 및 browser smoke 확인
- [x] 10.5E Dividend Intelligence 디자인 / 고배당기업 공식 자격 — PR #51 merge (`3d23a504`), GHCR #120, 운영 배포 및 browser smoke 확인
- [x] 10.5F Dividend detail UX polish + USD amount helper — PR #52 merge (`ed108837`), GHCR #135, 운영 배포 및 browser smoke 확인
- [x] 10.5G 배당 현금흐름 목표/의사결정 — PR #53 merge (`076e81a`)
- [x] 10.5H 월별 알려진 세금 후 attribution — PR #54 merge (`3f3f141`)
- [x] 10.5I 월별 attribution 진단 및 목표 UX — PR #55 merge (`19a294d`)
- [x] 10.6A AccountInfo PDF 계좌 가져오기 — PR #56 merge (`8bb3dcb`)
- [x] 10.6B 증권·은행 계좌 섹션 요약 — PR #60 merge (`e0573d1`)

향후 후보와 보류 항목은 `docs/ROADMAP.md`를 따른다. 완료된 phase의 계산·저장 계약은 각 `docs/PHASE_*.md`에 보존한다.

## 3. 현재 금융소득/세금 제품 원칙

### 제품 방향

- Wealth의 세금 기능은 **자산관리 의사결정을 돕는 screening**이 기본 목적이다.
- 종합소득세 신고서의 모든 칸을 채우는 신고 프로그램을 목표로 하지 않는다.
- 세금 backend의 기존 정밀 계산은 버리지 않고 고급 근거/비교 기능으로 유지한다.
- 기본 화면에서는 예상 금융소득, 2천만원 기준 여유, 추가 배당 영향, 원천징수 후 현금흐름을 우선한다.
- `세후`라는 표현은 최종 신고세액이 아니라 현재 계산 가능한 원천징수·알려진 세금 기준일 때 그 범위를 함께 표시한다.
- 가족 금융소득 risk/allocation과 금융소득 What-if 같은 세금 도구는 전용 `🧾 세금` workspace에 두고, 배당 forecast·요약·포트폴리오 알려진 세금 후 수익률은 배당 forecast 영역에 유지한다.
- 2천만원 What-if UI는 서버가 계산한 threshold flags를 사용하며 정확히 2천만원에 도달한 상태를 안전 상태로 표시하지 않는다.
- 고배당기업 자격 표시는 issuer 공식 공시의 구조화된 상태만 사용하고, Wealth가 배당성향/증가율 등으로 자격을 독립 추론하지 않는다.
- 공식 고배당기업 자격과 실제 고배당 분리과세 적용 여부는 별개이며, 공식 자격 확인만으로 세제특례를 자동 적용하지 않는다.

### 금융소득 projection

- 실제 YTD 배당/이자 + 미래 예상 배당 + 사용자가 입력한 예상 이자를 결합한다.
- 제품 주의 기준은 1,000만원이다.
- 법정 금융소득 종합과세 screening 기준은 2,000만원이다.
- 계산 결과는 screening 목적이며 최종 세법 판단으로 표시하지 않는다.
- 현재 월 자동 예상은 실제 수령 기록과 중복될 수 있어 기본적으로 제외한다.

### 가족 금융소득 위험 보기

- 법정 금융소득 종합과세 기준은 개인별 기준으로만 평가한다.
- 가족 합계는 자산배분 참고용이며 법정 threshold 판정값이 아니다.
- 가족 구성원은 `settings.family_members` 순서를 따른다.
- `모두`/미등록 소유자의 데이터는 구성원에게 임의 배분하지 않는다.
- 자동 미래 이자 forecast는 아직 없으며 B-1은 기존 projection 기본값(추가 이자 0원)을 사용한다.

### 배우자/자녀 분산 시뮬레이션

- 등록된 `settings.family_members` 사이의 미래 금융소득 가상 배분만 request 단위로 비교한다.
- 배분 가능액은 미래 월 예상 배당, 명시적 현재월 잔여 배당 조정, 예상 잔여 이자 등 아직 발생하지 않은 gross component만 사용한다.
- 이미 발생한 YTD 금융소득의 귀속은 변경하지 않는다.
- 실제 portfolio, holding owner, 배당 기록, 가족 설정을 변경하거나 scenario를 저장하지 않는다.
- source의 미래 배분 가능액을 초과하는 금액과 미확정 source forecast 배분은 fail-closed로 거부한다.
- B-1에서 미분류/소유자 충돌 등으로 가족 reference가 불완전하면 B-3도 완전한 가족 합계로 승격하지 않는다.
- 가족 합계는 보존 확인용 참고값이며 법정 threshold를 적용하지 않는다.
- 이 결과는 미래 금융소득 배분 가정에 따른 screening 비교이며, 실제 증여·명의·소득 귀속의 법률/세무 판단을 포함하지 않는다.

### 개인 종합과세 정밀화

- B-4 first increment는 2026 소득세법 제55조 기본세율과 사용자가 명시한 과세표준 전/후 비교를 제공한다.
- B-4.1은 명시 입력 금융소득 category, 출자공동사업자 배당소득을 제외한 다른 종합소득, 소득공제를 이용해 소득세법 제62조 A/B 비교산출세액을 계산한다.
- B-4.1의 배당가산은 사용자가 명시한 Gross-Up 적격 배당 중 종합과세기준금액 초과분에만 10%를 적용한다.
- B-4.1은 출자공동사업자 배당소득의 제62조 특수 비교를 구현하지 않으며 해당 금액은 다른 종합소득 입력에서 제외한다.
- B-4.2는 배당가산액과 `종합소득산출세액 - 비교산출세액 B` 중 작은 금액을 소득세법 제56조 배당세액공제로 계산한다.
- B-4.3은 종합과세 금융소득에 대해 실제 원천징수된 이자·배당 국세 소득세를 명시 입력으로 받아 배당세액공제 후 국세 참고값에서 차감한다.
- B-4.3은 지방소득세 원천징수액을 포함하지 않고, gross 금융소득만으로 실제 기납부세액을 추정하지 않는다.
- B-4.4는 지방세법 제91조의 과세표준 연결, 제92조 제1항 표준세율, 제93조 제2항 금융소득 A/B 비교를 독립 계산한다.
- B-4.4.1은 지방세특례제한법 제95조에 따라 기존 배당가산액의 10%를 지방 배당세액공제로 반영한다.
- B-4.4.2는 지방세법 제95조 제3항 제4호 및 제103조의13에 따라 금융소득에서 실제 특별징수된 개인지방소득세를 명시 입력으로 받아 지방 배당세액공제 후 부분값에서 차감한다.
- B-4.4.2는 국세 원천징수액의 10%나 gross 금융소득으로 실제 지방 특별징수액을 자동 추정하지 않는다.
- B-4.5는 소득세법 제57조에 따라 국가별 기준 국외원천소득과 종합소득금액으로 국세 외국납부세액공제 한도를 계산하고, 당기 공제대상 외국소득세액을 한도 내에서 반영한다.
- B-4.5의 국가별 기준 국외원천소득은 대응비용·감면·결손국가 조정이 완료된 신고서 기준값을 명시 입력으로 받으며, 조세조약상 공제 가능 세액 여부도 제품이 자동 판정하지 않는다.
- B-4.5는 전기 이월액·이월배제액·10년 이월공제액을 계산하지 않으며, 당기 미공제 외국세액을 곧바로 이월공제액으로 표시하지 않는다.
- B-4.6은 지방세특례제한법 제97조 제1항에 따라 B-4.5에서 실제 공제된 국세 외국납부세액공제액의 10%를 개인지방소득세 외국납부세액공제로 반영한다.
- B-4.6은 국세 필요경비 산입 방식을 자동 추론하지 않으며, 제97조 제2항의 5년 이월액·전기 이월액·당기 이월가능액을 계산하지 않는다.
- B-4.7은 소득세법 제65조의 실제 중간예납세액을 사용자 명시 입력으로 받아 제76조 제3항 제1호의 확정신고 기납부세액으로 국세 partial balance에서 차감한다.
- B-4.7은 전년도 세액 2분의 1이나 중간예납추계액을 자동 계산하지 않고, 기존 국세 partial balance 필드와 지방소득세 결과의 의미를 변경하지 않는다.
- B-4.8은 금융소득 외 종합소득의 실제 원천징수세액과 납세조합의 실제 징수세액을 사용자 명시 입력으로 받아 제76조 제3항의 기납부세액으로 국세 partial balance에서 차감한다.
- B-4.8은 gross 소득에서 원천징수·납세조합 징수세액을 자동 추정하지 않고, 납세조합공제는 기납부세액 단계에서 차감하지 않는다.
- B-4.9는 납세조합영수증/신고서의 실제 납세조합공제액을 명시 입력으로 받아 제60조 순서에 따라 외국납부세액공제보다 먼저 반영한다.
- B-4.9는 법정 3%를 자동 계산하지 않으며, 납세조합공제가 국세 외국납부세액공제의 가용세액을 줄이면 지방 외국납부세액공제도 실제 국세 공제액의 10% 기준으로 연동한다.
- 지방자치단체 조례에 따른 표준세율 가감, 다른 지방 세액공제·감면, 다른 기납부 지방소득세 및 최종 지방소득세 납부·환급액은 아직 계산하지 않는다.
- 현재 결과에는 토지등 예정신고세액, 수시부과세액, 아직 미구현인 다른 국세·지방 세액공제·감면, 가산세·추가납부세액 및 건강보험 영향이 포함되지 않는다.
- 국세와 지방세의 signed partial balance는 screening/계산보조용 부분값이며 신고상 최종 납부 또는 환급세액이 아니다.

### 개인 vs 가족법인 비교

지원 범위:

- 국내 배당주
- 국내상장 미국 ETF
- 미국주식/미국 ETF 직접투자
- 배당/분배금
- 실현차익
- 법인세/지방소득세 screening
- 국내 수입배당금 익금불산입 조건
- 외국자회사 배당 익금불산입 조건
- 외국납부세액공제 screening
- 법인 유보 vs 법인→개인 배당 인출

아직 최종 법률·세무 판단으로 계산하지 않는 항목:

- 개인 종합소득 최종 누진세액
- 건강보험료 영향
- 인적공제 영향
- 급여/상여/퇴직금 형태의 법인 자금 인출
- 증여/상속세
- 복잡한 외국납부세액공제 이월 및 지방세 세부 계산

### 2026 고배당기업 분리과세

- A-4에 규칙 엔진이 존재한다.
- A-4.2에서 금융소득 What-if와 연결됐다.
- 자동 적격 판정을 배당수익률 등으로 임의 추정하지 않는다.
- Phase 10.5E부터 국내 배당주의 고배당기업 자격은 회사의 최신 공식 `기업가치 제고 계획` 공시에 기재된 `해당 / 미해당`을 구조적으로 확인한다.
- 공식 문서가 없거나 필드를 검증하지 못하면 `not_confirmed`, credential/network/upstream 실패는 `source_unavailable`로 유지한다.
- 회사 공시상 자격 확인은 Wealth의 독립 법률판정이 아니며, 실제 적용은 신고 시 신청이 필요한 제도라는 전제를 유지한다.
- 공식 자격을 확인해도 고배당 분리과세를 자동 적용하지 않는다.

## 4. 현재 배당예상 데이터 원칙

기존 배당 예상은 다음 순서를 기본으로 한다.

### 국내

기존 숫자 추정:

1. Naver 금융 데이터
2. Naver 정보가 없을 때 기존 휴리스틱

A-4.1 공식자료 보강:

1. OpenDART 정기보고서의 공식 과거 DPS는 공식 이력으로 보관
2. 기존 Naver DPS가 0/누락일 때만 공식 과거 DPS로 fill
3. 최근 배당결정 공시 존재 여부를 별도로 기록
4. 공시 제목만으로 미래 확정금액을 만들지 않는다

A-4.3 확정공시 구조화:

1. 최근 배당결정 공시의 접수번호로 OpenDART `document.xml` 원문 ZIP을 조회한다.
2. 원문에서 보통주 1주당 현금배당금이 구조적으로 검증된 경우에만 `confirmed_amount=true`로 처리한다.
3. 배당기준일과 지급예정일은 공시에 명시된 값만 보관하며, 미기재 날짜를 추정하지 않는다.
4. 지급예정일이 현재 연도 미래 날짜이고 기존 예상월과 안전하게 매칭되면 해당 월 금액을 확정 공시값으로 교체한다.
5. 기존 예상이 0인 경우에는 확정 주당배당금과 지급월이 확인되면 해당 확정 이벤트를 새 예상으로 반영할 수 있다.
6. 기존 예상이 존재하지만 지급월이 매칭되지 않으면 중복계상을 피하기 위해 자동 금액 override를 하지 않는다.
7. 원문 다운로드/파싱 실패는 기존 예상 전체 실패로 전파하지 않는다.

A-4.4 KIND ETF 분배금 보강:

1. 기존 Naver integration이 ETF로 확인한 종목만 KIND ETF source 대상이 된다.
2. KIND ETF 검색은 별도 API credential 없이 공개 공시 화면을 사용한다.
3. 검색 결과 제목만으로 확정하지 않고 viewer의 공식 `/external/` 문서에서 대상 ISIN 행을 구조 검증한다.
4. 공식 기준일 월에 기존 휴리스틱 항목이 있으면 그 항목을 제거하고 실제 지급예정월에 공식 분배금으로 이동한다.
5. 기존 양수 forecast에 안전하게 매칭되는 월이 없으면 공식 이벤트는 증거로만 남기고 숫자에는 자동 반영하지 않는다.
6. 공식 Source 장애는 기존 Naver/OpenDART/Yahoo forecast를 실패시키지 않는다.

### 미국

- Yahoo Finance 최근 배당 이력을 계속 사용한다.

### 중요

공식 과거 이력과 미래 확정 배당은 같은 의미가 아니다.
`공시가 존재한다`와 `미래 지급액을 구조적으로 검증했다`도 반드시 구분한다.
`confirmed_amount=true`와 `confirmed_numeric_override=true`도 구분한다. 전자는 공시 금액 구조 검증, 후자는 안전한 월별 예상 교체까지 완료됐음을 의미한다.

### C-4 배당 이벤트 identity / actual-forecast 중복 제거

- 경제적 이벤트 identity는 공식적으로 확인된 `종목코드 + 배당기준일`을 최우선으로 사용한다.
- 기준일이 없을 때만 OpenDART/KIND의 공식 event ID를 fallback identity로 사용할 수 있다.
- actual과 forecast의 명시 identity가 같거나, official forecast의 정확한 지급일과 동일 종목 actual 지급일이 같을 때만 자동 제외한다.
- Naver/Yahoo 등 heuristic forecast는 자동 dedup하지 않으며 월·유사금액·근사 날짜 매칭도 사용하지 않는다.
- 공식 확정 DPS에 현재 보유수량을 곱한 값은 entitlement 확정이 아니며 `quantity_basis=current_holding`, `entitlement_confirmed=false`로 표시한다.
- matched item의 금액만 월 bucket에서 차감하고 나머지 heuristic/residual 금액은 유지한다.

### C-4.1 배당예측 point-in-time 측정 기반

- `dividend_forecast_snapshots.json`에 당시 최종 enriched forecast와 최소 portfolio basis를 저장한다.
- daily close의 배당 snapshot 단계는 기존 주식/순자산 기록 및 알림에 영향을 주지 않는 비치명 단계다.
- 동일 owner와 `as_of_date`는 하나의 canonical snapshot으로 upsert한다.
- 평가는 저장 snapshot과 actual record만 사용하며 과거 시점 forecast를 현재 source/holdings로 재생성하지 않는다.
- snapshot 다음 달부터 `through_date` 직전 완료 월까지만 평가하고 진행 중인 월은 제외한다.
- actual gross와 환산 근거가 있을 때만 gross MAE/WAPE를 계산하며 cash-only 기록은 지급월 분석에만 사용한다.
- 기존 과거 snapshot이 없으므로 historical point-in-time accuracy는 아직 unavailable이며, 이번 increment는 향후 측정 기반만 마련한다.

### C-5 포트폴리오 알려진 세금 후 배당수익률

- `summary.total_annual_dividend_krw`를 포트폴리오 gross forecast의 canonical total로 유지한다.
- 종목별 `holding_dividends`는 code/currency 기준 attribution 계층으로만 사용하며 residual을 특정 종목에 임의 귀속하지 않는다.
- 동일 code/currency 다계좌 보유는 quantity, 평가금액, 평균매입가 기준 비용을 instrument 단위로 합산한다.
- 알려진 세금은 새 세율을 만들지 않고 기존 2026 investment-tax screening backend 결과만 재사용한다.
- KRW ETF는 C-5에서 distribution-only로 계산하며 매매차익과 ETF taxable gain은 0으로 고정한다.
- USD 보유자산은 Wealth의 기존 US direct screening 계약을 사용하며 미국 외 USD 상장자산의 개별 조세조약 차이는 계산하지 않는다.
- 평가금액 기준 denominator는 scoped stock holdings의 현재 평가금액 합계이며 현금·예수금은 제외한다.
- 평균매입가 기준 denominator는 `평균매입가 × 수량`을 현재 FX로 원화 환산한 dashboard `cost_value_krw`를 사용한다.
- forecast attribution이나 tax coverage가 불완전하면 계산 가능한 현금과 coverage만 보여주고 전체 포트폴리오 after-known-tax yield는 null로 유지한다.
- UI 표현은 `최종 세후`가 아니라 `원천징수·알려진 세금 후` 범위를 명시한다.

### C-6 2천만원 접근 What-if

- 기존 +100만 / +500만 / +1,000만원 추가 배당 프리셋을 유지한다.
- 2천만원 threshold 상태는 frontend에서 새 금액 기준을 계산하지 않고 backend의 `at_or_above`, `exceeded`, `remaining_krw`, `crossed_by_scenario`와 watch 상태를 재사용한다.
- 적용 후 상태를 `safe / approach / reached / exceeded`로 구분한다.
- 정확히 2천만원에 도달한 경우 `reached`로 표시하고 녹색 안전 상태로 취급하지 않는다.
- 2천만원 초과 시 추가 배당 때문에 새로 넘었는지 기존 예상부터 이미 초과였는지를 구분해 문구를 표시한다.
- scenario는 request 단위 stateless 계산이며 localStorage/sessionStorage에 저장하지 않는다.
- backend API schema, 세법 계산, 세율 상수는 C-6에서 변경하지 않는다.

### D Dividend Intelligence 통합 계약

- 배당 forecast 신뢰도는 기존 `forecast_source` metadata만 해석하며 새로운 숫자 forecast를 만들지 않는다.
- official / official-confirmed / history / market / heuristic 상태와 가능한 경우 공식 원문 링크를 화면에서 구분한다.
- C-5 instrument 결과에 세전 배당 기여도와 계산 가능한 알려진 세금 후 현금 기여도를 파생 표시한다.
- 다계좌 동일 종목은 현재 보유수량 비례로만 계좌별 현금을 추정하고 `entitlement_confirmed=false`를 유지한다.
- residual은 종목·계좌에 임의 배분하지 않는다.
- 정확도는 C-4.1 snapshot evaluator를 재사용한다. 평가 horizon이 없으면 `측정 데이터 누적 중`, gross 비교가 불완전하면 MAE/WAPE를 숫자로 승격하지 않는다.
- 알림은 `automation.dividend_intelligence_alerts.enabled`가 명시적으로 true일 때만 동작하며 기본값은 false다.
- 공식 배당 event는 기존 event identity를 alert dedup key에 사용한다.
- 금융소득 alert는 B-1 family risk의 **각 개인별** threshold 결과만 사용하며 family reference/`모두` 합계에는 법정 threshold를 적용하지 않는다.
- alert 상태는 `dividend_intelligence_alert_state.json`에 deterministic event key를 보관하며 실제 provider 전송 성공 시에만 소비한다.
- alert 실패는 scheduled daily-close 배당 snapshot 저장 실패로 전파하지 않는다.

### E Dividend Intelligence 디자인 / 고배당기업 공식 자격 계약

- source banner는 공식 근거, 확정금액 반영, 이력·시장 추정의 compact 상태와 상세 펼쳐보기로 구성하되 기존 공식 source 장애/미연동 상태를 숨기지 않는다.
- 고배당기업 자격 자동 확인 대상은 KRW 국내 배당주이며 ETF·외국증권은 `not_applicable`로 유지한다.
- issuer의 최신 `기업가치 제고 계획` 공시에서 `고배당기업 여부`가 구조적으로 `해당`이면 `official_qualified`, `미해당`이면 `official_not_qualified`로 표시한다.
- 공시가 없거나 field/value를 구조 검증하지 못하면 `not_confirmed`; credential/network/OpenDART 오류는 `source_unavailable`이다.
- 공식 자격 목록 부재를 미해당으로 추론하지 않는다.
- 회사가 공시한 자격 상태는 company self-determination이며 Wealth의 독립 법률판정으로 승격하지 않는다.
- 공식 자격 종목의 예상 gross 배당 합계와 비중은 자산관리 참고값이며 특례배당소득 확정액이 아니다.
- 공식 자격을 확인해도 10.5A-4 고배당 분리과세 규칙을 자동 적용하지 않는다.
- 새 세율, 새 client threshold, fuzzy matching, forecast event identity 변경을 추가하지 않는다.

### F Dividend detail UX / USD amount helper 계약

- Dividend Intelligence 상세의 backend `calculation_status`는 변경하지 않고 display label만 `계산 완료 / 계산 제외 / 확인 불가 / 부분 계산`으로 한글화한다.
- 고배당기업 `not_applicable`은 상태 badge만 유지하고 고배당기업 공식 근거 링크를 표시하지 않는다.
- USD helper는 `cash_usd` 또는 명시적 `data-auto-usd-preview` numeric input에만 적용한다.
- USD input 자체의 native `type=number`, raw value, 저장/API payload를 변경하지 않는다.
- 원화 환산은 dashboard `wealth:portfolio` event의 `fxRates.USD`를 재사용한다.
- 환율 API를 추가 호출하거나 client-side 환율을 하드코딩하지 않는다.
- 현재 `fx_rates.USD`가 없으면 `원화 환산 대기`로 표시하고 임의 환율을 적용하지 않는다.
- 기존 KRW amount helper 계약과 세금/forecast/persistence 계약을 변경하지 않는다.

### G 배당 현금흐름 목표/의사결정 계약

- gross 월별 기준은 기존 `monthly_schedule`만 사용하며 새 지급월/record-date를 생성하지 않는다.
- 알려진 세금 후 월별 현금은 기존 종목별 `after_known_tax_cash_krw`를 해당 종목의 월별 gross 비중으로만 배분한다.
- 새 세율이나 client-side tax constant를 추가하지 않는다.
- 기존 portfolio after-tax 계산이 complete이고 residual=0이며 월별 gross attribution과 연간 reconciliation이 모두 완전할 때만 월 목표 판단을 확정 표시한다.
- 불완전하면 `목표 비교 보류`로 fail-closed하며 residual을 특정 월이나 종목에 임의 배분하지 않는다.
- 월 목표는 사용자 자산관리 목표이며 법정 threshold가 아니다. 기본값을 하드코딩하지 않고 owner별 browser localStorage에만 보관한다.
- 월별 배분은 현재 forecast 기반 자산관리 projection이며 실제 record-date entitlement 확정이 아니다.

## 5. 사용자별 DART 인증 계약

DART 인증정보는 A-4.1 전용 새 환경변수를 만들지 않는다.
기존 사용자 OpenAPI 설정을 재사용한다.

현재 저장 계약:

```text
data/users/<username>/openapi_config.json
└─ dart.api_key
```

compose 기본 마운트:

```text
host:      ./data
container: /app/data
```

따라서 `/docker/wealth`에서 compose를 실행하는 기본 운영 구조라면 대략 다음과 같다.

```text
host:      /docker/wealth/data/users/<username>/openapi_config.json
container: /app/data/users/<username>/openapi_config.json
```

주의:

- 현재 디렉터리 키는 stable UUID user id가 아니라 **username**이다.
- 코드 변경 없이 `<username>`을 UUID로 바꾸지 않는다.
- stable ID 경로로 마이그레이션하려면 별도 명시적 migration 설계가 필요하다.

DART 해석 우선순위:

1. 사용자별 `dart.api_key`
2. 기존 호환용 `DART_API_KEY`
3. 미설정

A-4.1에서 `WEALTH_OPENDART_API_KEY` 같은 별도 전역 키 계약은 사용하지 않는다.

## 6. 배포 표준

운영 서버는 GHCR 이미지를 사용한다.
표준 배포 명령은 다음 compose 조합이다.

```bash
cd /docker/wealth

docker compose \
  -f docker-compose.ghcr.yml \
  -f docker-compose.override.yml \
  pull dashboard

docker compose \
  -f docker-compose.ghcr.yml \
  -f docker-compose.override.yml \
  up -d dashboard

docker compose \
  -f docker-compose.ghcr.yml \
  -f docker-compose.override.yml \
  ps
```

기본 `docker-compose.yml`은 `build: .` 중심이므로 GHCR 배포 절차와 동일하게 취급하지 않는다.

## 7. 개발/검증 관례

기능 변경 시 기본 순서:

1. 새 branch
2. targeted tests
3. 관련 regression tests
4. full pytest suite (`PYTHONPATH=tests`)
5. Python `py_compile`
6. JavaScript `node --check`
7. `git diff --check`
8. 변경 범위 전체에 대해 `git status --short` 확인
9. PR final review / unresolved thread 확인
10. Ready
11. exact-head merge
12. main SHA verify
13. GHCR build 확인
14. 서버 배포 및 browser smoke

사용자가 해당 세션에서 검증 성공 후 Ready/merge 자동 진행을 명시적으로 위임한 경우에는 추가 확인 없이 10~13단계를 진행할 수 있다. 그렇지 않은 경우 merge는 사용자 명시적 승인 후 진행한다.

## 8. 문서 유지 규칙

다음 상황에서는 이 문서를 반드시 갱신한다.

- Phase 완료/시작
- 주요 PR merge
- 데이터 저장 위치 변경
- secret 해석 우선순위 변경
- 배포 방식 변경
- 세금 계산 범위/법적 의미 변경
- 중요한 설계 결정 변경

업데이트 시 실제 secret, 계좌번호, 토큰, 사용자 개인 금융정보는 절대 기록하지 않는다.


## 최종 사용자 검토 대기 체크리스트

2026-11-20 KST — `codex/shared-date-owner`, 기준 HEAD `c9fb16f8447d0006ba19fd4ae2e58822bd02f0da`의 미커밋 개발 후보. 사용자 최종 일괄 검토를 기다린다. 합성 Chrome PASS는 사용자 승인이나 실제 금융 저장 PASS가 아니다. 사용자 확인 없이 체크를 완료하지 않는다.

### M4 — 날짜·월 탐색

공통 소유자: `app/static/wealth-date-helper.js`, `app/static/wealth-income-month-navigation.js`. 호출·로드: `app/static/wealth.js`, `app/static/index.html`. 검증 연결: `tests/test_money_log_month_navigation_frontend.py`, `tests/ui_preview.py`.

정적 검증: 변경 JS 문법·Python AST·공백 검사 PASS. 합성 Chrome: 기존 412/750/1280px 증거 재사용. 증거: `C:/Users/USER/.codex/visualizations/wealth-m4/ledger-412.jpg`, `ledger-750.jpg`, `ledger-1280.jpg`.

| 사용자 상태 | 실제 화면·수행 조작 및 정상 결과 | Codex 합성 Chrome 결과 | 실제 금융 환경에서만 확인할 위험 |
|---|---|---|---|
| [ ] PENDING | 가계부: 이전 달 → 정확히 1개월 이전 | PASS | 실제 조회 내역 일치 |
| [ ] PENDING | 가계부: 다음 달 → 정확히 1개월 이후 | PASS | 실제 조회 내역 일치 |
| [ ] PENDING | 가계부: 이번 달 → 현재 KST 연월 | PASS | 실제 실행 시점 KST 기준 |
| [ ] PENDING | 가계부: 12월에서 다음 달 → 다음 해 1월 | PASS | 연도별 실제 기록 조회 |
| [ ] PENDING | 가계부: 1월에서 이전 달 → 전년도 12월 | PASS | 연도별 실제 기록 조회 |
| [ ] PENDING | 가계부: 연월 직접 선택 → 선택 연월 표시 | PASS | 실제 조회 내역 일치 |
| [ ] PENDING | 가계부: 연간 보기 후 월 이동 → 월간 보기 | PASS | 연간·월간 실제 집계 일치 |
| [ ] PENDING | 가계부: 실제 조회 내역과 선택 연월 대조 → 일치 | 합성 요청·응답·표시 연월 PASS; 실제 기록 미검증 | 실제 계좌·가족 범위 및 기록 |
| [ ] PENDING | 실현손익: 월 이동·직접 선택 → 해당 연월 표시 | 이전·다음 PASS; 직접 선택 미검증 | 실제 거래 기간·필터 |
| [ ] PENDING | 배당·이자: 월 이동·직접 선택 → 해당 연월 표시 | 이전·다음 PASS; 직접 선택 미검증 | 실제 입금 기간·필터 |
| [ ] PENDING | 증권사 여섯 가져오기 화면: 첫 진입 → KST 오늘 포함 30일 | PASS; 검증 당시 2026-10-22~11-20, 날짜 고정 아님 | 실제 조회 API의 반환 기간 |
| [ ] PENDING | 여섯 화면: 시작일·종료일 변경 후 재진입 → 입력 유지 | 시작일 변경·재진입 PASS; 종료일 변경 미검증 | 실제 상태 확인·조회 이후 보존 |
| [ ] PENDING | 가져오기: 과거 기간 직접 선택 → 입력 가능 | 과거 시작일 입력 PASS | 증권사별 실제 과거 자료 지원 범위 |
| [ ] PENDING | 실제 금융 자료 조회 → 요청 기간과 표시 기록 일치 | 미검증 | 실제 API·계좌·금융 기록 필요 |
| [ ] PENDING | Purple/White/OLED 전환 → 날짜·텍스트 표시 이상 없음 | 현재 테마 확인; 세 테마 전체 미검증 | 실제 설정과 표시 조합 |
| [ ] PENDING | Fold7 접힘·펼침 → 금액·버튼·날짜 입력 잘림 없음 | 412/750px 합성 표시 PASS; 실제 기기 미검증 | 실제 기기·키보드·글꼴 |

위 항목의 정적 결과·관련 파일·증거는 이 M4 절의 공통 기록을 적용한다. 실제 사용자 검토는 전부 PENDING이다.


### 후속 — 공통 금액 표시 1차

공통 소유자: 기존 `app/static/wealth-format.js`의 `formatMoney`. `app/static/wealth-calendar.js`, `app/static/wealth-ipo.js`의 동일한 로컬 계산 본문을 제거하고 공통 함수 참조로 전환. `app/static/index.html`의 관련 자산 revision만 갱신. `tests/ui_preview.py`의 기존 broker-synthetic 모드에서만 명백한 가상 IPO 및 캘린더 GET 자료를 제공하며 일반 모드·POST 쓰기 차단은 유지한다.

- [ ] PENDING — 통합 캘린더: 금액이 있는 날짜를 열어 수익·손실·실제 0·미제공을 대조한다. 정상 결과: 기존 반올림·구분자·부호·빈 표시 유지. 정적 검사 PASS. 합성 Chrome PASS: `+12,346`, `-2,346`, `+0`, 미제공 빈 표시 확인. 실제 금융 환경 위험: 실자료의 통화·금액 의미 및 누락값은 실제 기록으로 별도 대조. 관련 파일은 위 공통 소유자·캘린더·미리보기이며 브라우저 기록을 재사용한다.
- [ ] PENDING — 공모주: 카드 상세를 펼쳐 공모가를 확인한다. 정상 결과: 기존 12,346원 반올림 표시와 실제 0·미제공의 기존 미정 표시 유지. 정적 검사 PASS, 합성 Chrome PASS. 증거: `C:/Users/USER/.codex/visualizations/wealth-m4/shared-money-ipo.jpg`. 실제 금융 환경 위험: 실제 공모가 원본의 정확성·저장은 이번 표시 검증 범위가 아니다. 관련 파일은 위 공통 소유자·IPO·미리보기.

### 후속 — 증권사 고정 정밀도 표시

공통 소유자: 기존 `app/static/wealth-format.js`의 `fixedNumberKoKr`. `app/static/wealth.js`의 NH·키움·KB 숫자 함수는 공개 진입점과 기존 콜백을 유지하며 공통 소유자에 위임한다. 빈값·비유한 수는 `—`, 실제 0과 증권사별 digits는 기존대로 유지한다. `app/static/index.html`의 관련 revision만 갱신한다.

- [ ] PENDING — NH·키움·KB: 지원하는 시장에서 가상/실제 조회 결과와 미리보기의 수량·손익·통화를 대조한다. 정상 결과: NH·키움 기존 정밀도, KB 손익 0자리·KRW 유지. 정적·합성 Chrome 검증 상태는 아래 최종 검증 기록으로 관리한다. 실제 금융 환경 위험: 실제 원본 거래·수수료·환율·선택 토큰·가져오기 저장은 이번 표시 검증으로 승인되지 않는다. 관련 파일: `wealth-format.js`, `wealth.js`, `index.html`; 요청·계산·승인·저장 코드는 이전 그대로 보존한다.


#### 후속 검증 확정 — 2026-11-20 KST

증권사 고정 정밀도 표시: JS 문법·공백 검사 PASS. 기존 격리 Chrome에서 NH·키움 해외 조회 표와 미리보기 `25.50 USD`, KB 국내 조회 표와 미리보기 `25,000 KRW`를 확인했다. 조회 원본과 선택 토큰은 그대로 사용했고 최종 승인·저장은 실행하지 않았다. 증거: `C:/Users/USER/.codex/visualizations/wealth-m4/shared-number-preview.jpg`. 실제 사용자 검토는 위 PENDING을 유지한다.

### 후속 — 공통 거래 표 선택 상태 표시 결함 수정

기존 NH·키움·KB 렌더러가 전체 선택 직후 헤더 체크를 무조건 false로 덮어쓰는 제품 결함을 합성 Chrome에서 발견했다. 기준 코드에도 같은 초기화가 있으며 숫자 포맷 이관에서 새로 만든 결함이 아니다. `app/static/wealth-broker-ui.js`가 이미 출력된 행 체크박스만 읽어 헤더의 전체/부분 선택 표시를 동기화한다. `app/static/wealth.js`의 세 무조건 해제 구문을 제거했다. Controller의 selectedIndices·토큰·가져오기 조건·이벤트 순서는 유지하고 공통 UI가 금융 상태를 변경하지 않는다.

- [ ] PENDING — 다섯 증권사 조회 표: 전체 선택 → 모든 선택 가능한 행과 헤더 체크 일치, 개별 해제 → 헤더 부분 선택, 전체 해제 → 선택 0건. 정적 검사 PASS. 합성 Chrome: 다섯 화면의 전체 선택 PASS, NH·Toss의 개별 해제 반영 PASS; 실제 이미 가져온 자료·모든 조합은 미검증. 관련 파일: `wealth-broker-ui.js`, `wealth.js`, `index.html`. 실제 금융 환경 위험: 기존 가져오기 자료의 편집 제한·선택 및 미리보기 대상 일치 여부는 실자료로 최종 확인해야 하며 실제 저장은 이번에 실행하지 않았다.

### 후속 — 캘린더·IPO KST 오늘 문자열 단일 소유자

`app/static/wealth-date-helper.js`의 `getKstIsoDate()`가 기존 KST 날짜 구성요소를 재사용한다. `app/static/wealth-calendar.js`의 독립 Intl fallback을 제거하고 이 함수를 직접 사용한다. `app/static/wealth-ipo.js`의 공개 `WealthIpoDate.todayKst(now)`는 같은 소유자에 위임한다. `app/static/index.html`에서 변경 자산 revision과 기존 로드 순서를 유지한다. 다른 날짜 검증·상장 확정 판단은 변경하지 않았다.

- [ ] PENDING — 통합 캘린더와 공모주 상장완료 월 탐색: 초기 표시 연월·오늘 강조·오늘 복귀가 KST 현재 날짜와 일치해야 한다. 정적 검사 PASS. 합성 Chrome PASS: 캘린더 오늘 강조 및 복귀 `2026-11-20`, IPO 상장완료 월 선택 `2026-11` 확인. 관련 파일: 위 날짜 공통 소유자·캘린더·IPO·index. 실제 금융 환경 위험: 자정 경계·사용자 시간대·실제 상장 상태와의 조합은 미검증이다.

### 현재 통합 경계

현재 후보는 M4와 위 표시 공통화·발견된 선택 표시 수정까지다. 금융 계산식·서버 API·DB·인증·권한·실제 저장 경로는 수정하지 않았다. Commit·Push·PR·Merge·배포는 미실행이며 사용자 체크리스트는 모두 PENDING으로 유지한다. 나머지 전체 프로그램 모듈화는 완료로 표시하지 않는다. IPO의 독립 월 이동·상장 확정 날짜 및 차트 과거 구간의 fallback은 후속 비교 대상으로 남기며 이번 묶음에 금융·날짜 정책 변경을 섞지 않는다.

### 자율 연속 후보 — 표시 재사용 (기준 main 2f6168a)

작업 브랜치 codex/shared-ui-continuation에서만 누적한다. 기존 후보와 사용자 데이터는 읽기 전용으로 보호한다.

- 배당 KRW 표시: WealthFormat.createCurrencyFormatter(currency, fallback)를 실제·예상 상세 Controller가 각각 렌더링당 한 번 준비해 기존 DetailView에 전달한다. 기존 Number(value || 0), Intl 통화 옵션, fallback과 USD 표시를 유지하며 행 데이터는 캐시하지 않는다.
- Native dialog: Frontend 후보 7개에 동일하게 존재하는 dialog-shell.js 하나를 wealth-dialog-shell.js로 재사용했다. IPO 상세와 시장 표시 설정의 생성·조회·한 번의 close 연결만 공통 소유자에 두고, 요청 세대·권한·저장·포커스 복귀 정책은 Controller에 유지한다.
- HTML 이스케이프: WealthFormat.escapeHtml이 기존 다섯 문자(&, <, >, 큰따옴표, 작은따옴표) 치환을 소유한다. wealth.js와 planning은 nullish 계약을, IPO와 캘린더는 기존 falsy 조기 반환을 유지한다. 공개 html/escapeHtml 별칭과 기존 escaping 범위는 그대로다. 공통화 후 새 미리보기 서버에서 IPO·캘린더의 기본 렌더링을 확인했다. 악성 입력을 포함한 별도 Chrome 검사는 미실행이다.
- KST 폼 기본값: 순자산 과거 기록과 예적금 납입의 기존 KST 오늘 계산을 WealthDateHelper.getKstIsoDate()에 위임한다. 폼 초기화 시점, 기존 기록 날짜 우선, 잔액 계산과 저장 API는 바꾸지 않는다.
- 미리보기: 기존 tests/ui_preview.py에는 신규 공통 소스 하나만 명시적으로 허용한다. 합성 응답·쓰기 차단은 변경하지 않는다. Chrome에서 시장 dialog 열기·취소·포커스 복귀·단일 노드, 과거 기록 날짜와 max 2026-11-21, 실제·예상 배당 빈 상태 ₩0를 확인했다. 날짜는 고정값이 아니다. 대량 배당 행·formatter 생성 횟수·IPO 상세 모달·납입 폼·전체 테마/기기 조합은 미검증이다.
- test-dividend-readiness: 현재 main의 초기 로딩·late filter 대기와 지연 응답·직접 재진입 검사보다 약한 이전 대기식, 임시 진단 출력, 오래된 자산 revision 변경은 가져오지 않는다. 신규 테스트·fixture는 추가하지 않았다.
- Frontend 중복: dialog shell은 7개 후보의 파일 해시가 동일하다. 기존 Format/Date/InvestmentSummary/IPO Applicant 및 ScheduleCard View와 중복되는 formatter·날짜·reference·계좌 옵션 출력 소유자를 추가하지 않는다. 별도 테마 토큰·폰트 트리, request-scope·계좌 연결·배정·매도 상태 전환, stock-profit-label-tone의 별도 의미 색상 변경은 이번 후보에서 제외하고 보존한다.
- 정리 순서: 이 후보의 검토·통합 확인 → 배당 formatter 후보의 검증 파일 보존 여부 결정 → test-dividend-readiness의 불필요한 이전 검사/진단 정리 승인 → Frontend 7개 고유 상태·디자인 변경 판정 후 지정 worktree만 정리. 현재는 어떤 원본 worktree·브랜치·파일도 삭제하지 않는다.

위의 최종 사용자 검토 체크리스트 21개는 그대로 PENDING이다. 이 기록은 새 체크리스트가 아니며 금융 계산·API·DB·인증·권한·저장 또는 실제 사용자 UI의 PASS를 뜻하지 않는다. Commit·Push·PR·Merge·배포는 미실행이다.
### 후속 자율 후보 — IPO 신청자 표시 소유자 (기준 main 17a8c65)

PR #217 병합 후 승인된 shared-ui-continuation 원격·로컬 브랜치 및 작업용 worktree만 정리했다. 기존 21개 worktree와 M2 merge는 보존한다. 다음 구현은 codex/ipo-applicant-display-owner의 독립 환경 한 곳에서 누적한다.

- WealthIpoApplicantView.renderMembers/renderApplicants가 가족 체크박스·계좌/배정/매도 입력의 기존 HTML 출력만 소유한다. 목록의 현재 공모·이전 신청 기록·상세 모달은 기존 renderApplicationControls 진입점으로 같은 View를 호출한다. 적용 가족·allChecked/someChecked·소유자 목록 결정, 비동기 세대, revision, 인증·권한, 모든 조회·변경 요청은 Controller에 유지한다.
- 기존 두 HTML template literal은 바이트 동일 비교 PASS다. 기존 disabled·aria·input min/step·data-*·이스케이프를 유지한다. Controller의 표시 구간 외 코드 불변과 View 로드 순서를 정적으로 확인했다.
- 기존 money(value, currency) 공개 함수는 WealthFormat.createCurrencyFormatter(currency, number)를 호출해 통화 옵션과 fallback의 중복 소유권을 제거한다. 이 경로는 기존처럼 호출마다 formatter를 생성하며 성능 개선을 주장하지 않는다. Planning의 won은 기존 Math.round와 같은 WealthFormat.roundGroupedKoKr에 위임하며 원 접미사·반올림·금융 계산을 바꾸지 않는다.
- 변경 JS 문법과 git diff --check PASS. 기존 격리 Chrome에서 IPO 카드 확장과 미선택 가족 9개·미신청 계좌 행 0개, 주식 화면의 ₩80,000,000/₩0, 순자산 기록의 397,000,000원/+15,000,000원/-3,000,000원을 확인했다. 실자료·선택 변경·계좌 연결·배정·매도·저장은 미실행이며 상세 모달·alias 신청 자료·통화별 경계값과 전체 테마/기기 조합은 PENDING이다. 새 테스트·fixture·실행기는 만들지 않았다.

최종 사용자 체크리스트 21개는 모두 기존 PENDING을 유지한다. 새 후보의 Commit·Push·PR·Merge·main 갱신·후속 삭제·Oracle 배포는 실행하지 않는다. 남은 상태 모듈 이관은 API/revision/권한 계약과의 동등성 검토 후 별도 책임으로 다룬다.
### 후속 자율 후보 — Planning native dialog 생성 소유자 (기준 main 47f4112)

PR #218 병합 및 예상 SHA를 확인하고 승인된 ipo-applicant-display-owner 원격·로컬 브랜치와 CLEAN 작업용 worktree만 정리했다. 원격에는 main만 남았고 기존 21개 worktree는 보존했다. 새 후보는 codex/planning-dialog-owner 한 곳에서 분리한다.

- WealthDialogShell.create가 연결 전 native dialog 생성·기본 class·선택 id·aria-labelledby만 소유한다. 기존 ensure와 Planning의 과거 기록·목표 비중 폼이 재사용한다. ensure의 단일 노드·close 연결 계약은 유지한다.
- Planning의 두 innerHTML, append 시점, 입력·금융 계산·API·저장·cancel/close·포커스 복귀는 그대로다. index의 관련 JS 두 revision만 갱신했고 로드 순서와 APP_VERSION 2.1.9는 유지한다.
- JS 두 파일 문법과 git diff --check PASS. 격리 합성 Chrome에서 과거 기록 열기·KST 날짜·취소·추가 버튼 포커스 복귀, 기존 시장 설정 열기·취소·설정 버튼 포커스 복귀·단일 노드를 확인했다. 목표 비중 dialog의 id/class/aria와 단일 노드는 확인했으나 합성 bucket 자료가 없어 실제 열기·취소는 PENDING이다.
- 기존 사용자 체크리스트 21개는 모두 PENDING이다. 위 폼의 실자료 수정·저장·권한 및 목표 비중 조작은 사용자 확인 전 PASS가 아니다. 실제 저장과 새 후보의 Commit·Push·PR·Merge·main 갱신·추가 삭제·Oracle 배포는 수행하지 않는다.


### 후속 자율 후보 — 가족 금융소득 HTML 출력 소유자 (기준 main b3815a0)

PR #219 병합 및 작업 커밋 포함을 확인하고 승인된 planning-dialog-owner 원격·로컬 브랜치와 CLEAN 작업용 worktree만 정리했다. 기존 21개 worktree는 보존했다. 이 후보는 codex/family-income-display-owner 독립 환경 한 곳에서 관리한다.

- WealthFormat.escapeHtml을 가족 금융소득 위험 화면과 가족 금융소득 분산 시뮬레이션이 직접 재사용한다. 가족명·상태 문구·안내·오류·option 표시의 기존 로컬 이름은 함수 참조로 유지하고 독립 치환 구현 두 개를 제거했다.
- 기존 String(value ?? '')와 &, <, >, 큰따옴표, 작은따옴표의 치환 결과(&#39; 포함)는 동일하다. 기존 순차 치환의 & 처리가 먼저였으므로 새로 생성한 entity가 재치환되지 않는 계약도 같다. 배당 출처와 What-if는 기존 &#039; 또는 String(value) 차이를 보존하기 위해 이번 대상에서 제외했다.
- 두 JS 문법·git diff --check PASS. 공통 Format이 두 화면보다 먼저 정확히 한 번 로드되는 것을 확인했다. 두 기존 렌더러의 치환 구간 외 코드, API·금융 계산·권한·저장·사용자 범위·금액 포맷은 유지한다. index의 두 JS revision만 갱신했으며 APP_VERSION 2.1.9는 유지한다.
- 이 후보의 브라우저·실제 가족 자료 및 특수문자 출력 검증은 미실행/PENDING이다. 사용자 최종 체크리스트 21개는 그대로 PENDING이다. 새 검사·fixture·서버·백업은 만들지 않았고 이 후보의 Commit·Push·PR·Merge·추가 삭제·Oracle 배포는 실행하지 않는다.


### 후속 자율 후보 — 소득 증권사 필터 옵션 표시 (기준 main 112809d)

PR #220 병합·작업 커밋 포함 및 예상 SHA를 확인하고 승인된 family-income-display-owner 원격·로컬 브랜치와 CLEAN 작업용 worktree만 정리했다. 기존 21개 worktree는 보존한다. 새 후보는 codex/income-filter-display-owner 독립 환경 한 곳에 둔다.

- WealthFormat.escapeHtml이 실현손익 ensureBrokerFilter와 배당 ensureDividendBrokerFilter의 option 표시를 담당한다. 기존 escapeOption 진입점에서 period.text(value)의 NFKC·공백 정규화를 먼저 수행하고 공통 소유자에 위임한다. 기존 다섯 문자 치환 및 &#39; 결과를 유지한다.
- 계좌 요약의 독립 CommonJS 계약과 배당 출처·What-if의 다른 null/entity 계약은 이번 범위에서 제외했다. 필터 선택·연도/월·owner·원본 데이터·금융 계산·API·저장·권한은 변경하지 않는다.
- 기존 allocation 로더와 index의 관련 asset revision만 갱신한다. 공통 Format → allocation → period core → income filter 로드 순서와 v2.1.9를 유지한다. 기존 검사 하나의 과거 revision 고정값만 정확한 loadScriptOnce ID·경로·유효 revision 정규식으로 바꾸고 core 선행 순서 assertion과 나머지 검사는 보존했다.
- 변경 JS 문법·Python AST·git diff --check PASS. pytest·동적 Node·브라우저·실자료 검증은 실행하지 않았다. 브라우저 및 특수문자 옵션·기존 선택값 복원은 PENDING이며 사용자 체크리스트 21개도 그대로 PENDING이다. 새 파일·fixture·실행기·백업은 만들지 않았고 이 후보의 Commit·Push·PR·Merge·추가 삭제·Oracle 배포는 실행하지 않는다.


### 후속 자율 후보 — 금융소득 원화 표시 재사용 (기준 main 4248c82)

PR #221 병합·정정된 작업 SHA·main 포함 관계를 확인하고 승인된 income-filter-display-owner 원격·로컬 브랜치와 CLEAN 작업용 worktree만 정리했다. 기존 21개 worktree와 M2 merge는 보존했다. 새 후보는 codex/financial-income-money-owner 독립 환경 한 곳에서 관리한다.

- What-if·가족 금융소득 위험·가족 분산 시뮬레이션의 기존 money 진입점이 WealthFormat.roundGroupedKoKr(Number(value))를 재사용한다. 기존 Math.round(Number(value)).toLocaleString('ko-KR')와 같은 계산·표시 순서이며 원화 접두사와 각 화면의 기존 null/undefined/NaN/무한대 조건을 그대로 둔다. formatMoney로 바꾸어 결측값 계약을 통일하지 않는다.
- 세 소스는 해당 표현식 한 곳씩 외에 바이트 정규화 비교상 불변이다. 금액 기준·배분·세금 계산, API·DB·권한·owner·요청·저장은 변경하지 않는다. index는 관련 세 JS revision만 갱신하고 공통 Format 선행 순서와 앱 버전 2.1.9를 유지한다.
- 세 JS 문법·로드 순서·git diff --check PASS. 브라우저·실자료·표시 경계값은 미실행/PENDING이며 기존 사용자 체크리스트 21개도 그대로 PENDING이다. 새 파일·테스트·fixture·실행기·백업은 만들지 않았다. 이 후보의 Commit·Push·PR·Merge·추가 삭제·Oracle 배포는 실행하지 않는다.


### 후속 자율 후보 — 배당 HTML escape 호환 재사용 (기준 main 206588e)

PR #222 병합·작업 SHA·main 포함 관계를 확인하고 승인된 financial-income-money-owner 원격·로컬 브랜치와 CLEAN 작업용 worktree만 정리했다. 기존 21개 worktree와 M2 merge는 보존한다. 새 후보는 codex/dividend-escape-compat-owner 한 곳에서 분리한다.

- 배당 출처와 What-if의 escapeHtml 공개 진입점이 기존 WealthFormat.escapeHtml을 재사용한다. 배당 출처는 String(value ?? ''), What-if는 String(value)를 먼저 적용하므로 서로 다른 null/undefined 계약을 유지한다. 공통 출력의 &#39;만 기존 &#039;로 복원해 HTML 문자열까지 보존한다.
- 기존 입력의 &가 먼저 escape되므로 이미 존재하는 &#39; 문자열은 &amp;#39;가 되며 호환 치환 대상이 아니다. 공통 다섯 문자 매핑과 기존 entity 형식 외 책임은 추가하지 않았다. 두 소스의 escape 본문·주석 외 코드는 비교상 불변이다. 링크 허용·권한·owner·금액·API·금융 계산·저장은 변경하지 않는다.
- index의 두 JS revision만 갱신하고 Format 선행 로드 및 v2.1.9를 유지한다. 두 JS 문법·로드 순서·git diff --check PASS. 브라우저·실자료·악성 문자열 동적 검증은 미실행/PENDING이고 사용자 체크리스트 21개도 PENDING이다. 새 파일·테스트·fixture·실행기·백업·Oracle 배포는 만들거나 실행하지 않는다. 기존 지속 승인 범위에서 정적 게이트 확인 후 정확한 이 후보만 Commit·일반 Push하며 PR·병합은 ChatGPT가 수행한다.


### 후속 자율 후보 — 금액 입력·프리셋 안내 표시 (기준 main a9ecc05)

PR #223 병합·예상 SHA·main 포함 관계를 확인하고 승인된 dividend-escape-compat-owner 원격·로컬 브랜치와 CLEAN 작업용 worktree만 정리했다. 기존 21개 worktree·M2 merge·사용자 데이터는 보존한다. 다음 후보는 codex/money-hint-display-owner 한 곳에서 분리한다.

- Money Input의 renderUsdHint와 What-if의 presetMarkup이 WealthFormat.roundGroupedKoKr를 재사용한다. 기존 parsed * usdKrwRate, value / 10_000 피연산식과 평가 시점·예외값 조건은 유지한다. 약 ₩/만 문구·부호·입력 상태·환율 취득·원화 환산 대기·프리셋 data 값과 이벤트는 변경하지 않는다.
- 각 JS는 표시 표현식 한 곳 외 코드가 비교상 불변이며 index는 관련 두 revision만 변경했다. 공통 Format 선행 로드와 앱 버전 2.1.9를 유지한다. 금융 계산·API·DB·권한·저장 계약은 바꾸지 않는다.
- 변경 JS 문법·로드 순서·git diff --check PASS. 브라우저·실자료·환율 안내와 프리셋 조작의 동적 검증은 미실행/PENDING이며 사용자 체크리스트 21개도 PENDING이다. 새 파일·테스트·fixture·실행기·백업은 만들지 않는다. 지속 승인 범위의 이 네 파일만 Commit·일반 Push하며 PR·병합은 ChatGPT가 수행한다. Oracle 배포는 실행하지 않는다.


### 후속 자율 후보 — 홈 원화 표시 소유자 (기준 main d330050)

PR #224 병합·작업 SHA·main 포함 관계를 확인하고 승인된 money-hint-display-owner 브랜치와 CLEAN 작업용 worktree만 정리했다. 기존 21개 worktree·M2 merge·사용자 자료는 보존한다. 다음 후보는 codex/home-money-display-owner 한 곳에서 관리한다.

- 홈의 기존 won(value)을 WealthFormat.roundGroupedKoKr(value)에 위임했다. wealth:summary의 자산 요약·자산배분 합계와 범례, investmentDetail, signedWon이 동일 소유자를 재사용한다. 원 접미사, 기존 부호와 Number(value) || 0 처리, 결측값·수익률·분류·합계 계산은 그대로다.
- Layout은 이 표현식 한 곳 외 코드 불변이다. index의 Format script 한 개를 Layout 앞으로 이동하고 Layout revision만 변경했다. 순수 Format은 DOM·API·이벤트를 실행하지 않으며 다른 모든 script의 상대 순서는 그대로다. Donut → Layout → wealth.js 기존 순서를 유지하고 APP_VERSION 2.1.9·금융·API·DB·권한·저장 계약은 바꾸지 않았다.
- JS 문법·로드 순서·git diff --check PASS. 브라우저·실자료·자산배분·signed 금액 경계값은 미실행/PENDING이며 기존 사용자 체크리스트 21개도 PENDING이다. 새 파일·테스트·fixture·실행기·백업은 만들지 않는다. 지속 승인 범위에서 이 세 파일만 Commit·일반 Push하고 PR·병합은 ChatGPT가 수행한다. Oracle 배포는 하지 않는다.


### 후속 자율 후보 — 계좌정보 미리보기 원화 표시 (기준 main bc4dd1b)

codex/accountinfo-money-display-owner에서 계좌정보 PDF의 은행·증권 미리보기 renderPreview가 쓰는 money를 기존 WealthFormat.roundGroupedKoKr에 연결했다. Number(value || 0), 비유한 값의 -, ₩ 접두사와 미확인 잔액의 0원(미확인)은 그대로다. 실제 저장·계좌 귀속·잔액 판단·PDF 파싱·마스킹·CommonJS 공개 도구는 변경하지 않았다. 원본 22개 worktree(기존 21개 및 PR #225 작업용)를 보존하며 어떤 브랜치·worktree도 정리하지 않는다.

- Import 소스는 표시 표현식 한 곳 외 비교상 불변이다. Money Input 동적 loader와 index의 연결된 revision만 갱신했고 Format → Money Input → 계좌정보 import 순서를 유지한다. 기존 검사 하나의 과거 revision 고정값만 정확한 script.src 경로·유효 revision 검사로 바꾸고 나머지 assertion은 그대로다.
- 변경 JS 문법·Python AST·git diff --check PASS. 브라우저·실제 PDF·표시 경계값은 미실행/PENDING이다. 사용자 체크리스트 21개도 PENDING으로 유지한다. 앱 버전 2.1.9·금융·API·DB·권한·KST·저장 계약은 유지한다. 새 파일·테스트·fixture·실행기·백업은 만들지 않는다. 지속 승인 범위에서 이 다섯 파일만 Commit·일반 Push하고 PR·병합은 ChatGPT가 수행한다. Oracle 배포는 하지 않는다.

## 실현손익 가져오기 화면 공통화 후보

- 사용자 보고로 키움·KB·Toss WTS 실현손익 조회 PASS. 실제 가져오기와 전체 연속조회 검증은 별도 PENDING이다.
- 다섯 증권사의 공통 카드·조회 조건·작업 버튼·표 너비를 맞췄다. 공급자별 계좌·시장 옵션은 유지한다.
- 로컬 정적 브라우저에서 카드 전환과 배치를 확인했다. 실제 금융 API와 저장은 실행하지 않았다.
