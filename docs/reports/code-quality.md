# Code quality review (SonarQube-style)

A full static review of the repository: security, reliability, maintainability, duplication,
complexity, dependencies, secrets and architecture rules. It covers what was scanned, what was
found, what was fixed, and the patterns the code follows. The checks that matter most now run
in CI on every pull request.

## How it was scanned

| Area | Tool | What it covers |
|---|---|---|
| C# bugs, security, design, performance | .NET analyzers with **every rule** (`AnalysisLevel=latest-all`, `EnforceCodeStyleInBuild`) | about 300 CA rules plus code style |
| Security patterns | Semgrep (`p/csharp`, `p/typescript`, `p/react`, `p/secrets`, `p/owasp-top-ten`) | injection, unsafe APIs, OWASP Top 10 |
| Secrets | gitleaks over the **whole git history** | keys, tokens, passwords |
| Vulnerable dependencies | `dotnet list package --vulnerable --include-transitive`, `pnpm audit` | NuGet and npm advisories |
| Duplication | jscpd (70-token clones) | C#, TypeScript, TSX, JavaScript, CSS |
| Complexity | lizard | cyclomatic complexity, length and parameters per function |
| Frontend | ESLint (every app), TypeScript `tsc`, Vite build | React hooks rules, type errors |
| Architecture | `scripts/architecture-check.py` (new, see below) | layering and module boundaries |

SonarQube's default quality gate is the reference for the targets: no new bugs or
vulnerabilities, duplication at most 3%, and no high-complexity hot spots.

## Results

| Measure | Before | After |
|---|---|---|
| Vulnerable NuGet packages | 6 (3 high, 2 moderate, 1 low) | **0** |
| Vulnerable npm packages | 1 high (`zod`) | **0** |
| Secrets in the git history | 0 | 0 |
| Semgrep findings | 4 (all reviewed: 1 false positive, 3 not applicable) | same, documented |
| ESLint errors | 1 (client-web) | **0** (lint now blocks CI) |
| Analyzer warnings, every rule on | about 290 across 23 rules | **16**, all reviewed (below) |
| C# duplication | 0.68% (15 clones) | **0.53%** (13 small clones) |
| All-code duplication | 6.65% | 6.57% (the rest is in the frontend demo apps, see "Open") |
| Average cyclomatic complexity | 2.3 over 1,445 functions | 2.3 over 1,459 functions |
| Highest C# complexity | 49 (`SearchOrdersSpec`) | 19 (`AccountRules.ProfileAsync`) |
| Architecture rule violations | not checked | **0** (checked on every PR) |
| End-to-end checks | 273 smoke checks | 992 API test cases, 194 of 194 endpoints ([latest report](test-report.md)) |

## Findings and fixes

### Security
1. **Vulnerable packages, now pinned to fixed versions** (`Directory.Packages.props`, "Security pins"):

   | Package | Was | Now | Advisory |
   |---|---|---|---|
   | `Microsoft.OpenApi` | 2.0.0 | 2.7.5 | high, GHSA-v5pm-xwqc-g5wc |
   | `System.Security.Cryptography.Pkcs` | 9.0.4 | 10.0.13 | high, GHSA-846f-f764-76mx |
   | `Newtonsoft.Json` (via Hangfire) | 11.0.1 | 13.0.3 | high, GHSA-5crp-9r3c-p9vr |
   | OpenTelemetry core | 1.11 | 1.15.3 | moderate (2 advisories) |
   | `AWSSDK.Core` | 4.0.0 | 4.0.3.3 | low |
   | `zod` (frontend) | 3.23.8 | 4.6.6 | high, GHSA-mrhx-c7xc-m3w5 |

   CI now **fails** on any high or critical advisory (NuGet and npm) instead of only listing them.
2. **Customer accounts could appear in Access Management.** For Super Admin, the list included
   every account, so a customer's account could have been given staff permissions. The access
   guard now leaves customer accounts out of Access Management and User Management entirely
   (`AccessGrantGuard.ManageableUsers`). This is covered by the API tests (`CUS-005`).
3. **Customer photos and designs were visible to staff.** Fixed in #40: only the customer and the
   assigned designer get links. See the module map.
4. Semgrep flagged `CodeGenerator` for SQL built from a string. This is a **false positive**: the
   sequence name must match `^[a-z][a-z0-9-]*$` and must exist in the EF model. The three pnpm
   hardening hints (`minimumReleaseAge`, `trustPolicy`, `blockExoticSubdeps`) need pnpm 10; the
   repo uses pnpm 9.
5. gitleaks found no secrets in any commit. Development secrets in `appsettings.Development.json`
   are dev-only values (the fake gateway refuses to start outside Development, and so does the
   fixed sign-in code).

### Reliability
- **41 public methods used arguments without a null check** (CA1062). Each now has a guard
  (`ArgumentNullException.ThrowIfNull`, or `?? throw` in expression-bodied members).
- **client-web set React state directly inside an effect** (`react-hooks/set-state-in-effect`).
  It now derives the ID-proof link from the dealer shown, so a stale link can't show for another
  dealer.
- Path matching for the Swagger security header now states its comparison (CA1307). The push
  sender handles a missing error code explicitly (CA1508).

