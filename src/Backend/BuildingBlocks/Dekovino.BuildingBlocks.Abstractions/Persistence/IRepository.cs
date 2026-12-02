using Dekovino.BuildingBlocks.Abstractions.Entities;

namespace Dekovino.BuildingBlocks.Abstractions.Persistence;

/// <summary>
/// Read + write access to an aggregate.
/// <para>
/// IMPORTANT: write methods only stage changes in the DbContext change tracker.
/// They DO NOT call SaveChanges. Persistence is committed by
/// <see cref="IUnitOfWork.SaveChangesAsync"/> so multiple repository operations
/// participate in a single transaction.
/// </para>
/// </summary>
public interface IRepository<T, in TId> : IReadRepository<T, TId>
    where T : class, IAggregateRoot, IEntity<TId>
    where TId : notnull
{
    Task AddAsync(T entity, CancellationToken cancellationToken = default);

    Task AddRangeAsync(IEnumerable<T> entities, CancellationToken cancellationToken = default);

    void Update(T entity);

    void Remove(T entity);

    void RemoveRange(IEnumerable<T> entities);
}

/// <summary>Guid-keyed convenience alias.</summary>
public interface IRepository<T> : IRepository<T, Guid>, IReadRepository<T>
    where T : class, IAggregateRoot, IEntity<Guid>;
