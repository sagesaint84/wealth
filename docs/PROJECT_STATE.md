# Wealth 현재 프로젝트 상태

[다음 계획](NEXT_MODULARIZATION_PLAN.md) · [로드맵](ROADMAP.md)

## main 기준

- [PR #515](https://github.com/sagesaint84/wealth/pull/515)로 M184~M189 배당 화면 분리를 병합했다.
- [PR #516](https://github.com/sagesaint84/wealth/pull/516)로 M190~M195 보험·연금 화면 분리를 병합했다.
- [PR #522](https://github.com/sagesaint84/wealth/pull/522)로 테스트 정리를 병합했다. 전체 검사 5,332건 통과, 18건 건너뜀, 실패·오류 0건, 하위 검사 942건 통과다. 53분 51초가 걸렸다.
- [검증 기록](TEST_MAINTENANCE_2026_12_22.md)과 [테스트 정리 결과](NEXT_TEST_MAINTENANCE_PLAN.md)를 참고한다. Linux 전용 등 건너뛴 검사는 해당 환경에서 확인해야 한다.

## 다음

[M196~M201](M196_201_PROGRESS.md) 배당 컨트롤러 정리와 관련 검사 96건을 완료했다. [M202~M207](M202_207_PROGRESS.md) 주식기록 조회·저장 분리와 관련 검사 98건을 완료했다. 두 단계의 변경은 아직 통합하지 않았다. [M208~M213](M208_213_PROGRESS.md) 보유종목 편집·가져오기 분리와 관련 검사 118건을 완료했다. 다음은 [히트맵 표시 책임](NEXT_MODULARIZATION_PLAN.md) 검토 후 확정한다.

## 보류

매매일지 지연은 재발 시 검토한다. OCR 대량 저장과 AI 계좌 상담은 보류한다. 운영 업데이트는 사용자가 진행한다.

## 화면 보완

노란우산 카드 연도 내림차순을 적용했다. 순자산 추이와 주식기록은 데스크톱에서 사용 가능한 화면 폭과 높이를 활용하도록 조정했다. 금액 축 계산은 유지했다.

화면 증거는 [합성 데이터 미리보기](mockups/history-workspace/)에 저장했다. PC 1920·1280px 및 모바일 412·750px에서 화면 폭과 차트 크기를 확인했다.