### Maintainability
- **Access Management had business logic in the API layer**: the endpoints queried and wrote the
  identity database directly. It now sits behind an application port, `IAccessManagement`
  (Application), implemented by `IdentityAccessManagement` (Infrastructure). The endpoints are
  thin, as everywhere else, and the HTTP contract is unchanged.
- **`SearchOrdersSpec` had complexity 49.** It is split into one method per filter, and the
  overdue rule is built once and negated for "on time" instead of being written twice.
- **Duplicated audit fields in 15 aggregates.** The new `AuditableAggregate` and
  `SoftDeletableAggregate` base classes (BuildingBlocks.Abstractions) hold them once; the database
  model is unchanged.
- **Duplicated CSV import in clients and dealers.** It moved to `PartnerServiceBase.ImportRowsAsync`
  (the template method: each service only says how a row becomes a partner).
- **Duplicated product projection** between the admin product list and the storefront: one
  `ProductProjection.Row` serves both.
- Hot-path logging (the log sender, the browser log relay, customer sign-in) now checks the log
  level before computing arguments (CA1873).

### Analyzer rules: the quality profile
Rules that contradict a deliberate design decision are set in `.editorconfig`, each with its reason.
Examples:
- internal types created by DI and EF Core;
- domain exceptions that always carry an error code;
- marker interfaces;
- lower-case email normalisation;
- options classes that bind lists from configuration.

The 16 warnings left are:
- 14 × CA1873, logging on startup and background-job paths, where the cost doesn't matter;
- CA2000 on a `Meter`, a false positive (its lifetime is owned by `IMeterFactory`);
- CA1031 in the Redis health check, which must report any failure as "unhealthy".

## Architecture rules (now enforced)

`scripts/architecture-check.py` runs first in the CI backend job and fails the build on any of
these:
1. A module's **Domain** references only `BuildingBlocks.Abstractions`.
2. A module's **Contracts** reference nothing.
3. A module's **Application** references its Domain and Contracts, building blocks and other modules'
   **Contracts** only; never Infrastructure, Api or a host.
4. **Infrastructure and Api** reach other modules only through their Contracts.
5. **Building blocks** never reference a module.
6. Nothing references a **host**.
7. No reference **cycles**; every project is in the solution.

Today: 62 projects, 208 references, 0 violations.

## Architecture principles and design patterns in the code

| Principle or pattern | Where |
|---|---|
| Modular monolith, one bounded context per module | `src/Backend/Modules/*` (10 modules), each with its own schema and DbContext |
| Clean Architecture (Domain, Application, Infrastructure, Api, Contracts) | every module; enforced by the architecture check |
| Ports and adapters (dependency inversion) | ports in Application (`ICustomerAccounts`, `IOtpSender`, `IAccessManagement`, `IPartnerAccounts`), adapters in Infrastructure |
| Domain-driven design: aggregates, entities, value objects, invariants | `IAggregateRoot`; `Order.Confirm`, `DesignRequest.IsReferenceVisibleTo`; `Pincode`, `PhoneNumber`, `Discount`; `DomainException` |
| Generic repository, unit of work per module, specification | `IRepository<T>`, `I*UnitOfWork`, `Specification<T>` with SQL projections |
| CQRS-style reads | read specifications project straight to DTOs (`ApplySelector`, `AsNoTracking`); writes go through aggregates |
| Strategy and adapter | `IPaymentGateway` (None, Fake, a real gateway later), `IMessageSender` per channel (Log, SES, SNS, Meta WhatsApp, Expo), `IFileStorageService` (S3, Disk) |
| Template method | `PartnerServiceBase` (client and dealer services), `AuditableDbContext` |
| Interceptor | `AuditSaveChangesInterceptor` (audit trail), `ValidationFilter` (request validation) |
| Transactional outbox, competing consumers | `NoticeDelivery` plus `DeliveryDispatcher` (UPDLOCK/READPAST and a lease) |
| Background queue | `IMessageQueue` for short-lived messages such as one-time codes |
| Plug-in registry, idempotent handlers | `IPaymentTarget` (orders, packages): a captured payment is handed over until fulfilled |
| Factory methods | `Order.Place`, `Customer.Register`, `Payment.Start`, `OtpChallenge.Issue` |
| Options pattern with startup validation | every module's `*Options` plus `ValidateOnStart` and `IValidateOptions` |
| Multi-tenancy, fail closed | global query filter plus write guard (`AuditableDbContext`); explicit `ITenantScope` for tenant-less callers |
| Least privilege | permission per action (`Permissions.*`), roles from configuration, the access guard |
| Defence in depth | rate limits, lockout, refresh-token rotation and reuse detection, hashed one-time codes, private files with 15-minute signed links, security headers, validated input |
| Observability | OpenTelemetry traces and metrics, `LoggerMessage` structured logs, security events, audit trail, health checks |
| SOLID | single-purpose services and specifications; extension through new strategies and targets; ports in the core, implementations at the edge |

## Open (by decision or for the next phase)

- **Frontend duplication** (most of the 6.57%): each demo app has its own copy of the UI
  components, theme provider, error boundary and icon script. The fix is a shared `@dekovino/ui`
  package, best done when the apps are connected to the API (the next phase).
- **No unit or integration test projects**, as agreed. SonarQube would report 0% line coverage;
  the API tests (992 cases over all 194 endpoints) run on every pull request instead.
- Semgrep can't parse some newer C# syntax (primary constructors, collection expressions) in 26
  files. The .NET analyzers cover those files.
