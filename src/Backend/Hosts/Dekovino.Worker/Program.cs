using Amazon.RDS;
using Dekovino.BuildingBlocks.Abstractions.Diagnostics;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Auditing.DependencyInjection;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Messaging.DependencyInjection;
using Dekovino.BuildingBlocks.Observability.DependencyInjection;
using Dekovino.BuildingBlocks.Observability.HealthChecks;
using Dekovino.BuildingBlocks.Persistence.EFCore.Configuration;
using Dekovino.BuildingBlocks.Storage.DependencyInjection;
using Dekovino.Notifications.Infrastructure.DependencyInjection;
using Dekovino.Serviceability.Infrastructure.DependencyInjection;
using Dekovino.Worker.HealthChecks;
using Dekovino.Worker.Jobs;
using Dekovino.Worker.Services;
using Dekovino.Worker;
using Hangfire;
using Hangfire.PostgreSql;

var builder = WebApplication.CreateBuilder(args);

// Deployed environments inject the DB password separately (Database__Password).
builder.Configuration.AddDatabasePassword();

// Telemetry settings (service name, OTLP endpoint, sampling) come from "Observability".
builder.AddPlatformObservability();

builder.Services.AddOptions<WorkerOptions>()
    .Bind(builder.Configuration.GetSection(WorkerOptions.SectionName))
    .ValidateDataAnnotations()
    .ValidateOnStart();

// Shared services the jobs depend on.
builder.Services.AddSingleton<IClock, SystemClock>();
// The worker runs as the system identity (no HTTP user). Audit/tenant come from
// this system current-user so background DB changes are still attributed.
builder.Services.AddSingleton<ICurrentUser, SystemCurrentUser>();
builder.Services.AddScoped<IAuditContext, WorkerAuditContext>();

// Building blocks reused by jobs (no business logic duplicated here).
builder.Services.AddPlatformAuditing(builder.Configuration);
builder.Services.AddPlatformStorage(builder.Configuration);
builder.Services.AddServiceabilityInfrastructure(builder.Configuration); // provides the audit DbContext + retention

// Notification delivery: the outbox dispatcher sends queued email, SMS, WhatsApp and push
// messages in the background (Notifications:Delivery, providers in Messaging).
builder.Services.AddPlatformMessaging(builder.Configuration);
builder.Services.AddNotificationsInfrastructure(builder.Configuration);

builder.Services.AddOptions<BackupOptions>()
    .Bind(builder.Configuration.GetSection(BackupOptions.SectionName))
    .ValidateDataAnnotations()
    .Validate(o => !o.Enabled || !string.IsNullOrWhiteSpace(o.DbInstanceIdentifier),
        "Backup:DbInstanceIdentifier is required when Backup:Enabled is true.")
    .ValidateOnStart();
builder.Services.AddAWSService<IAmazonRDS>(); // credentials from the ECS task role
builder.Services.AddScoped<IBackupVerifier, RdsBackupVerifier>();

// Jobs.
builder.Services.AddScoped<AuditRetentionJob>();
builder.Services.AddScoped<NoticeRetentionJob>();
builder.Services.AddScoped<TempFileCleanupJob>();
builder.Services.AddScoped<BackupVerificationJob>();
builder.Services.AddScoped<FailedJobMonitorJob>();

// Hangfire with PostgreSQL storage (its own database, tables created on first start).
var hangfireConnection = builder.Configuration.GetRequiredConnectionString("HangfireDb");
var workerOptions = builder.Configuration.GetSection(WorkerOptions.SectionName).Get<WorkerOptions>()
    ?? new WorkerOptions();

builder.Services.AddHangfire(config => config
    .SetDataCompatibilityLevel(CompatibilityLevel.Version_180)
    .UseSimpleAssemblyNameTypeSerializer()
    .UseRecommendedSerializerSettings()
    .UsePostgreSqlStorage(storage => storage.UseNpgsqlConnection(hangfireConnection), new PostgreSqlStorageOptions
    {
        InvisibilityTimeout = TimeSpan.FromMinutes(workerOptions.JobInvisibilityTimeoutMinutes),
        DistributedLockTimeout = TimeSpan.FromMinutes(workerOptions.StorageCommandTimeoutMinutes),
        QueuePollInterval = TimeSpan.FromSeconds(5),
        PrepareSchemaIfNecessary = true,
    }));

builder.Services.AddHangfireServer(options =>
{
    options.WorkerCount = workerOptions.WorkerCount;
    options.ServerName = $"{builder.Configuration["Observability:ServiceName"]}:{Environment.MachineName}";
});

builder.Services.AddHealthChecks()
    .AddCheck<HangfireStorageHealthCheck>("hangfire", tags: [HealthCheckTags.Ready]);

var app = builder.Build();

// Hangfire dashboard: local development only. Outside Development it is not
// mapped at all (and the worker's security group has no ingress), so jobs can't
// be triggered, deleted or inspected over the network. In Development the
// localhost-only filter is relaxed so the dashboard works through Docker port
// mapping (deploy/local/docker-compose.yml).
if (app.Environment.IsDevelopment())
{
    app.UseHangfireDashboard("/hangfire", new DashboardOptions { Authorization = [] });
}

app.MapPlatformHealthChecks();

// Register recurring jobs (idempotent across replicas).
using (var scope = app.Services.CreateScope())
{
    var manager = scope.ServiceProvider.GetRequiredService<IRecurringJobManager>();
    RecurringJobRegistrar.Register(manager, workerOptions);
}

await app.RunAsync();
