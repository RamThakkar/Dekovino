# Logging, monitoring and alerts

How the backend reports what it is doing, and how operators find out when
something is wrong. Every value below is configuration; nothing needs a code
change to tune.

## Signals and where they go

| Signal | Produced by | Destination in AWS |
|---|---|---|
| Logs | `ILogger`, JSON console formatter (`Logging:Console`) | CloudWatch Logs `/ecs/<env>/api`, `/ecs/<env>/worker` |
| Traces | OpenTelemetry (ASP.NET Core, HttpClient, SqlClient) | ADOT sidecar → X-Ray |
| Metrics | OpenTelemetry (runtime, HTTP, `Dekovino.*` meters such as `Dekovino.Cache`) | ADOT sidecar → CloudWatch (EMF) |
| Alarms | CloudWatch metric filters on log event ids, AWS service metrics | SNS topic `<env>-alerts` |

Each ECS task runs an AWS Distro for OpenTelemetry collector next to the app
(`infra/modules/ecs`, variables `otel_collector_image` and `otel_collector_config`).
The app sends OTLP to `http://localhost:4317`. Logs go to CloudWatch through the
console (one JSON object per line), not through the collector.

## What every log line carries

| Field | Source |
|---|---|
| `CorrelationId` | `X-Correlation-Id` request header if it is 1–64 characters of `[A-Za-z0-9._-]`, otherwise a new id. Echoed on the response and stored on audit rows |
| `UserId`, `TenantId` | the signed-in caller (ids only, never names or emails) |
| `TraceId`, `SpanId` | the OpenTelemetry trace; the same 32-hex `traceId` is in every error response |
| `EventId` | fixed ids for security and operational events (below) |

Query in CloudWatch Logs Insights, e.g.
`fields @timestamp, Message | filter State.CorrelationId = "<id>"` or
`filter EventId = 1002 | stats count() by bin(5m)`.

## Event ids

| Id | Event | Level | Alarm |
|---|---|---|---|
| 1001 | Sign-in succeeded | Information | |
| 1002 | Sign-in failed (`unknown_user`, `inactive`, `locked_out`, `bad_password`) | Warning | `sign-in-failures` above `sign_in_failure_threshold` |
| 1003 | Account locked out | Warning | `account-lockouts` above `account_lockout_threshold` |
| 1004 | Refresh token reuse (session revoked) | Warning | `refresh-token-reuse`, any occurrence |
| 1005 | Signed out | Information | |
| 1006 | Access changed (roles/overrides saved, sessions revoked) | Information | |
| 2001 | Backup verification failed | Error | `backup-verification-failed`, any occurrence |
| 2002 | Failed background jobs above threshold | Warning | `failed-jobs`, any occurrence |

Defined in `BuildingBlocks.Identity/Services/SecurityEvents.cs` and
`Hosts/Dekovino.Worker/WorkerEvents.cs`. A new event gets the next free id in its
range and, if it should page someone, an entry in `local.log_event_alarms`
(`infra/modules/observability/main.tf`). The `api-errors` and `worker-errors`
alarms count every Error/Critical line.

## Health probes

| Path | Checks | Used by |
|---|---|---|
| `/health/live` | none: the process answers | liveness |
| `/health/ready` | every check tagged `ready`: each module database, Redis (degraded only), Hangfire storage (worker) | ALB target group |

The body lists each check's status and duration. Failure details are logged, not returned.

## Backups

The worker's `BackupVerificationJob` (`Worker:BackupVerificationCron`) asks RDS
whether automated backups are on, how far point-in-time restore reaches
(`Backup:MaxRestoreLagMinutes`) and how old the newest automated snapshot is
(`Backup:MaxSnapshotAgeHours`). A failure logs event 2001. Terraform sets
`Backup__Enabled` and `Backup__DbInstanceIdentifier`; locally it is off.

## Configuration keys

| Section | Keys |
|---|---|
| `Observability` | `ServiceName`, `ServiceVersion` (Terraform: image tag), `OtlpEndpoint`, `TraceSampleRatio` (0–1, parent-based), `UntracedPathPrefixes`, `RecordSqlText` (on in Development only) |
| `Logging:Console` | `FormatterName` (`json` deployed, `simple` locally), `FormatterOptions` |
| `Api:ClientLogs` | `Enabled`, `MaxMessageLength`, `MaxFieldLength`, `PermitPerMinute` |
| `Api:Hsts` | `MaxAgeDays`, `IncludeSubDomains` |
| `Api` | `MaxRequestBodyBytes` (all request bodies), `RequestTimeoutSeconds` (504 after this; file transfers exempt), `RateLimit:PermitPerMinute`, `RateLimit:AuthPermitPerMinute`, `RateLimit:ExemptNetworks` (CIDR list not limited, for load tests; empty by default) |
| `Kestrel:Limits` | `MaxConcurrentConnections`, `MaxConcurrentUpgradedConnections`, `MaxRequestHeaderCount`, `MaxRequestHeadersTotalSize`, `RequestHeadersTimeout`, `KeepAliveTimeout` |
| `IdentityPolicy` | password rules, `MaxFailedSignInAttempts`, `LockoutMinutes` |
| `Database:SqlServer` | `MaxRetryCount`, `MaxRetryDelaySeconds`, `CommandTimeoutSeconds` |
| `Backup` | `Enabled`, `DbInstanceIdentifier`, `MaxSnapshotAgeHours`, `MaxRestoreLagMinutes` |
| `Worker` | job schedules, `JobInvisibilityTimeoutMinutes`, `StorageCommandTimeoutMinutes`, `FailedJobAlertThreshold` |

## Browser logs

The frontends post errors to `POST /api/client-logs`. The endpoint is anonymous,
so it has its own per-IP limit, strips control characters (no forged log lines),
caps lengths, and lets anonymous callers log at most Warning so they cannot set off
error alarms.
