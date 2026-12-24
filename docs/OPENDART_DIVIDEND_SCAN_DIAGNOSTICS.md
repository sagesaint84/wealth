# OpenDART 배당 전체조회 진단

`app/services/dividend_official_sources.py`의 전체조회 응답에 종목별 `scan_diagnostics`를 추가한다. 조회 목록 범위, 이전 후보 수, 정정·철회로 인한 제한, 최신 문서 파싱 사유와 이전 후보 제외 사유를 구분한다.

진단은 내부 공시 근거 조회에서 사용한다. 전체조회는 모든 목록 페이지와 이전 후보를 검토한다. 최신 문서 금액이 미검증이면 이전 문서도 독립적으로 검증한다. 정정·철회가 모호한 경우의 제한과 장부 저장 정책은 유지한다.

`tests/test_dividend_official_sources.py`에 후보 검토 진단 검증을 추가했다. 운영 OpenDART 결과는 배포 후 확인이 필요하다.
