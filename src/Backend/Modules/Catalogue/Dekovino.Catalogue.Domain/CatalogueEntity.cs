using Dekovino.BuildingBlocks.Abstractions.Entities;

namespace Dekovino.Catalogue.Domain;

/// <summary>Audit and soft-delete columns shared by the catalogue aggregates.</summary>
public abstract class CatalogueEntity : SoftDeletableAggregate
{
    public const int CodeMaxLength = 32;
    public const int FileKeyMaxLength = 512;
}
