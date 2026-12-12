using Dekovino.BuildingBlocks.Auditing;
using Hangfire;
using Microsoft.Extensions.Logging;

namespace Dekovino.Worker.Jobs;

/// <summary>
/// Enforces the audit retention (90 days by default) policy by delegating to the building-block
/// <see cref="IAuditRetentionService"/>. No business logic lives here — the job is
/// a thin scheduler adapter.
/// <para>
/// <see cref="DisableConcurrentExecutionAttribute"/> prevents two replicas (or an
/// overlapping run) from sweeping simultaneously. The sweep is naturally
/// idempotent: deleting already-expired rows twice is harmless.
/// </para>
/// </summary>
[DisableConcurrentExecution(timeoutInSeconds: 300)]
[AutomaticRetry(Attempts = 3, DelaysInSeconds = [30, 120, 300])]
public sealed class AuditRetentionJob
{
    public const string JobId = "audit-retention";

    private readonly IAuditRetentionService _retention;
    private readonly ILogger<AuditRetentionJob> _logger;

    public AuditRetentionJob(IAuditRetentionService retention, ILogger<AuditRetentionJob> logger)
    {
        _retention = retention;
        _logger = logger;
    }

    public async Task ExecuteAsync(CancellationToken cancellationToken)
    {
        var result = await _retention.PurgeExpiredAsync(cancellationToken).ConfigureAwait(false);
        _logger.LogInformation(
            "AuditRetentionJob removed {Deleted} rows in {Batches} batches (cutoff {Cutoff}).",
            result.DeletedCount, result.Batches, result.CutoffUtc);
    }
}
