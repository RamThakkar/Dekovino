using Microsoft.Extensions.Logging;

namespace Dekovino.Worker;

/// <summary>
/// Operational events with fixed ids, matched by CloudWatch metric filters and
/// alarms (<c>infra/modules/observability</c>). Ids 2000+ belong to the worker.
/// </summary>
public static partial class WorkerEvents
{
    public static class Ids
    {
        public const int BackupVerificationFailed = 2001;
        public const int FailedJobsAboveThreshold = 2002;
    }

    [LoggerMessage(EventId = Ids.BackupVerificationFailed, Level = LogLevel.Error,
        Message = "Backup verification failed: {Detail}")]
    public static partial void BackupVerificationFailed(ILogger logger, string detail);

    [LoggerMessage(EventId = Ids.FailedJobsAboveThreshold, Level = LogLevel.Warning,
        Message = "{FailedCount} failed background jobs (threshold {Threshold}).")]
    public static partial void FailedJobsAboveThreshold(ILogger logger, long failedCount, int threshold);
}
