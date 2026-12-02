# Getting Started

A step-by-step local setup for Dekovino.

## Prerequisites

| Tool | Version | Used for |
|---|---|---|
| .NET SDK | **10.0.x** | backend build/run (pinned in `global.json`) |
| Node.js | **22+** | frontend |
| pnpm | 9+ | frontend workspace |
| Docker | recent | local SQL Server + Redis, or the full stack |

> The repository was authored in an environment without the .NET 10 SDK and without
> network access for package restore, so the build/test steps below have not been
> executed by the author. Run them locally. See `docs/reports/verification.md`.

## 1. Clone

```bash
git clone https://github.com/RamThakkar/Dekovino.git
cd Dekovino
```

## 2. Backend build

```bash
dotnet restore Dekovino.sln
dotnet build   Dekovino.sln -c Release
```

## 3. Local dependencies (SQL Server + Redis)

Either start just the data services and run the apps from your IDE/CLI, or run the
whole stack in Docker.

**Option A — data services only:**
```bash
docker compose -f deploy/local/docker-compose.yml up sqlserver redis
```

**Option B — full stack (API + Worker + data):**
```bash
docker compose -f deploy/local/docker-compose.yml up --build
# API + Swagger: https://localhost:8080/swagger
# Worker Hangfire dashboard: http://localhost:8081/hangfire
```

## 4. Configure connection strings & secrets (local)

For running the API/Worker outside Docker, set these (via user-secrets or
`appsettings.Development.json`, which already has dev defaults):

| Key | Example |
|---|---|
| `ConnectionStrings:SuperAdminDb` | `Server=localhost,1433;Database=Dekovino;User Id=sa;Password=Your_strong_password123;TrustServerCertificate=True;` |
| `ConnectionStrings:HangfireDb` (worker) | `…Database=Dekovino_Hangfire;…` |
| `Redis:ConnectionString` | `localhost:6379` |
| `Jwt:SigningKey` | a 32+ byte dev key |

Never commit real secrets. In AWS these come from Secrets Manager.

## 5. Database migrations (dedicated step — not at API startup)

```bash
dotnet tool install --global dotnet-ef

dotnet ef migrations add Initial \
  -p src/Backend/Modules/SuperAdmin/Dekovino.SuperAdmin.Infrastructure \
  -s src/Backend/Hosts/Dekovino.Api

dotnet ef database update \
  -p src/Backend/Modules/SuperAdmin/Dekovino.SuperAdmin.Infrastructure \
  -s src/Backend/Hosts/Dekovino.Api
```

The design-time factory reads `SUPERADMIN_DB_CONNECTION` if set.

## 6. Run the backend

```bash
dotnet run --project src/Backend/Hosts/Dekovino.Api
# Swagger UI (Development): https://localhost:7443/swagger
```

Protected endpoints require a JWT bearer token with the right `permission` claims
(see the permission catalogue in `BuildingBlocks.Security`). Use the Swagger
**Authorize** button to paste a token.

## 7. Run the frontend

```bash
cd src/Frontend
pnpm install                      # also generates pnpm-lock.yaml (commit it)

# all apps:
pnpm dev
# or a single app:
pnpm --filter dekovino-super-admin-web dev   # http://localhost:5173
```

| App | Dev port |
|---|---|
| super-admin-web | 5173 |
| client-web | 5174 |
| dealer-web | 5175 |
| designer-web | 5176 |
| end-user-web | 5177 |

In dev, Vite proxies `/api` to `https://localhost:7443`, so no CORS setup is needed.

## 8. Checks

```bash
# backend
dotnet build Dekovino.sln -c Release

# frontend
cd src/Frontend
pnpm typecheck && pnpm lint && pnpm build
```

## Troubleshooting

- **`dotnet` can't find SDK 10** — `global.json` pins `10.0.100`. Install the .NET 10
  SDK or adjust the pin.
- **SQL Server container unhealthy** — give it ~30s on first start; the compose
  healthcheck waits for it.
- **Frontend install fails** — ensure `corepack enable` so pnpm resolves to the pinned
  version.
