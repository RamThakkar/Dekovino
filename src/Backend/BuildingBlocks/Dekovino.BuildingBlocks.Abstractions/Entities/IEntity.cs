namespace Dekovino.BuildingBlocks.Abstractions.Entities;

/// <summary>
/// Marker for a persistable entity with a strongly-typed identifier.
/// </summary>
/// <typeparam name="TId">The identifier type (e.g. <see cref="System.Guid"/>, int, long).</typeparam>
public interface IEntity<out TId>
    where TId : notnull
{
    TId Id { get; }
}

/// <summary>
/// Convenience alias for the common <see cref="System.Guid"/>-keyed entity.
/// </summary>
public interface IEntity : IEntity<Guid>;
