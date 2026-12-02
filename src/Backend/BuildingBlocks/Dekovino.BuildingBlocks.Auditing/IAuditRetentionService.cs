namespace Dekovino.BuildingBlocks.Auditing;

/// <summary>Outcome of a retention sweep, for monitoring/alerting.</summary>
public sealed record AuditRetentionResult(
    int DeletedCount,
    DateTimeOffset CutoffUtc,
    int Batches);

/// <summary>
/// Enforces the audit retention policy by deleting records older than the
/// configured window. Invoked by the scheduled worker job (Stage 11), never from
/// a request handler.
/// </summary>
public interface IAuditRetentionService
{
    Task<AuditRetentionResult> PurgeExpiredAsync(CancellationToken cancellationToken = default);

    /// <summary>Count of records currently older than the retention cutoff (monitoring).</summary>
    Task<int> CountExpiredAsync(CancellationToken cancellationToken = default);
}
