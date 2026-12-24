# OpenDART 배당 전체조회 진단

`app/services/dividend_official_sources.py`의 전체조회 응답에 종목별 `scan_diagnostics`를 추가한다. 조회 목록 범위, 이전 후보 수, 정정·철회로 인한 제한, 최신 문서 파싱 사유와 이전 후보 제외 사유를 구분한다.

진단은 내부 공시 근거 조회에서 사용한다. 배당 금액 판정, 장부 저장, 화면 표시 정책은 변경하지 않는다. 현재 목록은 첫 페이지 최대 100건이며 이전 후보 본문은 최대 3건을 검토한다. 따라서 전체 공시의 부재를 증명하지 않는다.

`tests/test_dividend_official_sources.py`에 후보 검토 진단 검증을 추가했다. 운영 OpenDART 결과는 배포 후 확인이 필요하다.
