namespace Dekovino.BuildingBlocks.Auditing;

/// <summary>
/// Ambient per-request context the audit interceptor needs beyond the user:
/// the owning application/module name and the request correlation id. Supplied
/// by the host (e.g. from configuration + the correlation-id middleware).
/// </summary>
public interface IAuditContext
{
    string ApplicationName { get; }

    string? CorrelationId { get; }
}
