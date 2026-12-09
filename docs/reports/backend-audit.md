# Backend audit (December 2026)

**Target:** the six web frontends are deployed separately (each with its own S3 bucket and
CloudFront domain), and two mobile apps (iOS and Android) call the same API.

**Method:** the code was read, and the most important findings were re-checked by hand. The
backend compiles (`dotnet build`, 0 errors), but nothing has run against a database yet.
Paths are relative to `src/Backend` unless they start with `infra/` or `deploy/`.

**Severity:**
- **P0:** must be fixed before any shared or public environment.
- **P1:** needed for separate web apps and mobile.
- **P2:** hardening and cleanup.

---

## Summary

The structure is sound. Every business area is its own module (Api, Application, Domain and
Infrastructure), shared concerns live in building blocks, and every endpoint requires a signed-in
user unless it opts out. JWT access tokens are paired with hashed, rotated refresh tokens. Errors
use RFC 7807, the audit trail is written in the same transaction as the change, and the
infrastructure uses private networking and encryption.

The gaps are in three areas:

1. **Security controls that look present but do not take effect.**
   - The rate limiter applies only to the client-log endpoint.
   - The tenant filter lets callers without a tenant see every tenant's data.
   - The Hangfire dashboard has no authorization.
2. **Identity is designed for one web admin app, not for six web apps plus two mobile apps.**
   - There is no app or client separation, no OTP login, no device sessions and no push tokens.
3. **Deployment would not work as written.**
   - The ECS health check would fail.
   - CORS origins are not set.
   - The frontends don't receive the API URL.
   - There are no migrations.

Only two business modules exist: Access, and SuperAdmin (which holds pincodes only). Catalogue,
brands, dealers, orders, enquiries, design requests, notifications and payments are still to be
built. That makes now the cheapest time to fix the foundations.

---

## P0: fix before any shared environment

