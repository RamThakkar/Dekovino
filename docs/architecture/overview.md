# Architecture

## Topology: modular monolith

The backend is a **modular monolith**, not five separate APIs. One host
(`Dekovino.Api`) mounts each business module. Each module has its own
Clean-Architecture stack and its own database schema; a shared `audit` schema holds
the audit trail.

```
                       Dekovino.Api  (single host / composition root)
                                   │  mounts modules
     ┌───────────────┬────────────┼─────────────┬───────────────┐
  SuperAdmin       Client        Dealer       Designer         EndUser   (modules)
     │               │             │             │                │
  Api/App/Dom/Infra  (each module: 4 layers + its own schema)
```

Why: the apps share one domain (clients, dealers, products, orders, pricing,
pincodes); independent deployment/scaling is not yet justified. A module can later be
promoted to a standalone deployable service by giving it its own thin `Program.cs` —
no code moves, because each module is already isolated.

## Clean Architecture layers

```
Api  ──►  Application  ──►  Domain  ◄── (depends only on Abstractions)
  │            │
  └────────────┴──────►  Infrastructure   (implements interfaces from App/Domain)
```

| Layer | Contains | May depend on |
|---|---|---|
| **Domain** | entities, value objects, domain rules, domain exceptions | Abstractions only |
| **Application** | use cases, DTOs, validation, specifications, app interfaces | Domain, Abstractions, Contracts |
| **Infrastructure** | EF Core DbContext, repositories, external-service impls | Application, Domain, Persistence.EFCore |
| **Api** | HTTP endpoints, composition | Application, Infrastructure, shared Api/Security |

The dependency graph is kept **acyclic** and these rules are mechanically checkable
(Domain never references Infrastructure/Api; Application never references
Infrastructure/Api).

## Core patterns

### Generic Repository
`IRepository<T,TId>` / `IReadRepository<T,TId>` expose GetById / Add / Update / Remove /
List / Count / Any / Page — all async with `CancellationToken`. No raw `IQueryable`
leaks out; all querying goes through specifications. Write methods **stage** changes and
never call `SaveChanges`.

### Unit of Work
`IUnitOfWork` (backed by the EF `DbContext`) commits staged changes. It exposes
`SaveChangesAsync` and `ExecuteInTransactionAsync` (wrapped in EF's execution strategy
for RDS transient-fault resilience). All repositories in a scope share one `DbContext`,
so one save is one atomic transaction. It deliberately does **not** re-implement EF's
change tracking.

### Specification
`ISpecification<T>` + `Specification<T>` (fluent, immutable from outside) describe
filters, ordering, includes, paging, no-tracking, split-query, ignore-filters and
projection — with **no provider logic**. `SpecificationEvaluator` (Infrastructure) turns
a spec into an `IQueryable`. Projecting specs (`Specification<T,TResult>`) select read
models directly in SQL.

## Request flow (example: list pincodes)

```
HTTP GET /api/serviceability/pincodes?pageNumber=1&pageSize=20
  → PincodeEndpoints (Api)                     permission policy; binds [AsParameters] PageRequest
  → IPincodeService.SearchAsync (Application)  builds SearchPincodesSpec
  → IRepository.PageAsync (Persistence.EFCore) evaluates spec → ordered, paged SQL
  → result.ToResponse()                        PagedResult<T> → PagedResponse<T> (Contracts)
  → TypedResults.Ok(...)                       serialized to JSON
```

## API conventions (shared building blocks, use them in every module)

