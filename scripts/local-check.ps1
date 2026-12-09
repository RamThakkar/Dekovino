# Builds the backend, starts the API locally, runs the automated API tests (the same
# cases as CI, tests/Api), then the frontend unit tests and the admin app's browser QA
# against that API, and scans the API log for errors. Stops the API when done.
# Reports: artifacts\api-tests\index.html, artifacts\frontend-tests\index.html and
# artifacts\e2e\report\index.html.
#
#   .\scripts\local-check.ps1                  use the current local database
#   .\scripts\local-check.ps1 -ResetDatabase   drop the database and local files first (recommended:
#                                              the tests expect fresh sample data)
#   .\scripts\local-check.ps1 -ResetDatabase -OpenReport   also open the reports in the browser
#   .\scripts\local-check.ps1 -SkipFrontend    backend and API tests only
#
# Needs: .NET 10 SDK, Python 3 (py or python), Node.js 22+ and pnpm (unless -SkipFrontend), the
# connection string in user secrets (see docs/guides/getting-started.md). The API listens on
# http://localhost:<Port> during the check; the admin app's browser QA uses port 6173.
param([switch]$ResetDatabase, [switch]$OpenReport, [switch]$SkipFrontend, [int]$Port = 5080)

$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$root = Get-Location
$apiProject = 'src/Backend/Hosts/Dekovino.Api'
$apiDir = Join-Path $root $apiProject
$log = Join-Path $root 'api.log'
$errLog = Join-Path $root 'api.err.log'
$reportDir = Join-Path $root 'artifacts/api-tests'
$unitReport = Join-Path $root 'artifacts/frontend-tests/index.html'
$e2eReport = Join-Path $root 'artifacts/e2e/report/index.html'
$frontendDir = Join-Path $root 'src/Frontend'

function Step($text) { Write-Host ""; Write-Host "== $text ==" -ForegroundColor Cyan }
function Fail($text) { Write-Host $text -ForegroundColor Red; exit 1 }

$python = Get-Command py -ErrorAction SilentlyContinue
if (-not $python) { $python = Get-Command python -ErrorAction SilentlyContinue }
if (-not $python) { Fail 'Python 3 is needed for the API tests: winget install Python.Python.3.12 (then open a new PowerShell).' }
if (-not $SkipFrontend -and -not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
    Fail 'pnpm is needed for the frontend checks: npm install -g pnpm@9 (or run with -SkipFrontend).'
}

Step 'Building the backend'
dotnet build Dekovino.sln -c Debug -nologo -v quiet
if ($LASTEXITCODE -ne 0) { Fail 'The build failed (errors above).' }

# Settings for this run only; restored at the end.
$saved = @{}
$runEnv = @{
    'ASPNETCORE_ENVIRONMENT' = 'Development'
    'DOTNET_ENVIRONMENT' = 'Development'
    'ASPNETCORE_URLS' = "http://localhost:$Port"
    'Storage__Disk__BaseUrl' = "http://localhost:$Port"
    'Logging__LogLevel__Default' = 'Information'
    # For the browser QA: where the API is, and its log (browser errors must reach it).
    'E2E_API_URL' = "http://localhost:$Port"
    'E2E_API_LOG' = $log
}
foreach ($key in $runEnv.Keys) {
    $saved[$key] = [Environment]::GetEnvironmentVariable($key)
    [Environment]::SetEnvironmentVariable($key, $runEnv[$key])
}