| # | Finding | Where | Fix |
|---|---|---|---|
| 1 | **The ECS container health check always fails.** The API image is `aspnet:*-noble-chiseled`, which has no shell and no `wget`, but the task health check runs `CMD-SHELL wget ...`. ECS would keep restarting the tasks. | `infra/modules/ecs/main.tf:254-260`, `deploy/docker/api.Dockerfile:30` | Rely on the ALB target-group health check, or ship a small health-probe binary in the image. |
| 2 | **The Hangfire dashboard has no authorization.** `Authorization = []` removes Hangfire's default local-only filter. Anyone who can reach the worker can trigger, delete or inspect jobs. The worker shares the API's security group. | `Hosts/Dekovino.Worker/Program.cs:77-81`, `infra/modules/network/main.tf:127-146` | Add an authorization filter (admin JWT), or don't map the dashboard outside Development. Give the worker its own security group with no ingress. |
| 3 | **The database password is in plain ECS environment variables and in Terraform state.** Connection strings interpolate the secret value into `api_environment` and `worker_environment`. | `infra/environments/*/main.tf` (`ConnectionStrings__*`) | Store each connection string as a Secrets Manager secret and inject it through `container_secrets`, as the JWT key already is. Use RDS-managed master passwords. |
| 4 | **The tenant filter fails open.** The filter is `currentTenant == null OR e.TenantId == currentTenant`. Any caller without a tenant claim sees every tenant's rows, including customers, mobile users, the worker and anonymous callers. No entity uses `ITenantOwned` yet, so the filter has never run. | `BuildingBlocks/...Persistence.EFCore/Context/AuditableDbContext.cs:99-113` | Make cross-tenant access explicit (`ICurrentUser.IsPlatformScope`) and fail closed otherwise. Use EF's documented filter form. Add a two-tenant integration test. |
| 5 | **Writes are not tenant-checked.** `StampTenant` only fills an empty `TenantId` and never rejects a mismatch. `GetByIdAsync` uses `FindAsync`, which can return an already-tracked entity without applying the filters. | `AuditableDbContext.cs:132-140`, `Repository.cs:33-34` | Throw in `SaveChanges` when an entity's tenant differs from the caller's. Use a filtered `FirstOrDefaultAsync` for `GetByIdAsync`. |
| 6 | **There is no brute-force protection on sign-in, and rate limiting barely applies.** See the bullets below the table. | `BuildingBlocks/...Api/DependencyInjection/PlatformApiExtensions.cs:59-79,101-114`, `Modules/Access/.../AuthEndpoints.cs:25-27` | Call `UseForwardedHeaders` first, with the VPC as a known network. Move `UseRateLimiter` after authentication. Add a global limiter plus strict per-IP and per-account policies on `/api/auth/*`. Add a WAF rate rule (see #20). |
| 7 | **Privilege escalation in access management.** A user with `SuperAdmin.Access.Manage` can grant any role, including Super Administrator, to anyone, including themselves. Nothing stops removing the last admin. User lists and edits are not scoped by tenant. | `Modules/Access/.../AccessManagementEndpoints.cs:27,47-59,121-192` | Block self-edits. Require the grantor to hold what they grant. Protect system roles and the last admin. Scope by tenant unless the caller has platform scope. Write security audit events. |
| 8 | **Refresh tokens have weak lifecycle checks.** See the bullets below the table. | `BuildingBlocks/...Identity/Services/TokenService.cs:87-106` | Re-check user status and lockout on refresh. Add `FamilyId` and `ReplacedById`, and revoke the family on reuse. Rotate with a conditional update and check the affected row count. |
| 9 | **There are no EF migrations.** Staging and production have no schema to apply. The audit table is mapped inside `SuperAdminDbContext`, so every new module context that maps it will conflict. | `Modules/SuperAdmin/...Infrastructure`, `BuildingBlocks/...Identity/Persistence` | Create the initial migrations for both contexts. Give the audit table one owning context. Add a "no pending model changes" check to CI, and a migration job to the deployment. |
| 10 | **CORS origins are never set for any deployed environment.** `Api:AllowedOrigins` is empty in the base settings, and no Terraform environment sets it. All browser calls from the separate CloudFront domains would be blocked. | `Hosts/Dekovino.Api/appsettings.json:21`, `infra/environments/*/main.tf` | Pass `Api__AllowedOrigins__N` from the CDN or custom domains. Validate on start (HTTPS only, no `*`). Remove `AllowCredentials` while tokens travel in headers. Set the preflight max age. |

Details for #6:
- The only rate-limit policy is attached only to `/api/client-logs`, so login and refresh have none.
- `UseRateLimiter` runs before `UseAuthentication`, so every caller is partitioned by IP.
- Forwarded headers are not configured, so behind the ALB every caller shares the ALB's IP and one
  300-per-minute bucket.
- Account lockout is the only remaining control. It invites lockout attacks and does nothing
  against password spraying.

Details for #8:
- `RefreshAsync` does not re-check `IsActive` or lockout, so a deactivated user can keep
  refreshing.
- A replayed, already-revoked token is rejected, but the rest of its chain stays valid. There is
  no reuse detection, although `docs/architecture/authentication.md` says there is.
- Two parallel refreshes (common with mobile retries) can both succeed.

## P1: needed for separate web apps and two mobile apps

### Identity and sessions
| # | Finding | Fix |
|---|---|---|
| 11 | **Tokens are not tied to an app.** There is one audience, login takes only email and password, and no `client_id` or app claim exists. A dealer token is accepted by every endpoint, so isolation rests entirely on permissions. | Register the apps (super-admin, client, dealer, designer and customer web; customer and dealer mobile, or whichever two apps they are). Send `clientId` on login and refresh, allow-list user types per app, put the `app` (or `azp`) claim in the token, and check it in the policies. |
| 12 | **There is no mobile-number and OTP sign-in.** The customer flow in the approved design registers with a mobile number and pincode. Only email and password exist, and there is no user-type field (customer, dealer, client staff, designer, admin). | Add a user type and an OTP flow: request, verify, attempt limits, expiry, and an SMS provider abstraction. Decide whether customers are full Identity users or a lighter account. |
| 13 | **There are no device sessions.** The refresh token has no device, app, user agent or last-used time, so there is no session list, no per-device sign-out, and no "sign out everywhere" on password change. The 7-day refresh lifetime is short for mobile. | Add a session/device table that refresh tokens belong to. Use sliding expiry for mobile (for example 30–90 days, with a shorter idle timeout). Revoke all sessions on password change and deactivation. |
| 14 | **There is no push notification support.** There is no device-token registration endpoint, and no FCM or APNs (SNS) integration. `NotificationDispatcher` is a stub. | Add `POST /api/v1/devices` for push-token registration, an outbox (#18), and a dispatcher backed by SNS, FCM or APNs. |
| 15 | **JWTs are signed with a single HS256 key that can't be rotated.** Every service that validates tokens could also mint them. | Move to RS256 or ES256 with a `kid` and a published JWKS. Alternatively, support several validation keys so the key can rotate. |
| 16 | **Auth endpoints and docs have gaps.** There is no input validation on the login and refresh bodies. Login responds faster for unknown emails, which lets an attacker tell which emails exist. Logout doesn't check token ownership. There are no password reset, change-password or MFA endpoints. `docs/architecture/authentication.md` claims reuse detection, Secrets Manager key loading and mobile readiness, none of which the code has. | Validate the bodies. Do equal work for unknown and known users. Add the missing flows. Correct the document. |

### API contract (mobile apps can't be force-updated)
| # | Finding | Fix |
|---|---|---|
| 17 | **There is no API versioning.** Routes are `/api/super-admin/...` and the OpenAPI document is hardcoded to `v1`. | Use `/api/v1/...` from now on, through a shared versioned route-group helper, or adopt `Asp.Versioning`. Publish one OpenAPI document per version. |
| 18 | **There is no idempotency and no outbox.** Mobile apps retry on poor networks, so orders and payments need an `Idempotency-Key`. Order, payment and notification events have no outbox. | Add an idempotency filter backed by SQL or Redis. Add an outbox written in the same transaction, published by the worker. Build both before the orders and payments modules. |
| 19 | **The error contract is inconsistent.** Errors are mapped by exception type name. Malformed JSON (`BadHttpRequestException`), concurrency conflicts and unique-index violations all become 500. Validation errors come back in a different shape from other errors. There is no machine-readable `errorCode` for localised mobile messages. `UnauthorizedAccessException` maps to 403. | Map by type, using shared exceptions in `BuildingBlocks.Abstractions`. Add 400, 409 and 499 mappings. Return one shape for every error, with `errorCode` and `traceId` (the 32-hex id). |
| 20 | **Request handling has gaps.** Page size isn't enforced: the pincode endpoint accepts any `pageSize`, although `PageRequest.MaxPageSize = 100` exists. There is no shared validation filter. There is no shared JSON setup (enums as strings). There is no response compression, no request timeouts, no ETag or `If-Match` support (the rowversion exists but isn't exposed), and no `Cache-Control: no-store`. | Add shared endpoint filters (validation, paging) and a single JSON configuration. Enable compression and timeouts. Expose the concurrency version. |

### Platform and infrastructure
| # | Finding | Fix |
|---|---|---|
| 21 | **There's no WAF, no API domain, no autoscaling and no hosting for `customer-web`.** Mobile apps need a stable `api.<domain>`. There are no Route53 or ACM resources, no aliases are passed, and task counts are fixed. The frontend app list has no `customer-web` entry. | Add WAFv2 (managed rules plus a rate rule on `/api/v*/auth/*`), Route53 and ACM for the API and each frontend, target-tracking autoscaling, and a bucket and distribution for `customer-web`. Decide the fate of `end-user-web`. |
| 22 | **The frontends aren't wired to the API.** No app reads `VITE_API_BASE_URL`, and the Dockerfile doesn't pass the `VITE_APP_URL_*` persona links, which are needed once the apps live on separate domains. | Add the build arguments per environment from the CDN domains, and read the API URL in each app's startup code. |
| 23 | **There's no CDN for catalogue media.** Mobile apps need cached images and PDFs. The assets bucket has no CloudFront distribution and no CORS rule for presigned uploads. Presigned PUT URLs don't enforce a size limit or a tenant prefix, and accept raw keys. | Put CloudFront in front of the assets bucket. Use presigned POST with `content-length-range`. Build keys only through `ObjectKey` with the tenant prefix. Check uploads after they land. |
| 24 | **Health checks don't check anything.** `/health/live` and `/health/ready` run the same checks, there is no database check, and the worker registers no checks. | Liveness checks nothing. Readiness checks the database (and Hangfire's database in the worker), with Redis reported as degraded. Restrict `/health/ready` to internal callers. |
| 25 | **TLS to the database and Redis is weak.** `TrustServerCertificate=True` disables certificate checks to RDS, and Redis has no auth token. | Use the RDS CA bundle, and set the Redis `auth_token` through a secret. |
| 26 | **The client-log endpoint can be abused.** It is anonymous, only the message length is capped, and the other fields are unbounded. Kestrel's default 30 MB body limit applies. Anonymous callers can write `Error`-level logs, which can trigger alerts. | Cap the body at about 16 KB, clamp and sanitise every field, cap the level at Warning, and give it its own rate limit. |

