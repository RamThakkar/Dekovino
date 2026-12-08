# Getting Started

Local setup for Dekovino. Plan for about 15 minutes on a clean machine.

## Prerequisites

| Tool | Version | Used for |
|---|---|---|
| .NET SDK | **10.0.x** (pinned in `global.json`) | backend |
| Node.js | **22+** (see `.nvmrc`) | frontend |
| pnpm | 9 (installed through `corepack enable`) | frontend workspace |
| PostgreSQL | 16 or newer (17 recommended): your own install, **or** Docker | database |
| Docker | optional | runs PostgreSQL and Redis for you |
| git | any | |

Redis and S3 storage are optional locally. Without Redis the API runs without a cache.
In Development, uploaded files are kept on disk (`Storage:Provider=Disk`).

## Quick start

Pick one of the two setups. Both end with the same API and the same sample data.

### A. With Docker (PostgreSQL and Redis in containers)

```bash
git clone https://github.com/RamThakkar/Dekovino.git
cd Dekovino
./scripts/setup.sh          # macOS, Linux, WSL
```

```powershell
git clone https://github.com/RamThakkar/Dekovino.git
cd Dekovino
.\scripts\setup.ps1         # Windows PowerShell
```

Docker Desktop must be running (Linux containers on Windows). The API's default
connection string already points at the container.

### B. Without Docker (your own PostgreSQL)

Pass your connection string. The script stores it in .NET user secrets, outside the
repository, so it is never committed.

```powershell
# Windows
.\scripts\setup.ps1 -NoData -ConnectionString "Host=localhost;Port=5432;Database=Dekovino;Username=postgres;Password=<your password>;"
```

```bash
# macOS / Linux
./scripts/setup.sh --no-data --connection-string "Host=localhost;Port=5432;Database=Dekovino;Username=postgres;Password=<your password>;"
```