$api = $null
try {
    if ($ResetDatabase) {
        Step 'Resetting the local database and files'
        dotnet tool restore | Out-Null
        dotnet ef database drop --force --no-build -c ServiceabilityDbContext `
            -p src/Backend/Modules/Serviceability/Dekovino.Serviceability.Infrastructure -s $apiProject
        if ($LASTEXITCODE -ne 0) { Fail 'Could not drop the database. Stop any running API and close pgAdmin or psql sessions using it, then try again.' }
        Remove-Item -Recurse -Force (Join-Path $apiDir '.local-storage') -ErrorAction SilentlyContinue
    }

    Step "Starting the API on http://localhost:$Port"
    $dll = Join-Path $apiDir 'bin/Debug/net10.0/Dekovino.Api.dll'
    $api = Start-Process dotnet -ArgumentList "`"$dll`"" -WorkingDirectory $apiDir -NoNewWindow -PassThru `
        -RedirectStandardOutput $log -RedirectStandardError $errLog

    $up = $false
    for ($i = 0; $i -lt 120; $i++) {
        if ($api.HasExited) { break }
        try {
            $r = Invoke-WebRequest "http://localhost:$Port/health/live" -UseBasicParsing -TimeoutSec 3
            if ($r.StatusCode -eq 200) { $up = $true; break }
        } catch { Start-Sleep -Seconds 2 }
    }
    if (-not $up) {
        Get-Content $log -Tail 60
        Get-Content $errLog -Tail 30
        Fail 'The API did not start (log above, full log in api.log).'
    }

    Select-String -Path $log -Pattern 'migrations applied|Sample data (loaded|skipped|failed)|Notification delivery started' | ForEach-Object { $_.Line }
    if (Select-String -Path $log -Pattern 'Sample data skipped' -Quiet) {
        Write-Host 'Note: sample data was already there, so some checks may fail. Run with -ResetDatabase for a clean check.' -ForegroundColor Yellow
    }

    Step 'Running the API tests'
    & $python.Source tests/Api/run_api_tests.py "http://localhost:$Port" --out $reportDir --quiet
    $tests = $LASTEXITCODE
    $reports = @(Join-Path $reportDir 'index.html')

    $frontend = 0
    if (-not $SkipFrontend) {
        Push-Location $frontendDir
        try {
            Step 'Installing the frontend (fast when nothing changed)'
            pnpm install --frozen-lockfile
            if ($LASTEXITCODE -ne 0) { Fail 'pnpm install failed (above).' }

            Step 'Running the frontend unit tests'
            pnpm test
            if ($LASTEXITCODE -ne 0) { $frontend = 1 }

            Step 'Running the admin app browser QA against the API'
            pnpm --filter @dekovino/e2e exec playwright install chromium
            pnpm e2e
            if ($LASTEXITCODE -ne 0) { $frontend = 1 }
        } finally {
            Pop-Location
        }
        $reports += $unitReport, $e2eReport
    }
    if ($OpenReport) { $reports | Where-Object { Test-Path $_ } | ForEach-Object { Start-Process $_ } }

    Step 'Checking the API log for errors'
    # The browser QA sends errors on purpose (marked e2e-probe) to prove they reach this log.
    $errors = Select-String -Path $log -Pattern '^\S*(fail|crit):|Unhandled exception' -Context 0, 1 |
        Where-Object { ($_.Line + ' ' + ($_.Context.PostContext -join ' ')) -notmatch 'e2e-probe' }
    if ($errors) { $errors | ForEach-Object { $_.Line } } else { Write-Host 'No errors logged.' }

    Write-Host ""
    if ($tests -eq 0 -and $frontend -eq 0 -and -not $errors) {
        if ($SkipFrontend) {
            Write-Host 'Everything is fine: build, startup, migrations, sample data and the API tests all passed.' -ForegroundColor Green
        } else {
            Write-Host 'Everything is fine: build, startup, sample data, the API tests, the frontend unit tests and the admin app browser QA all passed.' -ForegroundColor Green
        }
        $reports | ForEach-Object { Write-Host "Report: $_" }
    } else {
        $reports | ForEach-Object { Write-Host "Report: $_" }
        Fail 'Some checks failed (above). Full API log: api.log'
    }
} finally {
    if ($api -and -not $api.HasExited) { Stop-Process -Id $api.Id -Force -ErrorAction SilentlyContinue }
    foreach ($key in $saved.Keys) { [Environment]::SetEnvironmentVariable($key, $saved[$key]) }
}
