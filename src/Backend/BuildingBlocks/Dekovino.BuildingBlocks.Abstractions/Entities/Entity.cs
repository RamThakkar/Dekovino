namespace Dekovino.BuildingBlocks.Abstractions.Entities;

/// <summary>
/// Base class for entities with identity-based equality. Two entities are equal
/// when they are the same CLR type and share the same non-default identifier.
/// Transient entities (default id) are only equal by reference.
/// </summary>
public abstract class Entity<TId> : IEntity<TId>, IEquatable<Entity<TId>>
    where TId : notnull
{
    public TId Id { get; protected set; } = default!;

    private bool IsTransient => EqualityComparer<TId>.Default.Equals(Id, default!);

    public bool Equals(Entity<TId>? other)
    {
        if (other is null)
        {
            return false;
        }

        if (ReferenceEquals(this, other))
        {
            return true;
        }

        if (GetType() != other.GetType())
        {
            return false;
        }

        if (IsTransient || other.IsTransient)
        {
            return false;
        }

        return EqualityComparer<TId>.Default.Equals(Id, other.Id);
    }

    public override bool Equals(object? obj) => obj is Entity<TId> other && Equals(other);

    public override int GetHashCode() =>
        IsTransient ? base.GetHashCode() : EqualityComparer<TId>.Default.GetHashCode(Id);

    public static bool operator ==(Entity<TId>? left, Entity<TId>? right) =>
        Equals(left, right);

    public static bool operator !=(Entity<TId>? left, Entity<TId>? right) =>
        !Equals(left, right);
}

/// <summary>
/// Convenience base for the common <see cref="System.Guid"/>-keyed aggregate.
/// </summary>
public abstract class Entity : Entity<Guid>, IEntity;