| Concern | Use | Where |
|---|---|---|
| Routes | `app.MapApiGroup("<area>/<resource>", "<Tag>")` builds `/api/<area>/<resource>`. Never hard-code `/api` | `Api/Routing` |
| Input validation | a FluentValidation validator per request + `.WithValidation<TRequest>()` on the endpoint. Invalid input returns 400 before the handler runs | `Api/Validation` |
| Expected errors | throw `NotFoundException`, `ConflictException`, `DomainException`, `BadRequestException` (or a subclass) with an optional error code such as `pincode.already_registered` | `Abstractions/Errors` |
| Error responses | `GlobalExceptionHandler` maps `ErrorKind` to status: Validation 400, NotFound 404, Conflict 409, BusinessRule 422. Unknown exceptions are 500 with no details outside Development | `Api/ErrorHandling` |
| Error shape | every error (exception, validation, bare 401/403/404/429) is ProblemDetails with `errorCode`, a 32-hex `traceId` and, for validation, `errors` keyed by camelCase field path | `ProblemDetailsDefaults` |
| Paging | bind `[AsParameters] PageRequest page` (page size clamped to 1–100), return `result.ToResponse()`. A paged specification without `AddOrderBy` throws | `Contracts/Paging`, `Api/Paging` |
| Concurrency | every aggregate root gets a `RowVersion` column by convention; a stale save throws `ConcurrencyException` (409, `concurrency_conflict`) | `AuditableDbContext`, `EfUnitOfWork` |
| JSON | camelCase, enums as strings | `AddPlatformApi` |

Not built yet, on purpose: domain events and an outbox. They arrive with the first
module that has to react to another module's change (Ordering → Notifications), so the
design follows a real use case.

## Cross-cutting concerns (shared building blocks)

| Concern | Building block | Notes |
|---|---|---|
| Contracts | `Contracts` | shared API wire models (`PagedResponse<T>`, `PageRequest`, enums) |
| AuthN/Z | `Security` | JWT bearer; permission catalogue; dynamic policy provider; `ICurrentUser`. **All authorization is enforced server-side** |
| Observability | `Observability` | JSON logs with correlation/user/tenant ids, OpenTelemetry traces and metrics via the ADOT sidecar to X-Ray and CloudWatch, live/ready health probes, event-id alarms. See [observability.md](observability.md) |
| HTTP concerns | `Api` | Swagger, RFC 9457 ProblemDetails, validation filter, paging, route groups, rate limiting, secure headers, CORS, request-size limit, correlation IDs, health checks |
| Caching | `Caching` | `ICacheService` + Redis; cache-aside, prefixes, timeouts, graceful degradation, metrics. Never the source of truth |
| Storage | `Storage` | `IFileStorageService` + S3: per-purpose upload policies, presigned direct uploads verified on commit (size, type, file signature), CDN URLs for public files, presigned downloads for private ones. See [file-storage.md](file-storage.md) |
| Auditing | `Auditing` | audit rows written in the SAME transaction as the business change; sensitive fields redacted; 10-day retention via batched deletes |

## Data & multi-tenancy

- One PostgreSQL database; per-module schemas + a shared `audit` schema. Clear table
  ownership per schema.
- **Row-level multi-tenancy** keyed by `TenantId` (a "Client" is a tenant), enforced
  in `AuditableDbContext` for every entity that implements `ITenantOwned`:
  - **Reads:** a global query filter returns only the caller's tenant. It **fails
    closed**: a caller with no tenant sees no tenant-owned rows. Only callers with
    platform scope (`ICurrentUser.IsPlatformScope`, i.e. the
    `SuperAdmin.Tenants.AccessAll` permission, or the background worker) see all.
  - **Writes:** new rows get the caller's tenant; saving a row of another tenant, or
    changing a row's `TenantId`, throws. Platform-scope callers must set `TenantId`.
  - `GetByIdAsync` queries (not `FindAsync`), so the filters apply even to tracked entities.
- UTC timestamps, audit fields, optional soft delete, rowversion concurrency.
- **Migrations run as a dedicated process**, never automatically at API startup.

## Background processing

`Dekovino.Worker` runs Hangfire (PostgreSQL storage, its own `Dekovino_Hangfire` database) as its own ECS service.
Jobs call application/building-block use cases (no duplicated logic), with retries,
`[DisableConcurrentExecution]` dedup across replicas, idempotency and a failed-job
monitor. Example jobs: audit retention, temp-file cleanup, notifications, backup
verification.

## Security posture

- Authorization enforced on the backend; frontend route guards are UX only.
- Secrets from AWS Secrets Manager, injected as env vars — never baked into images.
- RDS and Redis are private (reachable only from the ECS task security group).
- S3 buckets block all public access; frontends served via CloudFront + OAC.
- ECR images are immutable + scanned; containers run non-root (chiseled runtime).
