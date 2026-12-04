using Dekovino.Api.Auditing;
using Dekovino.Api.Database;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Api.DependencyInjection;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Auditing.DependencyInjection;
using Dekovino.BuildingBlocks.Caching.DependencyInjection;
using Dekovino.BuildingBlocks.Observability.DependencyInjection;
using Dekovino.BuildingBlocks.Observability.HealthChecks;
using Dekovino.BuildingBlocks.Persistence.EFCore.Configuration;
using Dekovino.BuildingBlocks.Security.DependencyInjection;
using Dekovino.BuildingBlocks.Storage.DependencyInjection;
using Dekovino.BuildingBlocks.Storage.Http;
using Dekovino.Access.Api;
using Dekovino.SuperAdmin.Api;

var builder = WebApplication.CreateBuilder(args);

// Deployed environments inject the DB password separately (Database__Password).
builder.Configuration.AddDatabasePassword();

// ---- Observability (logs/traces/metrics -> OTLP/CloudWatch; settings in "Observability") ----
builder.AddPlatformObservability();

// ---- Time: one UTC clock for audit stamps, tokens and storage expiries ----
builder.Services.AddSingleton<IClock, SystemClock>();

// ---- Shared cross-cutting HTTP concerns (incl. OpenAPI/Swagger) ----
builder.Services.AddPlatformApi(builder.Configuration, documentTitle: "Dekovino API");

// ---- Security (JWT bearer + permission-based authorization) ----
builder.Services.AddPlatformSecurity(builder.Configuration);

// ---- Caching (Redis / ElastiCache) and Storage (S3) ----
builder.Services.AddPlatformCaching(builder.Configuration);
builder.Services.AddPlatformStorage(builder.Configuration);

// ---- Auditing (transactional audit trail + 10-day retention) ----
builder.Services.AddPlatformAuditing(builder.Configuration);
builder.Services.AddScoped<IAuditContext, HttpAuditContext>();

// ---- Business modules ----
builder.Services.AddAccessModule(builder.Configuration);  // auth + access management
builder.Services.AddSuperAdminModule(builder.Configuration);

var app = builder.Build();

// ---- Local-dev database bootstrap (no-op unless Development + Database:AutoInitialize) ----
await app.InitializeDevelopmentDatabaseAsync();

// ---- Shared middleware pipeline (exception handling, headers, auth, Swagger, health) ----
app.UsePlatformApi();

// ---- Probes: /health/live (process) and /health/ready (database, cache) ----
app.MapPlatformHealthChecks();

// ---- Module endpoints ----
app.MapAccessModule();
app.MapSuperAdminModule();
app.MapFileUploadEndpoints();

await app.RunAsync();

/// <summary>Exposed for integration-test hosting (WebApplicationFactory).</summary>
public partial class Program;
