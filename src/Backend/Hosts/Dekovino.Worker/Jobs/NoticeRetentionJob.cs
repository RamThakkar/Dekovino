using Dekovino.Notifications.Infrastructure.Delivery;
using Hangfire;

namespace Dekovino.Worker.Jobs;

/// <summary>Deletes old notices and their messages (Notifications:Retention:RetentionDays, 90 by default).</summary>
[DisableConcurrentExecution(timeoutInSeconds: 300)]
[AutomaticRetry(Attempts = 3, DelaysInSeconds = [30, 120, 300])]
public sealed class NoticeRetentionJob(NoticeRetention retention)
{
    public const string JobId = "notice-retention";

    public Task ExecuteAsync(CancellationToken cancellationToken) => retention.PurgeExpiredAsync(cancellationToken);
}
