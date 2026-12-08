# Dekovino

Dekovino is a **multi-application business platform**: a .NET 10 modular-monolith backend,
four React web apps (Super Admin, Client, Designer & Visualizer, End-user; dealers get the mobile app), shared
libraries, background processing, and Docker and Terraform/AWS infrastructure.

> **Status:** the backend and the four web apps are complete and connected for every role
> (Super Admin, client, designer, customer; dealers use the mobile app), on PostgreSQL 17.
> The latest full test run is [`docs/reports/test-report.md`](docs/reports/test-report.md):
> 1,002 API tests, 113 unit tests, 85 browser tests and load tests, all passing. Deploying:
> [`docs/guides/aws-deployment.md`](docs/guides/aws-deployment.md) (a low-cost starter
> setup of about $50-60 a month, or ECS).

---

## Contents

- [What's in the box](#whats-in-the-box)
- [Technology stack](#technology-stack)
- [Repository structure](#repository-structure)
- [Quick start](#quick-start)
- [The five applications](#the-five-applications)
- [Architecture at a glance](#architecture-at-a-glance)
- [Shared code (no duplication)](#shared-code-no-duplication)
- [How to extend](#how-to-extend)
- [Further docs](#further-docs)

---

## What's in the box

- **Backend** — ASP.NET Core modular monolith (Clean Architecture) with Generic
  Repository, Unit of Work and Specification patterns; JWT + permission-based
  authorization; OpenTelemetry; Swagger on every API host; Redis caching; S3 storage;
  a transactional SQL audit trail with 10-day retention; a Hangfire background worker.
- **Frontend** — a pnpm + Turborepo monorepo with five independently buildable React
  apps (the client-approved DEKOVINO design, see
  [`docs/design/client-ui-adoption.md`](docs/design/client-ui-adoption.md)) and shared packages
  (portal kit, API client, auth, testing, config).
- **Infrastructure** — multi-stage non-root Dockerfiles, local `docker-compose`, and
  Terraform modules (network, data, storage, ecs, cdn, observability) composed across
  `dev` / `staging` / `production`.

## Technology stack

| Area | Choices |
|---|---|
| Backend | C#, ASP.NET Core, **.NET 10 LTS**, EF Core 10, FluentValidation, OpenAPI |
| Database | PostgreSQL 17 (Amazon RDS); EF Core migrations run as a dedicated step (not at API startup) |
| Patterns | Generic Repository, Unit of Work, Specification; Clean Architecture (Api / Application / Domain / Infrastructure) |
| Caching | Amazon ElastiCache (Redis/Valkey) via a swappable `ICacheService` |
| Storage | Amazon S3 via `IFileStorageService` (private bucket, presigned uploads/downloads, CloudFront for public files; RustFS locally) |
| Background | Hangfire (PostgreSQL storage) in a dedicated worker |
| Observability | OpenTelemetry → CloudWatch; structured logs; correlation IDs; health checks |
| Frontend | React 19, TypeScript, Vite 8, Tailwind v4 + shadcn/Radix (client design); API client with TanStack Query + Zod |
| Monorepo | pnpm workspaces + Turborepo |
| Infra | Docker (chiseled, non-root), Terraform (AWS provider v5), ECS Fargate, ALB, ECR, Secrets Manager, CloudFront |

## Repository structure

```
Dekovino/
├── Dekovino.sln
├── global.json                  # pins the .NET 10 SDK
├── Directory.Build.props        # shared build settings (net10.0, analyzers, nullable)
├── Directory.Packages.props     # central NuGet versions (every pin is used)
├── src/
│   ├── Backend/
│   │   ├── BuildingBlocks/      # shared libraries, no business rules
│   │   ├── Modules/             # business modules: Access, Serviceability, Partners, Catalogue
│   │   └── Hosts/               # runnables: Dekovino.Api, Dekovino.Worker
│   └── Frontend/
│       ├── apps/                # 5 React apps (one per persona)
│       ├── packages/            # shared frontend packages
│       └── scripts/             # workspace scripts
├── tests/                       # test layout and conventions (no tests yet)
├── deploy/                      # Dockerfiles + local docker-compose
├── infra/                       # Terraform modules + environments
├── scripts/                     # catalogue import (reference)
└── docs/                        # guides, architecture, design, reports (see docs/README.md)
```

## Quick start

Requires the **.NET 10 SDK**, **Node 22**, git, and **PostgreSQL**: your own install, or
Docker to run it for you.

```powershell
git clone https://github.com/RamThakkar/Dekovino.git
cd Dekovino

# With Docker (starts PostgreSQL and Redis):
.\scripts\setup.ps1                       # macOS / Linux / WSL: ./scripts/setup.sh

# Or with your own PostgreSQL (no Docker):
.\scripts\setup.ps1 -NoData -ConnectionString "Host=localhost;Port=5432;Database=Dekovino;Username=postgres;Password=<your password>;"
```

Then run the API with `dotnet run --project src/Backend/Hosts/Dekovino.Api --launch-profile https`
and open https://localhost:7443/swagger. The first start creates the database (EF Core
migrations), the admin user (`admin@dekovino.local` / `ChangeMe!Dev12345`) and sample data.
Run the apps with `cd src/Frontend && pnpm dev`.

- Setup, reset and troubleshooting: [`docs/guides/getting-started.md`](docs/guides/getting-started.md)
- Testing the API: [`docs/guides/testing-with-swagger.md`](docs/guides/testing-with-swagger.md)
- Deploying to AWS (the low-cost starter or ECS; Terraform, the deploy workflows, real credentials, go-live checks): [`docs/guides/aws-deployment.md`](docs/guides/aws-deployment.md)
- A staging server on one Windows machine (one deploy script, load tests): [`docs/guides/windows-staging.md`](docs/guides/windows-staging.md)
- Contributing: [`CONTRIBUTING.md`](CONTRIBUTING.md). Security: [`SECURITY.md`](SECURITY.md).

## The five applications

| App | Responsibility | Frontend |
|---|---|---|
| **Super Admin** | clients, dealers, pincode mapping, approvals, pricing, settlements, oversight | `super-admin-web` |
| **Client** | dashboard, product catalogue, categories, orders, invoices, dealer visibility | `client-web` |
| **Dealer** | authorized catalogue, order intake/dispatch/tracking, invoices, serviceability | mobile app (planned) |
| **Designer & Visualizer** | room library, photo upload, hotspot engine, visualization, work queue, approvals | `designer-web` |
| **End-user** | guest browsing, search/filters, wishlist, cart, checkout, payments, order tracking | `end-user-web` (customer storefront) |

Backend topology is a **modular monolith**: one `Dekovino.Api` host mounts each
module (its own Application/Domain/Infrastructure boundary and schema). A module can be
promoted to its own deployable service later without moving code.

## Architecture at a glance

Each backend module follows Clean Architecture with strict dependency rules:

```
Api  ──►  Application  ──►  Domain
  │            │
  └────────────┴──────►  Infrastructure  (implements Application/Domain interfaces)
```

- **Domain** depends on nothing but shared abstractions (no EF, no ASP.NET).
- **Application** holds use cases, validation and specifications.
- **Infrastructure** implements persistence and external services.
- **Api** is the HTTP composition root.
- The dependency graph is enforced acyclic. See [`docs/architecture/overview.md`](docs/architecture/overview.md).

## Shared code (no duplication)

Common code lives in **two shared locations**, so nothing is copy-pasted:

**Backend — `src/Backend/BuildingBlocks/`**

| Project | Purpose |
|---|---|
| `*.Abstractions` | entity/repository/UoW/specification contracts, shared exceptions (`NotFoundException`, `ConflictException`, `DomainException`), `IClock`, `ICurrentUser` |
| `*.Contracts` | **cross-cutting API DTOs/models** — `PagedResponse<T>`, `PageRequest`, common enums. **Drop any shared DTO here** |
| `*.Persistence.EFCore` | generic repository, unit of work, specification evaluator, auditable DbContext |
| `*.Security` | JWT, permission catalogue + policy provider, current-user |
| `*.Api` | Swagger, exception handler + ProblemDetails, validation filter, paging, route groups, rate limiting, CORS, health, correlation IDs |
| `*.Caching` / `*.Storage` / `*.Auditing` / `*.Observability` | Redis / S3 / audit trail / telemetry |

**Frontend — `src/Frontend/packages/`**: `portal-kit` (shared portal components and demo state from the client design), `api-client`, `auth`, `config`, `testing`.

> Need a shared DTO/model used across modules? Put it in **`BuildingBlocks.Contracts`**
> (pure POCOs, zero dependencies) and reference that one project. Keep business-specific
> DTOs in their owning module.

## How to extend

- **Add a backend feature** — follow the Partners module (clients, dealers): Domain entity →
  Application use case + `Specification` + validator → Infrastructure EF config → Api
  endpoints. Screen-to-endpoint map: [`docs/architecture/module-map.md`](docs/architecture/module-map.md).
- **Add a shared DTO** — put it in `BuildingBlocks.Contracts`.
- **Add a frontend feature** — add the endpoint function, Zod schema and TanStack Query hook
  to `@dekovino/api-client`, then build the screen in the owning app.
- **Add a module, app or package** — see [`docs/guides/project-structure.md`](docs/guides/project-structure.md).
- **Add a background job** — add a job class in `Dekovino.Worker/Jobs` and
  register its schedule in `RecurringJobRegistrar`.

## Further docs

Start at [`docs/README.md`](docs/README.md). Key pages:

- [`docs/guides/getting-started.md`](docs/guides/getting-started.md) — local setup, migrations, running apps
- [`docs/guides/project-structure.md`](docs/guides/project-structure.md) — where things go and the dependency rules
- [`docs/architecture/overview.md`](docs/architecture/overview.md) — layers, patterns, request flow, cross-cutting concerns
- [`docs/architecture/authentication.md`](docs/architecture/authentication.md) — JWT + refresh-token flow (web silent refresh, mobile contract)
- [`docs/design/client-ui-adoption.md`](docs/design/client-ui-adoption.md) — the approved client UI: mapping, known gaps, phase 2
- [`docs/reports/test-report.md`](docs/reports/test-report.md) — the latest full test run (backend, frontend, load, infrastructure)
- [`docs/reports/verification.md`](docs/reports/verification.md) — what's verified vs. what to run
- [`infra/README.md`](infra/README.md) — Terraform modules & environments
- [`src/Frontend/README.md`](src/Frontend/README.md) — frontend workspace
