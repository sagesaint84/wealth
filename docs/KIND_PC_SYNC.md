# PC에서 KIND 고배당기업 목록 동기화

오라클 서버에서 KIND 조회가 HTTP 403으로 거부될 때 Windows PC에서 공식 목록을 조회해 서버의 공통 캐시로 전달합니다. PuTTY의 `oracle` 저장 세션과 `.ppk` 키를 재사용합니다. 키와 사용자 금융 자료는 전송하지 않습니다.

## 수동 실행

```powershell
& 'C:\Users\USER\Desktop\wealth\.venv\Scripts\python.exe' scripts/sync_kind_snapshot_to_oracle.py --stock-master 'C:\Users\USER\Desktop\wealth\data\stock_master_cache.json'
```

작업은 공식 목록 전체를 읽고 종목코드·종목명을 기존 공개 종목 마스터와 대조합니다. 결과를 PuTTY `pscp`로 임시 경로에 보낸 다음 서버 설치기가 형식, 확인 날짜, 공시번호, 목록 크기를 검사합니다. 검사를 통과한 파일만 `/docker/wealth/data/system/kind_high_dividend_snapshot.json`으로 원자 교체합니다. 앱 컨테이너에서는 `/app/data/system/kind_high_dividend_snapshot.json`으로 보입니다.

앱은 30일 이내의 서버 공통 캐시를 먼저 읽습니다. 캐시가 없거나 오래되면 기존 KIND 조회를 시도하고 앱에 포함된 최근 스냅샷을 보조로 사용합니다. 캐시의 목록에 종목이 없으면 조회 완료·미수록으로 처리하고, 조회 실패와 구분합니다. 캐시가 30일 넘게 갱신되지 않으면 확인된 자격으로 사용하지 않습니다.

Windows 작업 스케줄러에는 로컬 시간 오전 7시 10분에 현재 사용자로 실행하는 작업을 등록할 수 있습니다. PC가 꺼져 있거나 PuTTY 연결이 실패하면 갱신되지 않으며 이전 정상 캐시 파일은 유지됩니다. 작업 기록과 서버 캐시의 `checked_at`을 확인해 갱신 여부를 점검합니다.

서버에서 직접 확인한 결과: 목록·종목 조회 모두 HTTP 403, 다른 외부 사이트 HTTP 200. PC의 KIND 전체 목록 조회와 639건 서버 전송·검증·설치를 확인했습니다. 앱의 새 캐시 읽기 코드는 해당 코드가 담긴 이미지가 서버에 배포된 뒤 적용됩니다.
