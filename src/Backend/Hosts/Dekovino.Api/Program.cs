using Dekovino.Api.SystemStatus;
using Dekovino.Api.Auditing;
using Dekovino.Api.Database;
using Dekovino.Api.Database.SampleData;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Api.DependencyInjection;
using Dekovino.BuildingBlocks.Api.Overview;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Auditing.DependencyInjection;
using Dekovino.BuildingBlocks.Caching.DependencyInjection;
using Dekovino.BuildingBlocks.Messaging.DependencyInjection;
using Dekovino.BuildingBlocks.Observability.DependencyInjection;
using Dekovino.BuildingBlocks.Observability.HealthChecks;
using Dekovino.BuildingBlocks.Payments.DependencyInjection;
using Dekovino.BuildingBlocks.Persistence.EFCore.Configuration;
using Dekovino.BuildingBlocks.Security.DependencyInjection;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.BuildingBlocks.Storage.DependencyInjection;
using Dekovino.BuildingBlocks.Storage.Http;
using Dekovino.Access.Api;
using Dekovino.Billing.Api;
using Dekovino.Catalogue.Api;
using Dekovino.Customers.Api;
using Dekovino.Engagement.Api;
using Dekovino.Marketing.Api;
using Dekovino.Notifications.Api;
using Dekovino.Ordering.Api;
using Dekovino.Partners.Api;
using Dekovino.Serviceability.Api;

var builder = WebApplication.CreateBuilder(args);

// Deployed environments inject the DB password separately (Database__Password).
builder.Configuration.AddDatabasePassword();

// ---- Observability (logs/traces/metrics -> OTLP/CloudWatch; settings in "Observability") ----
builder.AddPlatformObservability();

// ---- Time: one UTC clock for audit stamps, tokens and storage expiries ----
builder.Services.AddSingleton<IClock, SystemClock>();
// "Today" for access-validity dates, in the business's time (Platform:UtcOffsetMinutes).
var utcOffset = TimeSpan.FromMinutes(builder.Configuration.GetValue<int?>("Platform:UtcOffsetMinutes")
    ?? throw new InvalidOperationException("Platform:UtcOffsetMinutes is not configured."));
builder.Services.AddSingleton<IBusinessCalendar>(sp => new FixedOffsetBusinessCalendar(sp.GetRequiredService<IClock>(), utcOffset));

// ---- Shared cross-cutting HTTP concerns (incl. OpenAPI/Swagger) ----
builder.Services.AddPlatformApi(builder.Configuration, documentTitle: "Dekovino API");

// ---- Security (JWT bearer + permission-based authorization) ----
builder.Services.AddPlatformSecurity(builder.Configuration);

// ---- Caching (Redis / ElastiCache) and Storage (S3) ----
builder.Services.AddPlatformCaching(builder.Configuration);
builder.Services.AddPlatformStorage(builder.Configuration);

// ---- Messaging (email, SMS, WhatsApp, push; provider per channel in "Messaging") ----
// Requests only queue messages (Notifications outbox); the delivery dispatcher sends them in
// the background: in the Worker in AWS, in this host when Notifications:Delivery:Enabled.
builder.Services.AddPlatformMessaging(builder.Configuration);

// ---- Payments (gateway chosen by Payments:Provider; synchronous with the checkout) ----
builder.Services.AddPlatformPayments(builder.Configuration);

// ---- Auditing (transactional audit trail + retention (Audit:RetentionDays, 90 days)) ----
builder.Services.AddPlatformAuditing(builder.Configuration);
builder.Services.AddScoped<IAuditContext, HttpAuditContext>();

// ---- Business modules ----
builder.Services.AddAccessModule(builder.Configuration);  // auth + access management
builder.Services.AddServiceabilityModule(builder.Configuration);
builder.Services.AddPartnersModule(builder.Configuration);   // clients, dealers
builder.Services.AddCatalogueModule(builder.Configuration);  // categories, brands, products, banners, e-catalogues
builder.Services.AddMarketingModule(builder.Configuration);  // promo codes, discounted ranges
builder.Services.AddBillingModule(builder.Configuration);    // package prices
builder.Services.AddOrderingModule(builder.Configuration);   // order console, billing queue
builder.Services.AddEngagementModule(builder.Configuration); // custom designs, enquiries
builder.Services.AddNotificationsModule(builder.Configuration); // notification log
builder.Services.AddCustomersModule(builder.Configuration); // customer sign-in, account, addresses, wishlist
builder.Services.AddSystemStatus(builder.Configuration); // System health: job, activity, security and error views, alerts

var app = builder.Build();

// ---- Deployment migration step: `dotnet Dekovino.Api.dll migrate` applies migrations and exits ----
if (DatabaseMigrator.IsMigrateCommand(args))
{
    await app.MigrateDatabaseAsync();
    await app.SyncIdentityAsync();
    return;
}

// ---- Database bootstrap (no-op unless Database:AutoInitialize; never in Production) ----
await app.InitializeDevelopmentDatabaseAsync();

// ---- Permissions, Super Administrator role and first admin (every environment, idempotent) ----
await app.SyncIdentityAsync();

// ---- Sample data for testing (Database:SeedSampleData; never in Production) ----
await app.SeedSampleDataAsync();

// ---- Shared middleware pipeline (exception handling, headers, auth, Swagger, health) ----
app.UsePlatformApi();

// ---- Probes: /health/live (process) and /health/ready (database, cache) ----
app.MapPlatformHealthChecks();

// ---- Module endpoints ----
app.MapAccessModule();
app.MapServiceabilityModule();
app.MapPartnersModule();
app.MapCatalogueModule();
app.MapMarketingModule();
app.MapBillingModule();
app.MapOrderingModule();
app.MapEngagementModule();
app.MapNotificationsModule();
app.MapCustomersModule();
app.MapSystemStatusEndpoints();
app.MapOverviewEndpoints(Permissions.SuperAdmin.OverviewView); // counts from every module's IOverviewProvider
app.MapClientOverviewEndpoints(Permissions.Client.OverviewView); // the client portal's own counts (Overview:Client)
app.MapDesignerOverviewEndpoints(Permissions.Designer.WorkspaceView); // the designer's work desk (Overview:Designer)
app.MapDealerOverviewEndpoints(Permissions.Dealer.WorkspaceView); // the dealer app's overview (Overview:Dealer)
app.MapFileUploadEndpoints();

await app.RunAsync();

/// <summary>Exposed for integration-test hosting (WebApplicationFactory).</summary>
public partial class Program;
