namespace Dekovino.BuildingBlocks.Abstractions.Entities;

/// <summary>
/// Entity that is logically deleted rather than physically removed. A global
/// query filter in the DbContext excludes deleted rows from normal reads.
/// </summary>
public interface ISoftDeletable
{
    bool IsDeleted { get; set; }

    DateTimeOffset? DeletedAtUtc { get; set; }

    string? DeletedBy { get; set; }
}
