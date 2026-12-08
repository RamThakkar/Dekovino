# One-command local setup for Dekovino on Windows (PowerShell 5.1 or 7+).
#   .\scripts\setup.ps1                 check tools, start SQL Server + Redis in Docker, restore, install
#   .\scripts\setup.ps1 -NoData -ConnectionString "Server=localhost;Database=Dekovino;Trusted_Connection=True;TrustServerCertificate=True;"
#                                       use your own SQL Server instead of Docker (no Docker needed)
# The connection string is stored in user secrets (never in Git). Redis is optional.
# If PowerShell blocks the script, run once:  Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
param([switch]$NoData, [string]$ConnectionString)

$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')

$script:failed = $false
function Test-Tool($name, $command, $hint) {
    if (Get-Command $command -ErrorAction SilentlyContinue) {
        Write-Host "ok       $name"
    } else {
        Write-Host "MISSING  $name  ->  $hint"
        $script:failed = $true
    }
}
function Invoke-Step($label, [scriptblock]$block) {
    Write-Host "== $label =="
    & $block
    if ($LASTEXITCODE -ne 0) { throw "Step failed: $label (exit code $LASTEXITCODE)" }
}

Write-Host "== Checking tools =="
Test-Tool '.NET SDK' 'dotnet' 'install the .NET 10 SDK from https://dotnet.microsoft.com/download (version pinned in global.json)'
Test-Tool 'Node.js'  'node'   'install Node 22 (see .nvmrc), e.g. from https://nodejs.org or with fnm / nvm-windows'
if (-not $NoData) {
    Test-Tool 'Docker' 'docker' 'install Docker Desktop and start it (or re-run with -NoData -ConnectionString "..." to use your own SQL Server)'
}
Test-Tool 'git'      'git'    'install Git for Windows'

if (Get-Command dotnet -ErrorAction SilentlyContinue) {
    $want = ((Get-Content global.json -Raw | ConvertFrom-Json).sdk.version -split '\.')[0]
    $have = ((& dotnet --version) -split '\.')[0]
    if ($have -ne $want) {
        Write-Host "WRONG    .NET SDK major $have found, global.json needs $want"
        $script:failed = $true
    }
}
if (Get-Command node -ErrorAction SilentlyContinue) {
    $major = [int](((& node --version) -replace '^v', '') -split '\.')[0]
    if ($major -lt 22) {
        Write-Host "WRONG    Node $major found, need 22+"
        $script:failed = $true
    }
}
if ($script:failed) {
    Write-Host ""
    Write-Host "Fix the items above and run this script again."
    exit 1
}

if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
    Write-Host "== Enabling pnpm through corepack =="
    & corepack enable
    if ($LASTEXITCODE -ne 0) {
        Write-Host "corepack could not enable pnpm. Open PowerShell as Administrator and run:  corepack enable"
        Write-Host "Or install pnpm another way:  npm install -g pnpm@9"
        exit 1
    }
}

if (-not $NoData) {
    Invoke-Step 'Starting SQL Server and Redis (Docker)' {
        docker compose -f deploy/local/docker-compose.yml up -d --wait sqlserver redis
    }
}

$api = 'src/Backend/Hosts/Dekovino.Api'
if ($ConnectionString) {
    Invoke-Step 'Saving the connection string in user secrets' {
        dotnet user-secrets set 'ConnectionStrings:Default' $ConnectionString --project $api | Out-Null
    }
} elseif ($NoData) {
    $saved = (& dotnet user-secrets list --project $api 2>$null) -match '^ConnectionStrings:Default'
    if (-not $saved) {
        Write-Host ""
        Write-Host "No connection string set. Point the API at your SQL Server with:"
        Write-Host "  dotnet user-secrets set ""ConnectionStrings:Default"" ""Server=localhost;Database=Dekovino;Trusted_Connection=True;TrustServerCertificate=True;"" --project $api"
        Write-Host ""
    }
}

Write-Host "== Trusting the local HTTPS dev certificate =="
& dotnet dev-certs https --trust
if ($LASTEXITCODE -ne 0) {
    Write-Host "Could not trust the dev certificate automatically; the browser may warn on https://localhost:7443."
}

Invoke-Step 'Restoring the backend'  { dotnet restore Dekovino.sln }
Invoke-Step 'Restoring dotnet tools (dotnet-ef)' { dotnet tool restore }
Invoke-Step 'Building the backend'   { dotnet build Dekovino.sln -c Debug --no-restore }

Push-Location src/Frontend
try {
    Invoke-Step 'Installing frontend dependencies' { pnpm install }
} finally {
    Pop-Location
}

Write-Host @'

Setup finished.

  Backend   dotnet run --project src/Backend/Hosts/Dekovino.Api --launch-profile https
            Swagger: https://localhost:7443/swagger
            First run creates the local database and the admin user
            (admin@dekovino.local / ChangeMe!Dev12345, development only).

  Frontend  cd src\Frontend; pnpm dev          (all four apps, ports 5173, 5174, 5176 and 5177)

Details: docs/guides/getting-started.md
'@
