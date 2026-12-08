<#
.SYNOPSIS
  Deploys the whole Dekovino platform on this Windows machine (LocalStaging) and starts it.

.DESCRIPTION
  One file, run again for every update. It:
    1. checks the tools (see docs/guides/windows-staging.md for the one-time installs);
    2. gets the latest code (git pull, when the working copy is clean);
    3. builds the API, the Worker and the web apps;
    4. creates the PostgreSQL databases and the app's own database login;
    5. installs or updates three Windows services: DekovinoApi, DekovinoWorker and
       DekovinoWeb (Caddy, HTTPS), which start with Windows and restart if they stop;
    6. starts everything and checks it answers.
  The first run creates the secrets (signing key, admin, sample and database passwords) in
  <InstallRoot>\config\secrets.json and shows them. Later runs reuse them. It also asks once
  for the password of PostgreSQL's "postgres" account (set when PostgreSQL was installed),
  or takes it from -PostgresPassword, and keeps it in the same file.

.EXAMPLE
  .\deploy\windows\deploy-staging.ps1
  First run, then every update. Asks for administrator rights.

.EXAMPLE
  .\deploy\windows\deploy-staging.ps1 -SiteAddress https://192.168.1.20
  Serve on this address (saved for later runs). Default: https://<computer name>.
  Add a port when 443 is taken by another program: https://192.168.1.20:8443

.EXAMPLE
  .\deploy\windows\deploy-staging.ps1 -PostgresPassword 'the-postgres-password'
  First run without being asked for PostgreSQL's password.

.EXAMPLE
  .\deploy\windows\deploy-staging.ps1 -LoadTestMode -SkipBuild
  Restart without rate limits for this machine's own addresses, for a capacity test
  (tests\Load\run-load-test.ps1). Run again without -LoadTestMode afterwards.
#>
[CmdletBinding()]
param(
    [string]$SiteAddress,
    [string]$PostgresHost,
    [int]$PostgresPort,
    [string]$PostgresPassword,
    [string]$InstallRoot = 'C:\DekovinoStaging',
    [switch]$SkipBuild,
    [switch]$NoPull,
    [switch]$LoadTestMode,
    [switch]$NoFirewall
)

$ErrorActionPreference = 'Stop'
if ($InstallRoot -match '\s') { Write-Host 'InstallRoot must not contain spaces.' -ForegroundColor Red; exit 1 }

