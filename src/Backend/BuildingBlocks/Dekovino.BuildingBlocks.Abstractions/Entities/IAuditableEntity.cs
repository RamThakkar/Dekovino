namespace Dekovino.BuildingBlocks.Abstractions.Entities;

/// <summary>
/// Entity that carries creation/modification audit fields. These are populated
/// automatically by the persistence layer (see the auditable DbContext), never
/// by application code. All timestamps are UTC.
/// </summary>
public interface IAuditableEntity
{
    DateTimeOffset CreatedAtUtc { get; set; }

    string? CreatedBy { get; set; }

    DateTimeOffset? ModifiedAtUtc { get; set; }

    string? ModifiedBy { get; set; }
}
