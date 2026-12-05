<#
.SYNOPSIS
  Runs a k6 load test against the LocalStaging server and writes an HTML report.

.EXAMPLE
  .\tests\Load\run-load-test.ps1 -Scenario storefront -Users 100 -Duration 5m
  Shoppers browsing the store. For capacity numbers, deploy with -LoadTestMode first,
  otherwise the API's per-address limit (300 requests a minute) is what you measure.

.EXAMPLE
  .\tests\Load\run-load-test.ps1 -Scenario abuse
  Checks the flood and password-guessing protection (deploy WITHOUT -LoadTestMode).

Scenarios: storefront (signed-out shoppers), admin (staff screens), abuse (DDoS/brute force).
Reports: artifacts\load-tests\<scenario>-<time>.html (open in a browser) and .json.
Needs k6:  winget install k6 --source winget
#>
[CmdletBinding()]
param(
    [ValidateSet('storefront', 'admin', 'abuse')][string]$Scenario = 'storefront',
    [int]$Users = 50,
    [string]$Duration = '2m',
    [int]$P95Ms = 800,
    [string]$BaseUrl,
    [string]$AdminPassword,
    [string]$InstallRoot = 'C:\DekovinoStaging'
)

$ErrorActionPreference = 'Stop'
$k6 = Get-Command k6 -ErrorAction SilentlyContinue
if (-not $k6) { Write-Host 'k6 is not installed:  winget install k6 --source winget  (then open a new PowerShell)' -ForegroundColor Red; exit 1 }

$config = Join-Path $InstallRoot 'config'
if (-not $BaseUrl -and (Test-Path (Join-Path $config 'staging.json'))) {
    $BaseUrl = (Get-Content (Join-Path $config 'staging.json') -Raw | ConvertFrom-Json).SiteAddress
}
if (-not $BaseUrl) { $BaseUrl = 'https://localhost' }
if ($Scenario -eq 'admin' -and -not $AdminPassword) {
    try { $AdminPassword = (Get-Content (Join-Path $config 'secrets.json') -Raw | ConvertFrom-Json).AdminPassword }
    catch { Write-Host 'Run as administrator (to read the admin password) or pass -AdminPassword.' -ForegroundColor Red; exit 1 }
}

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$out = Join-Path $repo 'artifacts\load-tests'
New-Item -ItemType Directory -Force -Path $out | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmm'
$report = Join-Path $out "$Scenario-$stamp.html"

$env:BASE_URL = $BaseUrl
$env:USERS = "$Users"
$env:DURATION = $Duration
$env:P95_MS = "$P95Ms"
$env:ADMIN_PASSWORD = $AdminPassword
$env:K6_WEB_DASHBOARD = 'true'
$env:K6_WEB_DASHBOARD_EXPORT = $report
try {
    Write-Host "Running '$Scenario' against $BaseUrl ($Users users, $Duration). Live dashboard: http://localhost:5665"
    & $k6.Source run --summary-export (Join-Path $out "$Scenario-$stamp.json") (Join-Path $PSScriptRoot "$Scenario.js")
    $result = $LASTEXITCODE
} finally {
    foreach ($name in 'BASE_URL', 'USERS', 'DURATION', 'P95_MS', 'ADMIN_PASSWORD', 'K6_WEB_DASHBOARD', 'K6_WEB_DASHBOARD_EXPORT') {
        Remove-Item "Env:$name" -ErrorAction SilentlyContinue
    }
}

Write-Host ''
if ($result -eq 0) { Write-Host "Passed: every target was met. Report: $report" -ForegroundColor Green }
else { Write-Host "Some targets were missed (k6 exit code $result, above). Report: $report" -ForegroundColor Red }
if (Test-Path $report) { Start-Process $report }
exit $result
