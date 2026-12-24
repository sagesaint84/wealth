# 자동 갱신 통합 계획

## 현재 상태

- 작업 브랜치 main, HEAD `02b90e6`. 확인 시 origin/main도 동일했다.
- 공통 화면 갱신, NH·한국투자 실현손익, 토스 WTS 확인 연결과 예약 수집 변경이 작업 트리에 있다.
- 사용자 실행 결과 관련 합성 테스트 16건 통과. 실제 증권사 연동과 운영 서버 검증은 미완료다.
- NH·한국투자 배당·이자 자동 저장과 키움·KB 수집은 미연결이다. 이번 통합 범위에 완료로 표시하지 않는다.

## 통합 진행

1. 변경 검토 완료. 계좌 귀속·중복 검사와 WTS 확인 연결을 검토했다. `ledger-artifacts/`와 환경 파일은 제외한다.
2. 변경 범위 검사 완료. Python AST 12개, JS 구문 8개, diff 검사와 pytest 18건이 통과했다. 가격 갱신 테스트는 공통 모듈을 로드하도록 수정했다.
3. 문서 상태 정리 완료. 실제 증권사 및 운영 검증은 남아 있다.
4. 커밋 `71237aa`를 푸시하고 PR #531을 생성했다.
5. PR #531은 충돌 없이 병합했다. 별도 CI 체크는 보고되지 않았다. 병합 SHA는 `0c660908ba45c1d6fd78b4d708ec79d8a852e5e4`이며 해당 작업 브랜치를 정리했다.
6. 병합 SHA와 검증 결과를 기록했다. 운영 업데이트와 실제 계좌 확인은 사용자가 진행한다.

## 변경 범위 검사 명령

```powershell
Set-Location 'C:\Users\USER\Desktop\wealth'
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
python -m pytest -q tests/test_financial_collection_contract.py tests/test_broker_sync_collection_routing.py tests/test_toss_wts_auto_import.py --tb=short
python -m pytest -q tests/test_price_refresh_stock_snapshot.py --tb=short
git diff --check
```

가격 갱신 합성 브라우저 검사까지 통과했다. 운영 계좌의 실제 수집은 검증하지 않았다.
