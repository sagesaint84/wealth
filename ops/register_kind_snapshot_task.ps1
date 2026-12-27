param(
    [string]$Python = 'C:\Users\USER\Desktop\wealth\.venv\Scripts\python.exe',
    [string]$StockMaster = 'C:\Users\USER\Desktop\wealth\data\stock_master_cache.json'
)

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$script = Join-Path $repo 'scripts\sync_kind_snapshot_to_oracle.py'
if (-not (Test-Path -LiteralPath $Python) -or -not (Test-Path -LiteralPath $StockMaster)) {
    throw 'Python environment or stock master is missing'
}
$action = New-ScheduledTaskAction -Execute $Python -Argument ('"{0}" --stock-master "{1}" --phase morning' -f $script, $StockMaster) -WorkingDirectory $repo
$trigger = New-ScheduledTaskTrigger -Daily -At '07:10'
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
$user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName 'Wealth KIND Snapshot Sync' -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
$afternoon = New-ScheduledTaskAction -Execute $Python -Argument ('"{0}" --stock-master "{1}" --phase afternoon' -f $script, $StockMaster) -WorkingDirectory $repo
$lateTrigger = New-ScheduledTaskTrigger -Daily -At '16:10'
Register-ScheduledTask -TaskName 'Wealth KIND IPO Afternoon Sync' -Action $afternoon -Trigger $lateTrigger -Settings $settings -Principal $principal -Force | Out-Null
Get-ScheduledTask -TaskName 'Wealth KIND Snapshot Sync','Wealth KIND IPO Afternoon Sync' | Select-Object TaskName, State