- Windows install: `choco install postgresql17 -y --params "/Password:<your password>"`, or the
  installer from [postgresql.org](https://www.postgresql.org/download/windows/). macOS: `brew install postgresql@17`.
- The user must be allowed to create databases (the `postgres` superuser is). The API creates
  `Dekovino` and the `citext` extension on first start.
- To change it later: `dotnet user-secrets set "ConnectionStrings:Default" "<value>" --project src/Backend/Hosts/Dekovino.Api`.

### What the script does

It checks your tools and versions, starts the Docker services (setup A), saves the
connection string (setup B), trusts the HTTPS dev certificate, restores the `dotnet-ef`
tool, builds the backend and installs the frontend packages. It stops with a clear
message if something is missing.

If PowerShell refuses to run the script, run
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once and try again. Windows shows a
dialog when the HTTPS dev certificate is trusted; click Yes.

### Run

```bash
# Terminal 1: API. The first start creates the database and loads sample data (about a minute).
dotnet run --project src/Backend/Hosts/Dekovino.Api --launch-profile https

# Terminal 2: all four apps (or one: pnpm --filter dekovino-super-admin-web dev)
cd src/Frontend && pnpm dev
```

`dotnet run` does not open a browser. When the console shows
`Now listening on: https://localhost:7443`, open:

| What | URL |
|---|---|
| API Swagger UI | https://localhost:7443/swagger (the root URL redirects there) |
| super-admin-web | http://localhost:5173 |
| client-web | http://localhost:5174 |
| designer-web | http://localhost:5176 |
| end-user-web | http://localhost:5177 |

Local admin account (development only): `admin@dekovino.local` / `ChangeMe!Dev12345`.
Sample client, dealer, user and designer accounts use the same password; see
[`testing-with-swagger.md`](testing-with-swagger.md) for the accounts and a first test pass.

The admin app (http://localhost:5173) asks you to sign in: use the local admin account.
Its Overview shows live data from the API; its other screens, and the other apps, still
run on demo data in the browser until their step is wired (see
[`frontend-qa.md`](frontend-qa.md)). In dev, Vite forwards `/api` to
`https://localhost:7443`, so there is no CORS setup. Browser errors appear in the API
console as `ClientLog:` lines.

To make the API console easier to read, lower the log level for one session:

```powershell
$env:Logging__LogLevel__Default = "Information"
${env:Logging__LogLevel__Microsoft.EntityFrameworkCore} = "Warning"
```

## See the frontend exactly as the client delivered it (no backend needed)

```bash
cd src/Frontend && pnpm demo
```

This builds every app and serves them together on http://localhost:8765, the same layout
as the client's site: the customer site at `/`, and the portals at `/admin/`, `/client/`,
and `/designer/`. The "View as" menu switches between them and records are
shared, because everything runs on one origin. The per-app dev servers above run on
separate ports, so they do not share records and the catalogue images are missing there.

## How the local database is created

`appsettings.Development.json` sets `Database:AutoInitialize` and `Database:SeedSampleData`
to `true`. On startup in the Development environment only, the API:

1. creates the `Dekovino` database if it does not exist;
2. applies the EF Core migrations of every module (each module has its own schema);
3. syncs permissions, the Super Administrator role and the admin user;
4. loads `Database/SampleData/sample-data.json` through the real services, if the
   database has no clients yet.

After you pull changes that include new migrations, just start the API: they are applied.

Staging and production never run this bootstrap. Applying migrations there belongs to the
deployment pipeline, which is not built yet.

### Reset the local database

Stop the API first, then:

| Setup | Reset |
|---|---|
| A (Docker) | `docker compose -f deploy/local/docker-compose.yml down -v`, then `up -d --wait postgres redis` |
| B (own PostgreSQL) | `dropdb -U postgres --force Dekovino` (or `DROP DATABASE "Dekovino" WITH (FORCE);` in psql or pgAdmin) |

Also delete the uploaded files: `src/Backend/Hosts/Dekovino.Api/.local-storage`.

Reset when:
- the sample data stopped partway (the log says "Sample data failed to load" or
  "has categories but no clients");
- startup says a schema "has tables that were not created by migrations" (a database
  from before the migrations existed).

## Migrations

Every schema change ships as an EF Core migration in the same pull request. You don't
need to know which project owns a DbContext; the script finds the contexts whose model
changed (from `scripts/ef-contexts.txt`):

```bash
./scripts/migrations.sh add AddBannerColour      # macOS, Linux, WSL
./scripts/migrations.sh check                    # what CI runs: fails if a model change has no migration
./scripts/migrations.sh list
```

```powershell
.\scripts\migrations.ps1 add AddBannerColour
.\scripts\migrations.ps1 check
```

No database is needed to create a migration. Review the generated `Up`/`Down` code before
committing, and never edit a migration that is already merged into `main`. If two pull
requests both add a migration to the same module, the second one to merge must re-create
its migration on top of `main` (remove it, pull, run `add` again) so the snapshot stays linear.

A new module context: add a line to `scripts/ef-contexts.txt`, then run `add Initial`.

## Configuration and secrets

Development defaults are in `src/Backend/Hosts/Dekovino.Api/appsettings.Development.json`.
They are throwaway values for your machine only. Anything personal goes in user secrets:

```bash
dotnet user-secrets set "Jwt:SigningKey" "<32+ byte random string>" \
  --project src/Backend/Hosts/Dekovino.Api
```

Never commit real secrets. In AWS they come from Secrets Manager.

| Key | Local default |
|---|---|
| `ConnectionStrings:Default` | PostgreSQL in Docker on `localhost:5432` (setup A), or your user secret (setup B) |
| `Redis:ConnectionString` | `localhost:6379`; optional, the API runs without it |
| `Storage:Provider` | `Disk`: files under `.local-storage` in the API folder |
| `Storage:Disk:BaseUrl` | `https://localhost:7443`, the address upload and download links point to |
| `Jwt:SigningKey` | dev-only key in `appsettings.Development.json` |
| `SampleData:Password` | password of every sample account |
| `Messaging:<Channel>:Provider` | `Log` for email, SMS, WhatsApp and push: messages are logged (masked), not sent |
| `Notifications:Delivery:Enabled` | `true`: the API sends queued messages itself (the Worker does this in AWS) |
| `Payments:Provider` | `Fake` gateway (development only); see [`messaging-and-payments.md`](../architecture/messaging-and-payments.md) |

To test against S3-compatible storage instead, start RustFS
(`docker compose -f deploy/local/docker-compose.yml up -d rustfs`) and run the API with
`-- --Storage:Provider=S3`.

## Run everything in Docker instead

```bash
docker compose -f deploy/local/docker-compose.yml up --build
# API + Swagger: http://localhost:8080/swagger   (uses RustFS for files)
# Worker (Hangfire dashboard): http://localhost:8081/hangfire
```

## Check that everything works on your machine

```powershell
.\scripts\local-check.ps1 -ResetDatabase
```

Builds the backend, starts the API on `http://localhost:5080`, runs the automated API
tests (`tests/Api`, the same cases CI runs) and scans the API log for errors, then stops the
API. The test report is written to `artifacts\api-tests\index.html`; add `-OpenReport` to
open it. `-ResetDatabase` drops the local database and files first; use it, because the
tests change the sample data. Needs Python 3 (`winget install Python.Python.3.12`). Stop any
API you are running first. See [`tests/Api/README.md`](../../tests/Api/README.md).

## Checks before you open a pull request

```bash
dotnet build Dekovino.sln -c Release
./scripts/migrations.sh check
cd src/Frontend && pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

With the API running on a fresh database, also run the API tests and the admin app's
browser QA: `python3 tests/Api/run_api_tests.py http://localhost:5080`, then
`cd src/Frontend && E2E_API_URL=http://localhost:5080 pnpm e2e`. On Windows,
`.\scripts\local-check.ps1 -ResetDatabase` runs everything.

CI runs the same checks. See [`CONTRIBUTING.md`](../../CONTRIBUTING.md).

## Troubleshooting

| Symptom | Fix |
|---|---|
| `dotnet` cannot find SDK 10 | Install the .NET 10 SDK. `global.json` pins `10.0.100` and allows newer feature bands. |
| `password authentication failed` / `database "Dekovino" does not exist` | Check the connection string (`dotnet user-secrets list --project src/Backend/Hosts/Dekovino.Api`). The user needs permission to create databases. |
| `password authentication failed for user "postgres"` (Docker) | The password must match `POSTGRES_PASSWORD` in `deploy/local/docker-compose.yml`. After changing it, run `down -v`. |
| PostgreSQL container unhealthy | Give it a few seconds on first start. The setup script waits for it. |
| `database "Dekovino" is being accessed by other users` | Stop the API and the worker, or add `--force` to `dropdb`. |
| Startup stops with "Sample data failed to load" | Send the error after the `crit:` line to the team, then reset the database (above). |
| Swagger returns 401 for a call | Sign in with `POST /api/auth/login`, click **Authorize**, paste the `accessToken`. Tokens last 15 minutes. |
| Browser warns about the HTTPS certificate | Run `dotnet dev-certs https --trust` and restart the browser. |
| PowerShell: `The property 'EntityFrameworkCore' cannot be found` | Use braces for variable names with dots: `${env:Logging__LogLevel__Microsoft.EntityFrameworkCore} = "Warning"`. |
| `pnpm: command not found` | Run `corepack enable`. On Windows this needs an Administrator PowerShell, or run `npm install -g pnpm@9`. |
| `docker compose` cannot connect | Start Docker Desktop and wait until it reports it is running. |
| Browser QA: `Executable doesn't exist` | Run `pnpm --filter @dekovino/e2e exec playwright install chromium` in `src/Frontend` (`local-check.ps1` does it). |
| Port 5173-5177, 6173, 7443 or 5432 already in use | Stop the other process, or change the port in the app's `vite.config.ts` or `launchSettings.json`. |