# ---- Administrator rights and Windows PowerShell 5.1 ----
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin -or $PSVersionTable.PSEdition -ne 'Desktop') {
    $forward = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-NoExit', '-File', "`"$PSCommandPath`"")
    foreach ($entry in $PSBoundParameters.GetEnumerator()) {
        if ($entry.Value -is [switch]) { if ($entry.Value) { $forward += "-$($entry.Key)" } }
        else { $forward += "-$($entry.Key)"; $forward += "`"$($entry.Value)`"" }
    }
    Write-Host 'Opening an administrator PowerShell window to deploy...'
    Start-Process powershell.exe -Verb RunAs -ArgumentList $forward
    return
}

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$frontend = Join-Path $repo 'src\Frontend'
$paths = @{
    App      = Join-Path $InstallRoot 'app'
    Build    = Join-Path $InstallRoot 'build'
    Data     = Join-Path $InstallRoot 'data'
    Files    = Join-Path $InstallRoot 'data\files'
    Logs     = Join-Path $InstallRoot 'logs'
    Config   = Join-Path $InstallRoot 'config'
}
$settingsFile = Join-Path $paths.Config 'staging.json'
$secretsFile = Join-Path $paths.Config 'secrets.json'
$apiUrl = 'http://127.0.0.1:5080'
$workerUrl = 'http://127.0.0.1:5081'
$services = [ordered]@{
    DekovinoApi    = @{ Folder = 'api'; Dll = 'Dekovino.Api.dll'; Url = $apiUrl; Account = 'NT SERVICE\DekovinoApi' }
    DekovinoWorker = @{ Folder = 'worker'; Dll = 'Dekovino.Worker.dll'; Url = $workerUrl; Account = 'NT SERVICE\DekovinoWorker' }
}

function Step([string]$text) { Write-Host ''; Write-Host "== $text ==" -ForegroundColor Cyan }
function Fail([string]$text) { Write-Host ''; Write-Host $text -ForegroundColor Red; exit 1 }
function Invoke-Native([string]$what, [scriptblock]$command) {
    & $command
    if ($LASTEXITCODE -ne 0) { Fail "$what failed (exit code $LASTEXITCODE, output above)." }
}
function Find-Tool([string]$name, [string]$install) {
    $tool = Get-Command $name -ErrorAction SilentlyContinue
    if (-not $tool) { Fail "$name is not installed. Install it with:  $install   then open a new PowerShell and run this again." }
    return $tool.Source
}
function New-Secret([int]$length) {
    # Letters, digits and a symbol from each class, so it meets the password policy.
    $sets = 'ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!#%*+-=?@'
    $bytes = New-Object byte[] $length
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $chars = for ($i = 0; $i -lt $length; $i++) { $set = $sets[$i % 4]; $set[$bytes[$i] % $set.Length] }
    return -join $chars
}
function Read-Json([string]$file) {
    if (Test-Path $file) { return Get-Content $file -Raw | ConvertFrom-Json }
    return [pscustomobject]@{}
}
function Write-Json($value, [string]$file) {
    $value | ConvertTo-Json -Depth 30 | Set-Content -Path $file -Encoding UTF8
}
function Set-Setting($node, [string]$path, $value) {
    # Sets "A:B:C" in a JSON object, creating sections as needed (the .NET config path syntax).
    $parts = $path.Split(':')
    for ($i = 0; $i -lt $parts.Length - 1; $i++) {
        if (-not ($node.PSObject.Properties.Name -contains $parts[$i])) {
            $node | Add-Member -NotePropertyName $parts[$i] -NotePropertyValue ([pscustomobject]@{})
        }
        $node = $node.($parts[$i])
    }
    $leaf = $parts[-1]
    if ($node.PSObject.Properties.Name -contains $leaf) { $node.$leaf = $value }
    else { $node | Add-Member -NotePropertyName $leaf -NotePropertyValue $value }
}
function Set-Access([string]$path, [string[]]$grants, [switch]$Private) {
    # Private: only Administrators and SYSTEM (plus the grants), nothing inherited.
    if ($Private) { Invoke-Native "Securing $path" { icacls $path /inheritance:r /grant:r '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' | Out-Null } }
    foreach ($grant in $grants) { Invoke-Native "Granting $grant on $path" { icacls $path /grant $grant | Out-Null } }
}
function Wait-Http([string]$url, [int]$seconds, [string]$name) {
    $deadline = (Get-Date).AddSeconds($seconds)
    while ((Get-Date) -lt $deadline) {
        try {
            $r = Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 10
            if ($r.StatusCode -eq 200) { return $true }
        } catch { Start-Sleep -Seconds 3 }
    }
    Write-Host "$name did not answer at $url within $seconds seconds." -ForegroundColor Red
    return $false
}
function Stop-DekovinoService([string]$name) {
    # A stop that takes longer than a minute is ended, so a deploy never hangs.
    $service = Get-Service $name -ErrorAction SilentlyContinue
    if (-not $service -or $service.Status -eq 'Stopped') { return }
    sc.exe stop $name | Out-Null
    try { $service.WaitForStatus('Stopped', [TimeSpan]::FromSeconds(60)) }
    catch {
        Write-Host "$name did not stop within a minute; ending it." -ForegroundColor Yellow
        $processId = (Get-CimInstance Win32_Service -Filter "Name='$name'").ProcessId
        if ($processId) { taskkill /PID $processId /T /F | Out-Null }
        $service.WaitForStatus('Stopped', [TimeSpan]::FromSeconds(30))
    }
    $global:LASTEXITCODE = 0
}
function Invoke-Psql([string]$sql) {
    # Runs one statement as PostgreSQL's "postgres" account; returns the first value, if any.
    $env:PGPASSWORD = $secrets.PostgresPassword
    try {
        $out = & $psql -h $settings.PostgresHost -p $settings.PostgresPort -U postgres -d postgres -v ON_ERROR_STOP=1 -tAc $sql 2>&1
        if ($LASTEXITCODE -ne 0) { throw ($out -join ' ') }
        return ($out | Select-Object -First 1)
    } finally { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue; $global:LASTEXITCODE = 0 }
}
function Find-Psql {
    $tool = Get-Command psql -ErrorAction SilentlyContinue
    if ($tool) { return $tool.Source }
    $installed = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1
    if ($installed) { return $installed.FullName }
    Fail 'PostgreSQL is not installed. Install it with:  choco install postgresql17 -y --params "/Password:<choose one>"   (see docs/guides/windows-staging.md)'
}

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

# ---- 1. Tools ----
Step 'Checking the tools'
$dotnet = Find-Tool 'dotnet' 'winget install Microsoft.DotNet.SDK.10'
if (-not ((& $dotnet --list-sdks) -match '^10\.')) { Fail 'The .NET 10 SDK is missing:  winget install Microsoft.DotNet.SDK.10' }
$node = Find-Tool 'node' 'winget install OpenJS.NodeJS.LTS'
if ([int]((& $node --version).TrimStart('v').Split('.')[0]) -lt 22) { Fail 'Node.js 22 or newer is needed:  winget install OpenJS.NodeJS.LTS' }
$null = Find-Tool 'pnpm' 'npm install -g pnpm@9'
$caddy = Find-Tool 'caddy' 'winget install CaddyServer.Caddy'
$nssm = Find-Tool 'nssm' 'choco install nssm -y  (Chocolatey; winget fails when nssm.cc is down, see docs/guides/windows-staging.md)'
$psql = Find-Psql
Write-Host 'dotnet, node, pnpm, caddy, nssm and PostgreSQL found.'

# ---- 2. Settings (saved, so later runs need no parameters) and secrets (created once) ----
Step 'Settings'
foreach ($folder in $paths.Values) { New-Item -ItemType Directory -Force -Path $folder | Out-Null }
Set-Access $InstallRoot @('*S-1-5-32-545:(OI)(CI)RX') -Private   # Users may read and run, not change
Set-Access $paths.Config @() -Private

$settings = Read-Json $settingsFile
if ($SiteAddress) { Set-Setting $settings 'SiteAddress' $SiteAddress.TrimEnd('/') }
if ($PostgresHost) { Set-Setting $settings 'PostgresHost' $PostgresHost }
if ($PostgresPort) { Set-Setting $settings 'PostgresPort' $PostgresPort }
if (-not $settings.SiteAddress) { Set-Setting $settings 'SiteAddress' ("https://" + $env:COMPUTERNAME.ToLowerInvariant()) }
if (-not $settings.PostgresHost) { Set-Setting $settings 'PostgresHost' 'localhost' }
if (-not $settings.PostgresPort) { Set-Setting $settings 'PostgresPort' 5432 }
if ($settings.SiteAddress -notmatch '^https://[^/:]+(:\d+)?$') { Fail "SiteAddress must look like https://name-or-ip, optionally with :port (got $($settings.SiteAddress))." }
$httpsPort = ([Uri]$settings.SiteAddress).Port
Write-Json $settings $settingsFile

$secrets = Read-Json $secretsFile
$firstRun = -not $secrets.JwtSigningKey
foreach ($name in 'JwtSigningKey', 'AdminPassword', 'SamplePassword', 'PaymentSecret', 'DatabasePassword') {
    if (-not $secrets.$name) { Set-Setting $secrets $name (New-Secret $(if ($name -eq 'JwtSigningKey') { 64 } else { 20 })) }
}
if ($PostgresPassword) { Set-Setting $secrets 'PostgresPassword' $PostgresPassword }
if (-not $secrets.PostgresPassword) {
    $typed = Read-Host 'Password of the PostgreSQL "postgres" account (chosen when PostgreSQL was installed)' -AsSecureString
    Set-Setting $secrets 'PostgresPassword' ([Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($typed)))
}
Write-Json $secrets $secretsFile
Write-Host "Site: $($settings.SiteAddress)   PostgreSQL: $($settings.PostgresHost):$($settings.PostgresPort)   Folder: $InstallRoot"
$database = { param($name) "Host=$($settings.PostgresHost);Port=$($settings.PostgresPort);Database=$name;Username=dekovino;Password=$($secrets.DatabasePassword);" }

# ---- 3. Latest code ----
if (-not $NoPull -and -not $SkipBuild -and (Get-Command git -ErrorAction SilentlyContinue)) {
    Step 'Getting the latest code'
    Push-Location $repo
    try {
        if (git status --porcelain) { Write-Host 'Local changes found: deploying them as they are (no pull).' -ForegroundColor Yellow }
        else { Invoke-Native 'git pull' { git pull --ff-only } }
        $release = (git rev-parse --short HEAD)
    } finally { Pop-Location }
}
if (-not $release) { $release = 'local-' + (Get-Date -Format 'yyyyMMdd-HHmm') }

# ---- 4. Build ----
if (-not $SkipBuild) {
    Step 'Building the API and the Worker'
    foreach ($name in $services.Keys) {
        $s = $services[$name]
        $project = Join-Path $repo "src\Backend\Hosts\$($s.Dll -replace '\.dll$', '')"
        $out = Join-Path $paths.Build $s.Folder
        if (Test-Path $out) { Remove-Item -Recurse -Force $out }
        Invoke-Native "Publishing $name" { & $dotnet publish $project -c Release -o $out --nologo -v quiet }
    }

    Step 'Building the web apps'
    Push-Location $frontend
    try {
        Invoke-Native 'pnpm install' { pnpm install --frozen-lockfile }
        $env:VITE_RELEASE = $release
        Invoke-Native 'Building the web apps' { pnpm build:demo }
    } finally { Remove-Item Env:VITE_RELEASE -ErrorAction SilentlyContinue; Pop-Location }
    $siteBuild = Join-Path $paths.Build 'site'
    if (Test-Path $siteBuild) { Remove-Item -Recurse -Force $siteBuild }
    Copy-Item -Recurse (Join-Path $frontend 'dist-demo') $siteBuild
} elseif (-not (Test-Path (Join-Path $paths.Build 'api'))) {
    Fail '-SkipBuild needs an earlier build; run once without it.'
}

# ---- 5. Services ----
Step 'Installing the services'
function Install-DekovinoService([string]$name, [string]$program, [string]$arguments, [string]$folder, [string[]]$environment, [string]$account, [string]$log) {
    if (-not (Get-Service $name -ErrorAction SilentlyContinue)) { Invoke-Native "Creating $name" { & $nssm install $name $program | Out-Null } }
    $values = [ordered]@{
        Application = $program; AppParameters = $arguments; AppDirectory = $folder
        DisplayName = "Dekovino $($name -replace '^Dekovino', '')"; Start = 'SERVICE_AUTO_START'
        # A new log file at each start (the old one is kept with its date). No rotation while
        # running: with it, NSSM 2.24 hangs in "stopping" after the program has exited.
        AppStdout = $log; AppStderr = $log; AppRotateFiles = '1'; AppRotateOnline = '0'; AppRotateBytes = '0'
        AppStopMethodConsole = '20000'; AppExit = @('Default', 'Restart'); AppRestartDelay = '5000'
    }
    foreach ($key in $values.Keys) { Invoke-Native "Configuring $name ($key)" { & $nssm set $name $key $values[$key] | Out-Null } }
    Invoke-Native "Configuring $name (environment)" { & $nssm set $name AppEnvironmentExtra $environment | Out-Null }
    $obj = if ($account) { $account } else { 'LocalSystem' }
    Invoke-Native "Setting the account of $name" { sc.exe config $name obj= $obj | Out-Null }
}

$appEnvironment = @('ASPNETCORE_ENVIRONMENT=LocalStaging', 'DOTNET_ENVIRONMENT=LocalStaging', 'DOTNET_NOLOGO=1')
foreach ($name in $services.Keys) {
    $s = $services[$name]
    $folder = Join-Path $paths.App $s.Folder
    New-Item -ItemType Directory -Force -Path $folder | Out-Null
    Install-DekovinoService $name $dotnet (Join-Path $folder $s.Dll) $folder ($appEnvironment + "ASPNETCORE_URLS=$($s.Url)") $s.Account (Join-Path $paths.Logs "$($s.Folder).log")
}
$slash = { param($p) $p.Replace('\', '/') }
Install-DekovinoService 'DekovinoWeb' $caddy "run --config $(Join-Path $paths.Config 'Caddyfile') --adapter caddyfile" $paths.Config @(
    "DEKOVINO_SITE_ADDRESS=$($settings.SiteAddress)",
    "DEKOVINO_SITE_ROOT=$(& $slash (Join-Path $paths.App 'site'))",
    "DEKOVINO_LOGS=$(& $slash $paths.Logs)",
    "XDG_DATA_HOME=$(& $slash (Join-Path $paths.Config 'caddy'))",
    "XDG_CONFIG_HOME=$(& $slash (Join-Path $paths.Config 'caddy'))"
) $null (Join-Path $paths.Logs 'web.log')

# Keep the 10 newest earlier log files of each service.
foreach ($prefix in 'api', 'worker', 'web') {
    Get-ChildItem $paths.Logs -Filter "$prefix-*.log" | Sort-Object LastWriteTime -Descending | Select-Object -Skip 10 | Remove-Item -Force
}

# The services may read their programs, and write their logs and the uploaded files; nothing else.
foreach ($s in $services.Values) {
    Set-Access $paths.App @("$($s.Account):(OI)(CI)RX")
    Set-Access $paths.Logs @("$($s.Account):(OI)(CI)M")
    Set-Access $paths.Data @("$($s.Account):(OI)(CI)M")
}

# ---- 6. Databases ----
Step "Preparing the databases on PostgreSQL $($settings.PostgresHost):$($settings.PostgresPort)"
try {
    # The app's own login (not the "postgres" account), owner of its two databases.
    $role = Invoke-Psql "SELECT 1 FROM pg_roles WHERE rolname = 'dekovino'"
    $verb = if ($role) { 'ALTER' } else { 'CREATE' }
    Invoke-Psql "$verb ROLE dekovino LOGIN PASSWORD '$($secrets.DatabasePassword)'" | Out-Null
    foreach ($db in 'Dekovino', 'Dekovino_Hangfire') {
        if (-not (Invoke-Psql "SELECT 1 FROM pg_database WHERE datname = '$db'")) {
            # createdb keeps the name's capitals (a plain CREATE DATABASE would lower-case it).
            $env:PGPASSWORD = $secrets.PostgresPassword
            try {
                & (Join-Path (Split-Path $psql) 'createdb.exe') -h $settings.PostgresHost -p $settings.PostgresPort -U postgres -O dekovino $db
                if ($LASTEXITCODE -ne 0) { throw "createdb $db failed (exit code $LASTEXITCODE)" }
            } finally { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue; $global:LASTEXITCODE = 0 }
        }
    }
} catch {
    Fail "Could not set up PostgreSQL at $($settings.PostgresHost):$($settings.PostgresPort): $($_.Exception.Message)`nIs PostgreSQL installed and running, and is the ""postgres"" password right? Correct it with -PostgresPassword."
}
Write-Host 'Databases Dekovino and Dekovino_Hangfire are ready for the services.'

# ---- 7. Deploy: stop, copy, configure, start ----
Step 'Deploying'
foreach ($name in @('DekovinoWeb', 'DekovinoWorker', 'DekovinoApi')) { Stop-DekovinoService $name }

foreach ($folder in 'api', 'worker', 'site') {
    robocopy (Join-Path $paths.Build $folder) (Join-Path $paths.App $folder) /MIR /R:3 /W:2 /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { Fail "Copying $folder failed (robocopy exit code $LASTEXITCODE)." }
}
$global:LASTEXITCODE = 0
Copy-Item (Join-Path $PSScriptRoot 'Caddyfile') (Join-Path $paths.Config 'Caddyfile') -Force

# Machine values and secrets go into the deployed appsettings.LocalStaging.json, readable
# only by its service and administrators.
# Load-test mode: this machine's own addresses (the site name resolves to its network IP,
# not to 127.0.0.1) are not rate limited. Everyone else still is.
$exempt = $null
if ($LoadTestMode) {
    $exempt = @('127.0.0.1/32', '::1/128')
    foreach ($ip in (Get-NetIPAddress -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notmatch '^(127\.|::1$|fe80:)' })) {
        $exempt += $ip.IPAddress.Split('%')[0] + $(if ($ip.AddressFamily -eq 'IPv6') { '/128' } else { '/32' })
    }
}
$machine = @{
    api    = [ordered]@{
        'ConnectionStrings:Default'        = & $database 'Dekovino'
        'Jwt:SigningKey'                   = $secrets.JwtSigningKey
        'IdentityTokens:SeedAdminPassword' = $secrets.AdminPassword
        'SampleData:Password'              = $secrets.SamplePassword
        'Payments:Fake:Secret'             = $secrets.PaymentSecret
        'Storage:Disk:RootPath'            = $paths.Files
        'Storage:Disk:BaseUrl'             = $settings.SiteAddress
        'Api:RateLimit:ExemptNetworks'     = $exempt
    }
    worker = [ordered]@{
        'ConnectionStrings:Default'    = & $database 'Dekovino'
        'ConnectionStrings:HangfireDb' = & $database 'Dekovino_Hangfire'
        'Storage:Disk:RootPath'        = $paths.Files
        'Storage:Disk:BaseUrl'         = $settings.SiteAddress
    }
}
foreach ($name in $services.Keys) {
    $s = $services[$name]
    $file = Join-Path $paths.App "$($s.Folder)\appsettings.LocalStaging.json"
    $json = Read-Json $file
    foreach ($entry in $machine[$s.Folder].GetEnumerator()) { Set-Setting $json $entry.Key $entry.Value }
    Write-Json $json $file
    icacls $file /inheritance:r /grant:r '*S-1-5-32-544:F' '*S-1-5-18:F' "$($s.Account):R" | Out-Null
}

Step 'Starting'
# Another program (IIS, Skype, a second web server) may hold the HTTPS port.
try {
    $probe = New-Object System.Net.Sockets.TcpListener([Net.IPAddress]::Any, $httpsPort)
    $probe.Start(); $probe.Stop()
} catch {
    Fail "Port $httpsPort is used by another program. Stop it, or deploy with a free port: -SiteAddress $($settings.SiteAddress -replace ':\d+$', ''):8443"
}
if (-not $NoFirewall) {
    $rule = "Dekovino-$httpsPort"
    if (-not (Get-NetFirewallRule -Name $rule -ErrorAction SilentlyContinue)) {
        New-NetFirewallRule -Name $rule -DisplayName "Dekovino staging (HTTPS $httpsPort)" -Direction Inbound -Protocol TCP -LocalPort $httpsPort -Action Allow -Profile Domain, Private | Out-Null
    }
}
Start-Service DekovinoApi
Write-Host 'API starting (the first start creates the tables and loads the sample data: 1-3 minutes)...'
$ok = Wait-Http "$apiUrl/health/ready" 300 'The API'
if ($ok) { Start-Service DekovinoWorker; $ok = Wait-Http "$workerUrl/health/live" 120 'The Worker' }
Start-Service DekovinoWeb

# Trust Caddy's certificate authority on this machine, and keep a copy for other devices.
$rootCert = Join-Path $paths.Config 'caddy\caddy\pki\authorities\local\root.crt'
for ($i = 0; $i -lt 30 -and -not (Test-Path $rootCert); $i++) { Start-Sleep -Seconds 1 }
if (Test-Path $rootCert) {
    Import-Certificate -FilePath $rootCert -CertStoreLocation Cert:\LocalMachine\Root | Out-Null
    Copy-Item $rootCert (Join-Path $InstallRoot 'dekovino-staging-root.crt') -Force
}
if ($ok) { $ok = Wait-Http "$($settings.SiteAddress)/admin/" 60 'The web server' }
if ($ok) { $ok = Wait-Http "$($settings.SiteAddress)/api/store/categories" 30 'The API through the web server' }

# NSSM starts a new log file at each service start (the old one is kept with a date), so these are this run's.
$errors = @('api.log', 'worker.log') | ForEach-Object { Join-Path $paths.Logs $_ } | Where-Object { Test-Path $_ } |
    ForEach-Object { Select-String -Path $_ -Pattern '\s(fail|crit):|Unhandled exception' } | Select-Object -Last 10
if (-not $ok -or $errors) {
    if ($errors) { Write-Host 'Errors in the logs:' -ForegroundColor Red; $errors | ForEach-Object { Write-Host "  $($_.Filename): $($_.Line)" } }
    Write-Host "Logs: $($paths.Logs)  (api.log, worker.log, web.log, caddy.log)"
    if (-not $ok) { Fail 'The deployment did not come up (above).' }
}

# ---- Summary ----
$site = $settings.SiteAddress
Write-Host ''
Write-Host "Dekovino is running at $site  (release $release)" -ForegroundColor Green
Write-Host ''
Write-Host "  Customer site    $site/"
Write-Host "  Admin            $site/admin/"
Write-Host "  Client           $site/client/"
Write-Host "  Designer         $site/designer/"
Write-Host "  API (Swagger)    $site/swagger"
Write-Host ''
Write-Host "  Admin sign-in    admin@dekovino.local  /  $($secrets.AdminPassword)"
Write-Host "  Sample accounts  password $($secrets.SamplePassword)  (accounts: docs/guides/testing-with-swagger.md)"
Write-Host '  Customer code    123456 (no SMS here; payments are simulated)'
Write-Host "  Secrets          $secretsFile (administrators only)"
Write-Host "  Logs             $($paths.Logs)"
if ($LoadTestMode) { Write-Host '  LOAD TEST MODE: callers on this machine are not rate limited. Deploy again without -LoadTestMode afterwards.' -ForegroundColor Yellow }
Write-Host ''
Write-Host "Other devices: install $(Join-Path $InstallRoot 'dekovino-staging-root.crt') as a trusted root certificate, then open $site."
if ($firstRun) { Write-Host 'First run: note the passwords above. They are kept in the secrets file and reused by later runs.' -ForegroundColor Yellow }
