# Getting Started

Local setup for Dekovino. Plan for about 15 minutes on a clean machine.

## Prerequisites

| Tool | Version | Used for |
|---|---|---|
| .NET SDK | **10.0.x** (pinned in `global.json`) | backend |
| Node.js | **22+** (see `.nvmrc`) | frontend |
| pnpm | 9 (installed through `corepack enable`) | frontend workspace |
| Docker | recent | local SQL Server, Redis and S3-compatible storage (RustFS) |
| git | any | |

Windows: use PowerShell and `scripts\setup.ps1`. Docker Desktop must be running in Linux
containers mode. macOS, Linux and WSL use `scripts/setup.sh`.

## Quick start

```bash
git clone https://github.com/RamThakkar/Dekovino.git
cd Dekovino
./scripts/setup.sh          # macOS, Linux, WSL
```

```powershell
# Windows PowerShell
git clone https://github.com/RamThakkar/Dekovino.git
cd Dekovino
.\scripts\setup.ps1
```

If PowerShell refuses to run the script, run
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once and try again. Windows shows a
dialog when the HTTPS dev certificate is trusted; click Yes.

The script checks your tools, starts SQL Server, Redis and RustFS (local S3) in Docker, trusts the HTTPS
dev certificate, builds the backend and installs the frontend packages. It stops with a
clear message if a tool is missing or has the wrong version.

Then run the two halves in separate terminals:

```bash
# Terminal 1: API (creates the local database and the admin user on first run)
dotnet run --project src/Backend/Hosts/Dekovino.Api --launch-profile https

# Terminal 2: all five apps
cd src/Frontend && pnpm dev
```

| What | URL |
|---|---|
| API Swagger UI | https://localhost:7443/swagger |
| super-admin-web | http://localhost:5173 |
| client-web | http://localhost:5174 |
| dealer-web | http://localhost:5175 |
| designer-web | http://localhost:5176 |
| end-user-web | http://localhost:5177 |

Local admin account (development only): `admin@dekovino.local` / `ChangeMe!Dev12345`.

The apps currently run on demo data in the browser. Real sign-in and API wiring are
phase 2 (see `docs/design/client-ui-adoption.md`). In dev, Vite proxies `/api` to
`https://localhost:7443`, so there is no CORS setup.

## See the frontend exactly as the client delivered it (no backend needed)

```bash
cd src/Frontend && pnpm demo
```

This builds every app and serves them together on http://localhost:8765, the same layout
as the client's site: the customer site at `/`, and the portals at `/admin/`, `/client/`,
`/dealer/` and `/designer/`. The "View as" menu switches between them and records are
shared, because everything runs on one origin. The per-app dev servers above run on
separate ports, so they do not share records and the catalogue images are missing there.

## How the local database is created

`appsettings.Development.json` sets `Database:AutoInitialize` to `true`. On startup in the
Development environment only, the API:

1. creates the `Dekovino` database if it does not exist;
2. applies EF Core migrations if the project has any, otherwise creates the tables from
   the model (only when a schema has no tables yet);
3. seeds permissions, the Super Administrator role and the admin user.

Staging and production never do this. They apply migrations in a dedicated step.

To reset your local database: `docker compose -f deploy/local/docker-compose.yml down -v`,
then start the data services again.

## Migrations (one person creates them, everyone else pulls)

Creating the first migration is a one-time job. Agree who does it, merge it, and have the
others pull. Two people creating migrations in parallel produce conflicting snapshots.

```bash
dotnet tool restore            # installs dotnet-ef from .config/dotnet-tools.json
dotnet ef migrations add Initial \
  -p src/Backend/Modules/Serviceability/Dekovino.Serviceability.Infrastructure \
  -s src/Backend/Hosts/Dekovino.Api \
  -c ServiceabilityDbContext

dotnet ef migrations add Initial \
  -p src/Backend/BuildingBlocks/Dekovino.BuildingBlocks.Identity \
  -s src/Backend/Hosts/Dekovino.Api \
  -c PlatformIdentityDbContext
```

Once migrations exist, delete your local database (see above) so the API applies them.
The design-time factory reads `SERVICEABILITY_DB_CONNECTION` if set.

## Configuration and secrets

Development defaults are in `src/Backend/Hosts/Dekovino.Api/appsettings.Development.json`.
They are throwaway values for your machine only. For anything personal, use user-secrets:

```bash
dotnet user-secrets set "Jwt:SigningKey" "<32+ byte random string>" \
  --project src/Backend/Hosts/Dekovino.Api
```

Never commit real secrets. In AWS they come from Secrets Manager.

| Key | Local default |
|---|---|
| `ConnectionStrings:Default` | SQL Server in Docker on `localhost,1433` |
| `Redis:ConnectionString` | `localhost:6379` |
| `Storage:S3:ServiceUrl` | RustFS in Docker on `http://localhost:9000` (bucket `dekovino-local`, created on first API start) |
| `Jwt:SigningKey` | dev-only key in `appsettings.Development.json` |

## Run everything in Docker instead

```bash
docker compose -f deploy/local/docker-compose.yml up --build
# API + Swagger: http://localhost:8080/swagger
# Worker (Hangfire dashboard): http://localhost:8081/hangfire
```

## Checks before you open a pull request

```bash
dotnet build Dekovino.sln -c Release
cd src/Frontend && pnpm typecheck && pnpm lint && pnpm build
```

CI runs the same checks. See [`CONTRIBUTING.md`](../../CONTRIBUTING.md).

## Troubleshooting

| Symptom | Fix |
|---|---|
| `dotnet` cannot find SDK 10 | Install the .NET 10 SDK. `global.json` pins `10.0.100` and allows newer feature bands. |
| SQL Server container unhealthy | Give it about 30 seconds on first start. `setup.sh` waits for it. |
| `Login failed for user 'sa'` | The password must match `MSSQL_SA_PASSWORD` in `deploy/local/docker-compose.yml`. After changing it, run `down -v`. |
| Browser warns about the HTTPS certificate | Run `dotnet dev-certs https --trust`. |
| `pnpm: command not found` | Run `corepack enable`. On Windows this needs an Administrator PowerShell, or run `npm install -g pnpm@9`. |
| `docker compose` cannot connect | Start Docker Desktop and wait until it reports it is running. |
| Port 5173-5177, 7443 or 1433 already in use | Stop the other process, or change the port in the app's `vite.config.ts` or `launchSettings.json`. |
