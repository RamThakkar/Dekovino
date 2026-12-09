using System.Linq.Expressions;
using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Specifications;

namespace Dekovino.BuildingBlocks.Abstractions.Persistence;

/// <summary>
/// Read-only access to an aggregate. Deliberately does NOT expose IQueryable —
/// all querying flows through specifications so the shape of every query is
/// explicit, testable and provider-controlled.
/// </summary>
/// <typeparam name="T">An aggregate root.</typeparam>
/// <typeparam name="TId">The aggregate's identifier type.</typeparam>
public interface IReadRepository<T, in TId>
    where T : class, IAggregateRoot, IEntity<TId>
    where TId : notnull
{
    Task<T?> GetByIdAsync(TId id, CancellationToken cancellationToken = default);

    /// <summary>First entity matching the specification, or null.</summary>
    Task<T?> FirstOrDefaultAsync(
        ISpecification<T> specification,
        CancellationToken cancellationToken = default);

    /// <summary>First projected result matching the specification, or null.</summary>
    Task<TResult?> FirstOrDefaultAsync<TResult>(
        ISpecification<T, TResult> specification,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<T>> ListAsync(
        ISpecification<T> specification,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<TResult>> ListAsync<TResult>(
        ISpecification<T, TResult> specification,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Materializes a page of entities and the total count matching the
    /// specification's filter (count ignores paging). Both run in one round
    /// trip pattern defined by the implementation.
    /// </summary>
    Task<PagedResult<T>> PageAsync(
        ISpecification<T> specification,
        int pageNumber,
        int pageSize,
        CancellationToken cancellationToken = default);

    Task<PagedResult<TResult>> PageAsync<TResult>(
        ISpecification<T, TResult> specification,
        int pageNumber,
        int pageSize,
        CancellationToken cancellationToken = default);

    Task<int> CountAsync(
        ISpecification<T> specification,
        CancellationToken cancellationToken = default);

    /// <summary>Sum of <paramref name="selector"/> over every entity matching the specification (0 when none), computed by the database.</summary>
    Task<decimal> SumAsync(
        ISpecification<T> specification,
        Expression<Func<T, decimal>> selector,
        CancellationToken cancellationToken = default);

    Task<bool> AnyAsync(
        ISpecification<T> specification,
        CancellationToken cancellationToken = default);

    Task<bool> ExistsAsync(TId id, CancellationToken cancellationToken = default);
}

/// <summary>Guid-keyed convenience alias.</summary>
public interface IReadRepository<T> : IReadRepository<T, Guid>
    where T : class, IAggregateRoot, IEntity<Guid>;
