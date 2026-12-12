using Dekovino.Worker.Jobs;
using Hangfire;
using Microsoft.Extensions.Options;

namespace Dekovino.Worker;

/// <summary>
/// Registers all recurring jobs with their configured CRON schedules. AddOrUpdate
/// is idempotent, so starting multiple worker replicas converges on the same
/// schedule rather than creating duplicates. All times are UTC.
/// </summary>
public static class RecurringJobRegistrar
{
    private const string RetiredNotificationsJobId = "notifications-dispatch";

    public static void Register(IRecurringJobManager manager, WorkerOptions options)
    {
        ArgumentNullException.ThrowIfNull(manager);
        ArgumentNullException.ThrowIfNull(options);

        var utc = new RecurringJobOptions { TimeZone = TimeZoneInfo.Utc };

        manager.AddOrUpdate<AuditRetentionJob>(
            AuditRetentionJob.JobId,
            job => job.ExecuteAsync(CancellationToken.None),
            options.AuditRetentionCron,
            utc);

        manager.AddOrUpdate<NoticeRetentionJob>(
            NoticeRetentionJob.JobId,
            job => job.ExecuteAsync(CancellationToken.None),
            options.NoticeRetentionCron,
            utc);

        manager.AddOrUpdate<TempFileCleanupJob>(
            TempFileCleanupJob.JobId,
            job => job.ExecuteAsync(CancellationToken.None),
            options.TempFileCleanupCron,
            utc);

        // Notifications are sent by the delivery dispatcher (a background service), not a cron
        // job; remove the job earlier versions registered so Hangfire doesn't look for it.
        manager.RemoveIfExists(RetiredNotificationsJobId);

        manager.AddOrUpdate<BackupVerificationJob>(
            BackupVerificationJob.JobId,
            job => job.ExecuteAsync(CancellationToken.None),
            options.BackupVerificationCron,
            utc);

        manager.AddOrUpdate<FailedJobMonitorJob>(
            FailedJobMonitorJob.JobId,
            job => job.ExecuteAsync(),
            options.FailedJobMonitorCron,
            utc);
    }
}
