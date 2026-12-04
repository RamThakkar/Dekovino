# Project structure

Where things live, and the rules that keep the repo manageable as it grows.

## Top level

| Path | Contains | Rule |
|---|---|---|
| `src/Backend` | the .NET solution's projects | one folder per kind of project (below) |
| `src/Frontend` | the pnpm workspace: apps and shared packages | apps never import each other |
| `infra/` | Terraform modules and per-environment compositions | no app code |
| `deploy/` | Dockerfiles and the local compose stack | build/run only |
| `scripts/` | developer scripts (`setup.sh`, `setup.ps1`, the catalogue import) | each script in its own folder if it has more than one file |
| `docs/` | documentation, grouped by purpose (see `docs/README.md`) | no source code, no binaries |
| `tests/` | all .NET and end-to-end tests | see `tests/README.md` |

Root files (`Dekovino.sln`, `Directory.*.props`, `global.json`, `NuGet.config`) apply to the whole backend.

## Backend: `src/Backend`

```
BuildingBlocks/   shared libraries, no business rules
Modules/          one folder per business module (bounded context)
Hosts/            runnable executables that compose modules
```

**BuildingBlocks** (`Dekovino.BuildingBlocks.<Name>`): `Abstractions`, `Contracts`,
`Persistence.EFCore`, `Security`, `Identity`, `Api`, `Observability`, `Caching`,
`Storage`, `Auditing`. Add a new one only when two or more modules need the same
capability. Shared API wire models (paging, enums) go in `Contracts`; shared
exceptions go in `Abstractions/Errors`. How modules use them (routes, validation,
errors, paging) is in [API conventions](../architecture/overview.md#api-conventions-shared-building-blocks-use-them-in-every-module).

**Modules** (`Modules/<Name>/Dekovino.<Name>.<Layer>`), one per business area
(Access, Serviceability, Partners, Catalogue, ...; see the [module map](../architecture/module-map.md)).
Each module has up to five projects.

| Layer | May reference |
|---|---|
| `Contracts` | nothing: small read interfaces and records other modules may use |
| `Domain` | `Abstractions` only |
| `Application` | `Domain`, own `Contracts`, other modules' `Contracts`, `Abstractions`, `BuildingBlocks.Contracts` (never `Infrastructure` or `Api`) |
| `Infrastructure` | `Application`, `Domain`, `Persistence.EFCore`, other building blocks |
| `Api` | `Application`, `Infrastructure`, `Security`, `BuildingBlocks.Contracts`, `BuildingBlocks.Api` |

A module may reference another module's `Contracts` project only (e.g. Partners
uses `Catalogue.Contracts.IBrandDirectory` to check a dealer's brands). Each module
owns one database schema, its own `DbContext` and unit of work interface
(`IPartnersUnitOfWork`), and its EF migrations (`Infrastructure/Persistence/Migrations`). The
generic `IRepository<T>` finds the module context that maps `T` automatically.
Cross-module data has no foreign keys; it is referenced by id.

**Hosts**: `Dekovino.Api` (HTTP, mounts each module's `Api`) and `Dekovino.Worker`
(Hangfire). Hosts reference modules; nothing references a host.

### Add a module

1. Create `Modules/<Name>/` with `Dekovino.<Name>.Domain`, `.Application`,
   `.Infrastructure`, `.Api` (and `.Contracts` if other modules need it). Copy the
   Partners module's pattern.
2. Add the projects to `Dekovino.sln`.
3. In Infrastructure: a `DbContext` deriving `AuditableDbContext` with its schema,
   `ApplyConfiguration(new AuditEntryConfiguration(ownsTable: false))` and
   `ApplyGlobalConventions`; register it with `UsePlatformSqlServer`,
   `AddModuleDbContext<T>()`, a `<Name>UnitOfWork` and `AddDbContextReadinessCheck<T>()`.
4. Add its permissions to `BuildingBlocks.Security/Permissions`, its settings section
   to `appsettings.json` and any code kinds under `Codes`.
5. Reference its `Api` project from `Hosts/Dekovino.Api` and call its
   `Add<Name>Module` / `Map<Name>Module` in `Program.cs`.
6. Add it to `scripts/ef-contexts.txt` and run `./scripts/migrations.sh add Initial`.

## Frontend: `src/Frontend`

```
apps/       one app per persona, deployed independently
packages/   shared code used by two or more apps
scripts/    workspace scripts (build-demo-bundle.mjs, serve-demo.mjs)
```

| App | Persona |
|---|---|
| `super-admin-web` | Super Admin |
| `client-web` | Client |
| `dealer-web` | Dealer |
| `designer-web` | Designer & Visualizer |
| `end-user-web` | End-user (React journey preview) |
| `customer-web` | Customer site: the client's static HTML/JS, no build step, not a pnpm package |

| Package (`@dekovino/<name>`) | Purpose |
|---|---|
| `portal-kit` | shared portal components and demo state from the client design |
| `api-client` | typed HTTP client, Zod schemas, TanStack Query hooks, logger |
| `auth` | token decoding, auth provider, route guards |
| `config` | shared TypeScript base config |
| `testing` | test helpers (React Testing Library, MSW) |

Rules: an app imports packages, never another app. Put code in a package only when a
second app needs it. App folder names match the Terraform bucket names
(`infra/modules/storage`) and the Docker build argument `APP`.

### Add an app

Copy an existing app folder, set its name (`dekovino-<name>-web`) and port, add the name to
`frontend_app_names` in `infra/modules/storage`, and add it to
`src/Frontend/scripts/build-demo-bundle.mjs` if it takes part in the combined demo.

## Naming

| Thing | Pattern | Example |
|---|---|---|
| .NET project | `Dekovino.<Area>.<Layer>` | `Dekovino.Partners.Application` |
| Building block | `Dekovino.BuildingBlocks.<Name>` | `Dekovino.BuildingBlocks.Caching` |
| npm package | `@dekovino/<name>` | `@dekovino/api-client` |
| npm app | `dekovino-<name>-web` | `dekovino-dealer-web` |
| Permission | `<Module>.<Resource>.<Action>` | `SuperAdmin.Pincodes.View` |

## Keeping it tidy

- No build output, secrets or archives in git (`.gitignore` covers `bin/`, `obj/`, `dist/`, `dist-demo/`, `*.tfstate`).
- Delete code and packages nothing uses instead of leaving them "for later"; git history keeps them.
- Update `Directory.Packages.props` when you add or remove a NuGet package: every pin must be used.
- Keep docs next to their purpose (`docs/README.md` lists the groups).
