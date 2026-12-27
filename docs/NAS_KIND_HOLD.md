# NAS KIND 연결 검토 보류

2026-12-28 KST 기준 NAS 프록시 구성은 보류한다. `kalluen.synology.me`의 DSM HTTPS와 인증 API 응답을 확인했다. PC와 Oracle에서 외부 TCP 222 연결은 시간 초과했다. DSM 화면에는 UPnP 라우터 미감지 경고가 표시되었다. NAS 내부 SSH 포트, 라우터 수동 전달, 방화벽과 NAS의 KIND 응답은 미확인이다. NAS 설정은 변경하지 않았다.

## PC 수집과 전달

기존 Windows 예약 작업 `Wealth KIND Snapshot Sync`와 `Wealth KIND IPO Afternoon Sync`는 준비 상태다. 오전 07:10에 고배당기업 목록과 IPO 일정, 상장기업 목록, 요청된 국내 ETF 분배 공시를 매일 조회한다. 오후 16:10에는 IPO 일정을 다시 조회한다. PC가 켜져 있고 해당 사용자가 로그인한 상태여야 작업이 실행된다. 생성한 공개 자료는 검증 후 Oracle의 Wealth 데이터 폴더로 전달한다.

예약 작업 상태는 실행 준비를 뜻한다. 실제 전달 성공은 각 작업의 마지막 실행 결과와 서버 스냅샷 날짜로 확인한다. OpenDART는 서버에서 직접 조회한다.

이번 점검에서 Oracle의 `/docker/wealth/data/system/`에 고배당, IPO, 상장기업, ETF 스냅샷 파일이 존재하는 것을 확인했다. 이번 점검 중 새 수집 작업은 실행하지 않았다.

## 공모주 갱신 점검

Oracle에서 KIND 공모주 경로가 HTTP 403을 반환했다. 따라서 직접 조회 실패는 KIND 접근 제한과 연결된다. PC가 전달한 `kind_ipo_schedule.json`은 2026-12-28 기준 최근 1년 77건이었다. 코드에서는 2일 이내 스냅샷과 요청 기간의 범위를 확인하며, 유효하면 우선 사용한다. PC 예약 작업은 07:10과 16:10에 일정을 갱신한다. OpenDART는 공시 원문과 개별 일정 보완에 사용된다. 전체 청약 일정의 완전한 대체 여부는 미확인이다.
