# EF Core migrations for every module (contexts listed in scripts/ef-contexts.txt).
#   .\scripts\migrations.ps1 add <Name>   add migration <Name> to each context whose model changed
#   .\scripts\migrations.ps1 check        fail if any context has model changes without a migration
#   .\scripts\migrations.ps1 list         list each context's migrations
# Design time builds the contexts from the API host in Development; no database is needed.
param(
    [Parameter(Mandatory)][ValidateSet('add', 'check', 'list')][string]$Command,
    [string]$Name
)

$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')

if ($Command -eq 'add' -and -not $Name) { throw 'Usage: .\scripts\migrations.ps1 add <MigrationName>' }

$hostProject = 'src/Backend/Hosts/Dekovino.Api'
$configuration = 'Debug'
$env:ASPNETCORE_ENVIRONMENT = 'Development'
$env:DOTNET_ENVIRONMENT = 'Development'

dotnet tool restore | Out-Null
dotnet build $hostProject -c $configuration -nologo -v quiet
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$contexts = Get-Content scripts/ef-contexts.txt |
    Where-Object { $_ -and -not $_.StartsWith('#') } |
    ForEach-Object { $parts = $_ -split '\s+'; [pscustomobject]@{ Context = $parts[0]; Project = $parts[1] } }

function Invoke-Ef($entry, [string[]]$arguments) {
    & dotnet ef @arguments --no-build -c $entry.Context -p $entry.Project -s $hostProject --configuration $configuration
}

$pending = @()
foreach ($entry in $contexts) {
    if ($Command -eq 'list') {
        Write-Host "== $($entry.Context)"
        Invoke-Ef $entry @('migrations', 'list', '--no-connect')
        continue
    }

    # Windows PowerShell 5.1 turns native stderr into errors under 'Stop'; capture it instead.
    $ErrorActionPreference = 'Continue'
    $output = Invoke-Ef $entry @('migrations', 'has-pending-model-changes') 2>&1 | Out-String
    $ErrorActionPreference = 'Stop'
    if ($LASTEXITCODE -eq 0) {
        Write-Host "ok       $($entry.Context)"
    } elseif ($output -match '(?i)changes have been made') {
        Write-Host "CHANGED  $($entry.Context)"
        $pending += $entry
    } else {
        Write-Host "ERROR    $($entry.Context)"
        Write-Host $output
        exit 1
    }
}

if ($Command -eq 'check' -and $pending.Count -gt 0) {
    Write-Host ''
    Write-Host 'The model changed without a migration. Run: .\scripts\migrations.ps1 add <Name>'
    exit 1
}

if ($Command -eq 'add') {
    if ($pending.Count -eq 0) { Write-Host 'No model changes; nothing to add.'; exit 0 }
    foreach ($entry in $pending) {
        Write-Host "== Adding $Name to $($entry.Context)"
        Invoke-Ef $entry @('migrations', 'add', $Name, '-o', 'Persistence/Migrations')
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
}
