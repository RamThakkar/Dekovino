using Dekovino.Notifications.Application.Delivery;
using Dekovino.Notifications.Contracts;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.Options;

namespace Dekovino.Api.SystemStatus;

/// <summary>Settings for the alert watcher (<c>SystemAlerts</c>).</summary>
public sealed class SystemAlertOptions
{
    public const string SectionName = "SystemAlerts";

    public bool Enabled { get; set; } = true;

    /// <summary>How often the platform is checked.</summary>
    public int CheckEveryMinutes { get; set; } = 5;

    /// <summary>The same alert is not sent again within this many hours.</summary>
    public int RepeatAfterHours { get; set; } = 6;

    /// <summary>This many messages failing within the last hour raises an alert.</summary>
    public int FailedMessagesPerHour { get; set; } = 3;

    /// <summary>The worker is "stopped" when its last heartbeat is older than this.</summary>
    public int WorkerSilentMinutes { get; set; } = 3;
}

/// <summary>
/// Looks at the platform every few minutes and, when something is wrong, sends one alert to the admin contact (as a normal
/// "System alert" notice: bell, the Notifications page, and email when the admin contact email is set). The same problem
/// is not repeated within <see cref="SystemAlertOptions.RepeatAfterHours"/>, also after a restart. Checked: a failing
/// health check, messages waiting too long, many failed messages, and a silent background worker.
/// </summary>
public sealed partial class SystemAlertWatcher : BackgroundService
{
    private readonly IServiceScopeFactory _scopes;
    private readonly SystemStatusData _data;
    private readonly SystemAlertOptions _options;
    private readonly ILogger<SystemAlertWatcher> _logger;

    public SystemAlertWatcher(IServiceScopeFactory scopes, SystemStatusData data, IOptions<SystemAlertOptions> options, ILogger<SystemAlertWatcher> logger)
    {
        ArgumentNullException.ThrowIfNull(options);
        _scopes = scopes;
        _data = data;
        _options = options.Value;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!_options.Enabled || !_data.HasPlatformDatabase)
        {
            return;
        }

        // Let the platform finish starting before the first look.
        try
        {
            await Task.Delay(TimeSpan.FromMinutes(1), stoppingToken).ConfigureAwait(false);
            using var timer = new PeriodicTimer(TimeSpan.FromMinutes(Math.Max(1, _options.CheckEveryMinutes)));
            do
            {
                try
                {
                    await CheckOnceAsync(stoppingToken).ConfigureAwait(false);
                }
                catch (Exception exception) when (exception is not OperationCanceledException)
                {
                    CheckFailed(_logger, exception);
                }
            }
            while (await timer.WaitForNextTickAsync(stoppingToken).ConfigureAwait(false));
        }
        catch (OperationCanceledException)
        {
            // Shutting down.
        }
    }

    internal async Task CheckOnceAsync(CancellationToken cancellationToken)
    {
        await using var scope = _scopes.CreateAsyncScope();
        var problems = new List<(string Key, string Title, string Detail)>();

        var health = await scope.ServiceProvider.GetRequiredService<HealthCheckService>()
            .CheckHealthAsync(check => check.Tags.Contains("ready"), cancellationToken).ConfigureAwait(false);
        var down = health.Entries.Where(e => e.Value.Status == HealthStatus.Unhealthy).Select(e => e.Key).Order().ToList();
        if (down.Count > 0)
        {
            problems.Add(("health", "A platform check is failing", $"Not working: {string.Join(", ", down)}. Open System health in the Admin console."));
        }

        var summary = await scope.ServiceProvider.GetRequiredService<DeliveryMonitor>().SummaryAsync(cancellationToken).ConfigureAwait(false);
        if (summary.Overdue > 0)
        {
            problems.Add(("overdue", $"{summary.Overdue} message(s) are waiting too long", "Emails, SMS or WhatsApp are not being picked up. The background worker may be stopped or sending switched off."));
        }

        var failedLastHour = await scope.ServiceProvider.GetRequiredService<DeliveryMonitor>().FailedSinceAsync(DateTimeOffset.UtcNow.AddHours(-1), cancellationToken).ConfigureAwait(false);
        if (failedLastHour >= _options.FailedMessagesPerHour)
        {
            problems.Add(("failed", $"{failedLastHour} messages failed in the last hour", "Open System health, Messages, to see the errors and retry them."));
        }

        var jobs = await _data.JobsAsync(cancellationToken).ConfigureAwait(false);
        if (jobs.Available && (jobs.LastWorkerHeartbeatUtc is null || DateTimeOffset.UtcNow - jobs.LastWorkerHeartbeatUtc > TimeSpan.FromMinutes(Math.Max(1, _options.WorkerSilentMinutes))))
        {
            problems.Add(("worker", "The background worker is not responding", "No heartbeat from the worker recently. Messages and scheduled jobs will not run until it is back."));
        }

        var notices = scope.ServiceProvider.GetRequiredService<INotificationLog>();
        foreach (var (key, title, detail) in problems)
        {
            var last = await _data.LastEventAtAsync("Alert", key, cancellationToken).ConfigureAwait(false);
            if (last is { } sent && DateTimeOffset.UtcNow - sent < TimeSpan.FromHours(Math.Max(1, _options.RepeatAfterHours)))
            {
                continue;
            }

            await notices.LogAsync(new NoticeEntry("system-alert", title, "Platform admin", "system", Guid.NewGuid(), null, detail), cancellationToken).ConfigureAwait(false);
            await _data.AddEventAsync("Alert", "Warning", null, $"{title}. {detail}", key, cancellationToken).ConfigureAwait(false);
        }
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "The system alert check failed.")]
    private static partial void CheckFailed(ILogger logger, Exception exception);
}
