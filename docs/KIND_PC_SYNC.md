# PC에서 KIND 고배당기업 목록 동기화

오라클 서버에서 KIND 조회가 HTTP 403으로 거부될 때 Windows PC에서 공식 목록을 조회해 서버의 공통 캐시로 전달합니다. PuTTY의 `oracle` 저장 세션과 `.ppk` 키를 재사용합니다. 키와 사용자 금융 자료는 전송하지 않습니다.

## 수동 실행

```powershell
& 'C:\Users\USER\Desktop\wealth\.venv\Scripts\python.exe' scripts/sync_kind_snapshot_to_oracle.py --stock-master 'C:\Users\USER\Desktop\wealth\data\stock_master_cache.json'
```

작업은 공식 목록 전체를 읽고 종목코드·종목명을 기존 공개 종목 마스터와 대조합니다. 결과를 PuTTY `pscp`로 임시 경로에 보낸 다음 서버 설치기가 형식, 확인 날짜, 공시번호, 목록 크기를 검사합니다. 검사를 통과한 파일만 `/docker/wealth/data/system/kind_high_dividend_snapshot.json`으로 원자 교체합니다. 앱 컨테이너에서는 `/app/data/system/kind_high_dividend_snapshot.json`으로 보입니다.

앱은 30일 이내의 서버 공통 캐시를 먼저 읽습니다. 캐시가 없거나 오래되면 기존 KIND 조회를 시도하고 앱에 포함된 최근 스냅샷을 보조로 사용합니다. 캐시의 목록에 종목이 없으면 조회 완료·미수록으로 처리하고, 조회 실패와 구분합니다. 캐시가 30일 넘게 갱신되지 않으면 확인된 자격으로 사용하지 않습니다.

## 추가 KIND 자료와 전송 주기

| 자료 | PC 조회·전송 | 서버 저장본 사용 기한 |
| --- | --- | --- |
| 고배당기업 자격 목록 | 매일 오전 7:10 | 30일 |
| 보유 ETF의 분배금 공시 | 매일 오전 7:10 | 해당 종목 조회 후 2일 |
| 공모기업 일정 | 매일 오전 7:10 및 오후 4:10 | 2일 |
| 상장법인 목록·종목코드 | 월요일 오전 7:10 | 14일 |

Windows 작업 스케줄러의 `Wealth KIND Snapshot Sync`와 `Wealth KIND IPO Afternoon Sync`가 현재 로그인 사용자로 실행됩니다. PC가 꺼져 있거나 PuTTY 연결이 실패하면 그 회차는 갱신되지 않으며 이전 정상 파일은 유지됩니다. 켜진 뒤 놓친 실행은 작업 스케줄러가 재시도합니다. 작업의 마지막 결과 코드와 서버 저장본의 `checked_at`을 확인합니다.

ETF 공시는 앱이 요청한 공개 종목코드만 `/app/data/system/kind_etf_requested_codes.json`에 기록하고 PC가 다음 오전 실행 때 그 코드만 조회합니다. 하루 최대 100개를 조회하며 초과 시 다음 실행에서 순환합니다. 보유 수량·계좌·사용자 식별자는 PC 조회 파일에 포함하지 않습니다. 새 종목을 즉시 확인하려면 수동 실행에 `--etf-code 449450`처럼 코드를 추가할 수 있습니다. 첫 조회에서는 서버의 KIND 직접 요청이 403일 수 있으며, PC 동기화 이후 저장본을 사용합니다.

공모기업·상장법인·ETF 저장본은 각각 `kind_ipo_schedule.json`, `kind_corp_master.json`, `kind_etf_distributions.json`입니다. PC는 파싱과 최소 크기 검증을 마친 자료를 서버로 전송합니다. 서버 설치기는 형식·날짜·종목코드·지급 이벤트를 검사한 뒤 원자 교체합니다. 실패한 ETF 종목은 새 정상 결과로 취급하지 않고 종전 결과를 보존합니다. 앱은 기한이 지난 저장본을 공식 확인으로 쓰지 않고 기존 조회 경로와 오류 표시를 사용합니다.

서버에서 직접 확인한 결과: 고배당 목록·ETF 공시 검색·공모기업 일정·상장법인 목록 모두 HTTP 403, 다른 외부 사이트 HTTP 200. PC에서 고배당 639건, 공모기업 일정 77건, 상장법인 2,775건, ETF 시험 종목 1건의 조회·전송·설치를 확인했습니다. 앱의 새 캐시 읽기 코드는 해당 코드가 담긴 이미지가 서버에 배포된 뒤 적용됩니다.
