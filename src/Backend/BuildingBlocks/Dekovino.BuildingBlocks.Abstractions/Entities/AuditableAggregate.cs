namespace Dekovino.BuildingBlocks.Abstractions.Entities;

/// <summary>
/// Base of aggregate roots that record who created and last changed them. The audit fields are
/// set by the persistence layer (the auditable DbContext), never by application code.
/// </summary>
public abstract class AuditableAggregate : Entity, IAggregateRoot, IAuditableEntity
{
    public DateTimeOffset CreatedAtUtc { get; set; }

    public string? CreatedBy { get; set; }

    public DateTimeOffset? ModifiedAtUtc { get; set; }

    public string? ModifiedBy { get; set; }
}

/// <summary>An <see cref="AuditableAggregate"/> that is removed softly (hidden by the global query filter, kept for the record).</summary>
public abstract class SoftDeletableAggregate : AuditableAggregate, ISoftDeletable
{
    public bool IsDeleted { get; set; }

    public DateTimeOffset? DeletedAtUtc { get; set; }

    public string? DeletedBy { get; set; }
}
