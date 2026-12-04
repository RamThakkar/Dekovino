using Dekovino.BuildingBlocks.Abstractions.Entities;

namespace Dekovino.Catalogue.Domain;

/// <summary>Audit and soft-delete columns shared by the catalogue aggregates.</summary>
public abstract class CatalogueEntity : Entity, IAggregateRoot, IAuditableEntity, ISoftDeletable
{
    public const int CodeMaxLength = 32;
    public const int FileKeyMaxLength = 512;

    public DateTimeOffset CreatedAtUtc { get; set; }

    public string? CreatedBy { get; set; }

    public DateTimeOffset? ModifiedAtUtc { get; set; }

    public string? ModifiedBy { get; set; }

    public bool IsDeleted { get; set; }

    public DateTimeOffset? DeletedAtUtc { get; set; }

    public string? DeletedBy { get; set; }
}
