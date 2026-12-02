namespace Dekovino.BuildingBlocks.Auditing;

/// <summary>The kind of change an audit row records.</summary>
public enum AuditAction
{
    Created = 1,
    Updated = 2,
    Deleted = 3,
}

/// <summary>
/// A single immutable audit record. Written transactionally alongside the
/// business change it describes. Access to this table is restricted (read-only
/// for operators; writes only via the interceptor). All timestamps are UTC.
/// </summary>
public sealed class AuditEntry
{
    public long Id { get; set; }

    /// <summary>Owning application/module (e.g. "SuperAdmin").</summary>
    public required string ApplicationName { get; set; }

    /// <summary>Authenticated user id, or null for system/anonymous actions.</summary>
    public string? UserId { get; set; }

    public AuditAction Action { get; set; }

    /// <summary>CLR/entity type name (e.g. "ServiceablePincode").</summary>
    public required string EntityName { get; set; }

    /// <summary>Primary key of the affected entity, as string.</summary>
    public string? EntityId { get; set; }

    /// <summary>JSON of changed columns' previous values (redacted). Null for creates.</summary>
    public string? OldValues { get; set; }

    /// <summary>JSON of changed columns' new values (redacted). Null for deletes.</summary>
    public string? NewValues { get; set; }

    public DateTimeOffset OccurredAtUtc { get; set; }

    /// <summary>Correlation id of the request that caused the change.</summary>
    public string? CorrelationId { get; set; }

    /// <summary>Optional tenant/organization scope.</summary>
    public Guid? TenantId { get; set; }
}
