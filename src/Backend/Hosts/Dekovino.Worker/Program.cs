using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Auditing.DependencyInjection;
using Dekovino.BuildingBlocks.Observability.DependencyInjection;
using Dekovino.BuildingBlocks.Storage.DependencyInjection;
using Dekovino.SuperAdmin.Infrastructure.DependencyInjection;
using Dekovino.Worker;
using Dekovino.Worker.Jobs;
using Dekovino.Worker.Services;
using Hangfire;
using Hangfire.SqlServer;

var builder = WebApplication.CreateBuilder(args);

const string ServiceName = "dekovino-worker";

builder.AddPlatformObservability(ServiceName);

builder.Services.AddOptions<WorkerOptions>()
    .Bind(builder.Configuration.GetSection(WorkerOptions.SectionName))
    .ValidateDataAnnotations()
    .ValidateOnStart();

// Shared services the jobs depend on.
builder.Services.AddSingleton<IClock, SystemClock>();
// The worker runs as the system identity (no HTTP user). Audit/tenant come from
// this system current-user so background DB changes are still attributed.
builder.Services.AddSingleton<ICurrentUser, SystemCurrentUser>();

// Building blocks reused by jobs (no business logic duplicated here).
builder.Services.AddPlatformAuditing(builder.Configuration);
builder.Services.AddPlatformStorage(builder.Configuration);
builder.Services.AddSuperAdminInfrastructure(builder.Configuration); // provides the audit DbContext + retention

builder.Services.AddScoped<INotificationDispatcher, LoggingNotificationDispatcher>();
builder.Services.AddScoped<IBackupVerifier, StubBackupVerifier>();

// Jobs.
builder.Services.AddScoped<AuditRetentionJob>();
builder.Services.AddScoped<TempFileCleanupJob>();
builder.Services.AddScoped<NotificationDispatchJob>();
builder.Services.AddScoped<BackupVerificationJob>();
builder.Services.AddScoped<FailedJobMonitorJob>();

// Hangfire with SQL Server storage.
var hangfireConnection = builder.Configuration.GetConnectionString("HangfireDb")
    ?? throw new InvalidOperationException("Connection string 'HangfireDb' is not configured.");

builder.Services.AddHangfire(config => config
    .SetDataCompatibilityLevel(CompatibilityLevel.Version_180)
    .UseSimpleAssemblyNameTypeSerializer()
    .UseRecommendedSerializerSettings()
    .UseSqlServerStorage(hangfireConnection, new SqlServerStorageOptions
    {
        // Resilient defaults for RDS SQL Server.
        CommandBatchMaxTimeout = TimeSpan.FromMinutes(5),
        SlidingInvisibilityTimeout = TimeSpan.FromMinutes(5),
        QueuePollInterval = TimeSpan.Zero,
        UseRecommendedIsolationLevel = true,
        DisableGlobalLocks = true,
    }));

var workerOptions = builder.Configuration.GetSection(WorkerOptions.SectionName).Get<WorkerOptions>()
    ?? new WorkerOptions();

builder.Services.AddHangfireServer(options =>
{
    options.WorkerCount = workerOptions.WorkerCount;
    options.ServerName = $"{ServiceName}:{Environment.MachineName}";
});

builder.Services.AddHealthChecks();

var app = builder.Build();

// Private dashboard (expose only on an internal port / behind auth in prod).
app.UseHangfireDashboard("/hangfire", new DashboardOptions
{
    // In prod, replace with an authorization filter; never expose publicly.
    Authorization = [],
});

app.MapHealthChecks("/health/live");
app.MapHealthChecks("/health/ready");

// Register recurring jobs (idempotent across replicas).
using (var scope = app.Services.CreateScope())
{
    var manager = scope.ServiceProvider.GetRequiredService<IRecurringJobManager>();
    RecurringJobRegistrar.Register(manager, workerOptions);
}

await app.RunAsync();
