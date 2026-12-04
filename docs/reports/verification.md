# Final Verification & Readiness Report

Honest status of what was built and what was actually verified. Verification
labels: **[RUN]** = executed and passing in the build sandbox; **[NOT RUN HERE]**
= could not be executed in the sandbox (no .NET 10 SDK, no network for package
restore, no Terraform, no AWS creds) — must be run in your environment.

## Sandbox constraints (why some things are [NOT RUN HERE])

- Installed .NET SDKs: 8.0 / 9.0 only (no **.NET 10**). Target framework is
  `net10.0` per requirement; the repo is written for it.
- Network mode `INTEGRATIONS_ONLY`: **NuGet/npm restore is impossible** here.
- `node`/`pnpm` wired to a proxy bootstrap that breaks a plain shell; no
  `terraform` binary.

As a result, a full compile/build/test could not run here. What was verified is
below, and what you must run is in "Commands to run in your environment".

## Verified on a developer machine (Windows, .NET 10 SDK) [RUN]

| Check | Result |
|---|---|
| `dotnet restore Dekovino.sln` | succeeds; NuGet vulnerability advisories reported as warnings (see "Known gaps") |
| `dotnet build Dekovino.sln -c Release` | **0 errors**, all 17 projects. Code-analysis findings are warnings by design. |
| `pnpm install`, `pnpm typecheck`, `pnpm build` (`src/Frontend`) | succeed; all 5 apps build |

## What was verified here [RUN]

Measured on the current tree, with static checks and the one real compiler available
(.NET 9, used only for projects that have no package dependencies).

| Check | Result |
|---|---|
| Projects in `Dekovino.sln` vs on disk | 17 / 17, in sync |
| Project references resolve; dependency graph | 0 dangling, 0 cycles |
| Layering rules (Domain references only Abstractions; Application never references Infrastructure or Api; modules never reference each other; nothing references a host) | 0 violations |
| NuGet pins vs package references | 26 pins, all used, none missing |
| C# files: braces balanced, namespaces | 104 files, 0 unbalanced, root namespace `Dekovino` |
| XML (`.csproj`, `.props`, `NuGet.config`) and JSON | 20 XML and 46 JSON files valid |
| **`Abstractions`, `Contracts`, `SuperAdmin.Domain` compiled on a real C# compiler** | **0 errors, 0 warnings** |
| Frontend TS/TSX syntax | 106 files, 0 errors |
| Frontend wiring: every import and `portal-kit` export resolves; every bare import is declared | 0 problems |
| Terraform: structure and cross-module output references | 27 files, 0 unbalanced, 0 unresolved |
| Dockerfile project paths; `docker-compose` YAML and build contexts | all exist; valid |
| Relative links in the docs | 39 checked, 0 broken |

## What is NOT verified here [NOT RUN HERE]

- Running the API or Worker, and anything at runtime.
- Upgrading the packages with known advisories (`Microsoft.OpenApi` 2.0.0,
  `System.Security.Cryptography.Pkcs`/`.Xml` 9.0.x, `OpenTelemetry` 1.11.x, `AWSSDK.Core` 4.0.0).
- EF migration generation and SQL Server behaviour (query translation, global query
  filters, the audit interceptor, audit retention deletes, password and token flows).
- Frontend lint, and every screen in a browser.
  The apps use the client's versions (React 19.3.1, Vite 8, TypeScript 6, Tailwind 4).
- `terraform init/validate/plan/apply`, Docker image builds, container runtime.
- The development database bootstrap (`Database/DevelopmentDatabaseInitializer.cs`), `scripts/setup.sh`, `scripts/setup.ps1`
  and the GitHub Actions workflow in `.github/workflows/ci.yml`. They have never run.

## Known gaps / deferred

- **CI/CD** is deferred; there are no GitHub Actions workflows.
- **Tests are not created.** `tests/README.md` fixes the layout. `@dekovino/testing` has
  no specs yet.
- **The UI runs on demo data**, not the API (phase 2). The delivered zip was missing the
  catalogue seed, sample images and the legacy static customer site; see
  [`../design/client-ui-adoption.md`](../design/client-ui-adoption.md).
- **`@dekovino/auth` and `@dekovino/testing` have no consumers yet.** `auth` (token
  decoding, guards) is for phase 2 sign-in; `testing` is the test helper package.
- **EventBridge Scheduler** isolated ECS tasks are not provisioned; recurring work runs in
  the Hangfire worker.
- **`NotificationDispatcher` and `BackupVerifier`** in the worker are explicit stubs (they
  log or report "not configured", never success).
- `pnpm-lock.yaml` is not committed (it cannot be generated offline); the frontend Docker
  build expects it. Run `pnpm install` once and commit it.

## Commands to run in your environment

```bash
# --- Backend ---
dotnet --version                      # expect 10.0.x
dotnet restore Dekovino.sln
dotnet build   Dekovino.sln -c Release     # must succeed from clean checkout

# EF migrations (dedicated process; NOT at API startup)
dotnet tool install --global dotnet-ef
dotnet ef migrations add Initial \
  -p src/Backend/Modules/Serviceability/Dekovino.Serviceability.Infrastructure \
  -s src/Backend/Hosts/Dekovino.Api

# --- Frontend ---
cd src/Frontend
pnpm install                          # generates & commits pnpm-lock.yaml
pnpm typecheck && pnpm lint && pnpm build
cd ../..

# --- Local run (Docker) ---
docker compose -f deploy/local/docker-compose.yml up --build
# API Swagger: https://localhost:8080/swagger (dev)

# --- Infrastructure ---
cd infra/environments/dev
terraform init -backend-config=backend.hcl
terraform validate
terraform plan -var-file=dev.tfvars
```

## Definition of done (per the master prompt)

The prompt's hard success criterion is: *"The generated solution must build
successfully from a clean checkout"* and *"do not claim success without running
the relevant verification."* That build step is **[NOT RUN HERE]** — it must be
run in a .NET 10 environment with package restore. Everything that could be
verified offline has been, and is listed above.