## P2: hardening and cleanup
- **Logging and tracing.**
  - Validate `X-Correlation-Id`: at most 64 characters, from a safe character set.
  - Put the correlation middleware before the exception handler, so error logs carry the id.
  - Add HSTS. Set `AllowedHosts`.
  - Remove the `dk:prod:` Redis key prefix default from the base settings.
  - Validate `Jwt` and connection options on start in the API host.
  - OpenTelemetry exports nothing unless `OtlpEndpoint` is set. Add sampling, Redis and AWS
    instrumentation, register `CacheMetrics`, and filter health checks out of traces.
- **Audit trail.**
  - Identity changes (users, roles, permissions, sign-ins) aren't audited.
  - Redaction misses personal data (email, phone, address, GST/PAN).
  - `Update()` marks every column as modified, so the audit stores whole rows.
  - Retention is 10 days. Confirm this is enough for financial records.
- **Persistence.**
  - Add a rowversion by convention, not per entity.
  - Default reads to `AsNoTracking`.
  - Require an order on paged queries.
  - Split `IgnoreQueryFilters` into "include deleted" and "cross-tenant" (restricted).
  - Use one `IUnitOfWork` per module context; today the last registration wins.
- **Caching.** Guard `GetOrSetAsync` against cache stampedes. Remember that tenant scoping of
  keys is left to callers. Don't use the prefix scan for invalidation. Handle `JsonException`.
