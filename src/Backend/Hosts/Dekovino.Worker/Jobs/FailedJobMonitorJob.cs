using Hangfire;
using Hangfire.Storage;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.Worker.Jobs;

/// <summary>
/// Monitors Hangfire's failed-job queue and logs a WARNING (CloudWatch-alarmable)
/// when the backlog exceeds the configured threshold, so failing background work
/// is surfaced to operators rather than piling up unnoticed.
/// </summary>
[DisableConcurrentExecution(timeoutInSeconds: 60)]
public sealed class FailedJobMonitorJob
{
    public const string JobId = "failed-job-monitor";

    private readonly WorkerOptions _options;
    private readonly ILogger<FailedJobMonitorJob> _logger;

    public FailedJobMonitorJob(IOptions<WorkerOptions> options, ILogger<FailedJobMonitorJob> logger)
    {
        _options = options.Value;
        _logger = logger;
    }

    public Task ExecuteAsync()
    {
        var monitor = JobStorage.Current.GetMonitoringApi();
        var failedCount = monitor.FailedCount();

        if (failedCount >= _options.FailedJobAlertThreshold)
        {
            _logger.LogWarning(
                "FailedJobMonitor: {FailedCount} failed jobs (threshold {Threshold}).",
                failedCount, _options.FailedJobAlertThreshold);
        }
        else
        {
            _logger.LogDebug("FailedJobMonitor: {FailedCount} failed jobs.", failedCount);
        }

        return Task.CompletedTask;
    }
}
