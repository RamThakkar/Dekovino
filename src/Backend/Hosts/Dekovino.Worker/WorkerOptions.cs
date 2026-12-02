using System.ComponentModel.DataAnnotations;

namespace Dekovino.Worker;

/// <summary>
/// Validated worker configuration. Schedules are CRON expressions so operators
/// can tune cadence per environment without code changes. Bound from "Worker".
/// </summary>
public sealed class WorkerOptions
{
    public const string SectionName = "Worker";

    /// <summary>Max worker threads (bounds concurrency on this replica).</summary>
    [Range(1, 100)]
    public int WorkerCount { get; set; } = 5;

    /// <summary>Audit-retention cleanup. Default: every hour.</summary>
    public string AuditRetentionCron { get; set; } = "0 * * * *";

    /// <summary>Temporary-file cleanup in S3. Default: daily at 02:00 UTC.</summary>
    public string TempFileCleanupCron { get; set; } = "0 2 * * *";

    /// <summary>Notification dispatch sweep. Default: every 5 minutes.</summary>
    public string NotificationsCron { get; set; } = "*/5 * * * *";

    /// <summary>Backup verification. Default: daily at 03:00 UTC.</summary>
    public string BackupVerificationCron { get; set; } = "0 3 * * *";

    /// <summary>Failed-job monitoring. Default: every 15 minutes.</summary>
    public string FailedJobMonitorCron { get; set; } = "*/15 * * * *";

    /// <summary>Prefix under which temp files are stored (cleanup target).</summary>
    public string TempFilePrefix { get; set; } = "tmp/";

    /// <summary>Temp files older than this are deleted.</summary>
    [Range(1, 720)]
    public int TempFileMaxAgeHours { get; set; } = 24;

    /// <summary>
    /// How long a fetched job stays invisible to other workers. Must exceed the
    /// longest job; a crashed worker's job is retried after this.
    /// </summary>
    [Range(1, 240)]
    public int JobInvisibilityTimeoutMinutes { get; set; } = 5;

    /// <summary>Timeout for Hangfire's batched storage commands.</summary>
    [Range(1, 60)]
    public int StorageCommandTimeoutMinutes { get; set; } = 5;

    /// <summary>Failed-job count that trips the monitor alert.</summary>
    [Range(1, 10_000)]
    public int FailedJobAlertThreshold { get; set; } = 10;
}