- **Worker.**
  - Add `[DisableConcurrentExecution]` to the recurring jobs.
  - Set the shutdown timeout to match Fargate's `stopTimeout`.
  - The backup-verification and notification jobs are stubs.
- **Infrastructure.**
  - Make `image_tag` required. Today it defaults to `latest` while ECR tags are immutable.
  - The secret-version data source fails on the first apply.
  - Narrow the IAM wildcards.
  - Add ALB access logs, `drop_invalid_header_fields` and deletion protection.
  - Use 90-day log retention in production.
  - Add alarms for the worker, unhealthy hosts, RDS connections and Redis memory.
  - Pin base images by digest.
  - Add a CloudFront response-headers policy, and a short TTL for `index.html`.
- **CI.** Add `dotnet test` once tests exist, IaC scanning (tfsec or checkov) and container
  scanning. Add the deployment pipeline later, with a migration step.

## What is done well
- Modular monolith layering (Domain, Application, Infrastructure, Api per module), with shared
  `AddPlatformApi()` and `UsePlatformApi()` so every host behaves the same.
- Every endpoint requires a signed-in user unless it opts out. Policies are permission-based, and
  explicit denies win over role grants.
- JWT validation checks the issuer, audience, signing key and lifetime, with bounded clock skew.
- Refresh tokens are random (48 bytes), stored only as SHA-256 hashes with a unique index, and
  rotated on use.
- Login returns the same 401 for every failure, and lockout is configured.
- RFC 7807 errors don't leak internals in production. Swagger is off in production.
- Audit rows are written atomically with the change, secrets are redacted, and retention deletes
  in batches.
- Execution strategy plus transactions in the unit of work. GUID v7 keys. Soft delete. A filtered
  unique index and a rowversion on pincodes.
- Redis degrades gracefully, with a 200 ms operation timeout and a Degraded health state.
- S3 objects are private and KMS-encrypted, and upload keys are GUID-based.
- Networking:
  - Private subnets.
  - RDS and Redis are reachable only from ECS.
  - The ALB redirects HTTP to HTTPS and uses a TLS 1.3 policy.
  - RDS is encrypted and Multi-AZ in production, with deletion protection, final snapshots and
    30-day backups.
  - ECR scans on push and uses immutable tags.
  - The ECS deployment circuit breaker rolls back failed deployments.
  - Images are chiseled and run as non-root.

## Suggested order of work
1. **Foundations sprint (P0):** items 1–10. Most are small, contained changes. Items 4, 5, 7 and 8
   need tests.
2. **Identity for many apps (P1, items 11–16):** app or client registration, user types, OTP
   sign-in, device sessions, push-token registration, and signing-key rotation.
3. **API contract (items 17–20):** move to `/api/v1`, a single error and paging contract,
   idempotency and the outbox. Build these before the catalogue, orders and payments modules.
4. **Deployment (items 21–26):** domains, WAF, autoscaling, `customer-web` hosting, the media CDN
   and real health checks.

   **Status (December 2026):** 21 is done (WAF, Route 53 and ACM for `api.` and the web apps,
   API autoscaling; the storefront is `end-user-web` on CloudFront). 22 is done (the deploy
   workflow builds each app with `VITE_API_BASE_URL`). 23 is done (media CloudFront and CORS).
   25 is half done: Redis now needs TLS and an auth token; the database
   (PostgreSQL since December 2026) uses `SSL Mode=Require`: encrypted, but the server
   certificate is not checked against the RDS CA bundle until it is added to the images. See
   [`docs/guides/aws-deployment.md`](../guides/aws-deployment.md).
5. **P2 hardening**, in parallel with feature work.
