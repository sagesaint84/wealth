Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

Set-Location $PSScriptRoot
$env:PYTHONPATH = '.;tests'
$env:WEALTH_ENV = 'test'
$env:PYTHONIOENCODING = 'utf-8'

# M190–M195, 노란우산 연도 입력, 계좌 리밸런싱 변경에 직접 연결된 검사.
$testFiles = @(
    'tests/test_national_pension_history.py'
    'tests/test_national_pension_history_chrome.py'
    'tests/test_yellow_year_input_chrome.py'
    'tests/test_account_rebalancing.py'
    'tests/test_rebalancing_chrome.py'
)

python -m pytest -q @testFiles --maxfail=1 --tb=short -rs
exit $LASTEXITCODE
