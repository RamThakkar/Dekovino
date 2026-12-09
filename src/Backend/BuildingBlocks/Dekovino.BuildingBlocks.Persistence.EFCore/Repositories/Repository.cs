using System.Linq.Expressions;
using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Persistence.EFCore.Modules;
using Dekovino.BuildingBlocks.Persistence.EFCore.Specifications;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.BuildingBlocks.Persistence.EFCore.Repositories;

/// <summary>
/// Generic EF Core repository for an aggregate root. Uses the scoped DbContext of
/// the module that maps <typeparamref name="T"/> (<see cref="DbContextRegistry"/>),
/// the same instance as that module's unit of work, so writes are staged and
/// committed together by <see cref="IUnitOfWork.SaveChangesAsync"/>.
/// <para>
/// Write methods never call SaveChanges. Reads flow exclusively through
/// specifications (no raw IQueryable escapes the repository).
/// </para>
/// </summary>
public class Repository<T, TId> : IRepository<T, TId>
    where T : class, IAggregateRoot, IEntity<TId>
    where TId : notnull
{
    protected DbContext DbContext { get; }

    protected DbSet<T> Set { get; }

    public Repository(IDbContextResolver contexts)
    {
        ArgumentNullException.ThrowIfNull(contexts);
        DbContext = contexts.ContextFor<T>();
        Set = DbContext.Set<T>();
    }

    /// <summary>
    /// Loads by primary key through a query (not FindAsync), so the soft-delete
    /// and tenant filters always apply, even to entities already being tracked.
    /// </summary>
    public virtual Task<T?> GetByIdAsync(TId id, CancellationToken cancellationToken = default) =>
        Set.FirstOrDefaultAsync(ByIdPredicate(id), cancellationToken);

    public virtual Task<T?> FirstOrDefaultAsync(
        ISpecification<T> specification,
        CancellationToken cancellationToken = default) =>
        ApplySpecification(specification).FirstOrDefaultAsync(cancellationToken);

    public virtual Task<TResult?> FirstOrDefaultAsync<TResult>(
        ISpecification<T, TResult> specification,
        CancellationToken cancellationToken = default) =>
        ApplySpecification(specification).FirstOrDefaultAsync(cancellationToken);

    public virtual async Task<IReadOnlyList<T>> ListAsync(
        ISpecification<T> specification,
        CancellationToken cancellationToken = default) =>
        await ApplySpecification(specification).ToListAsync(cancellationToken).ConfigureAwait(false);

    public virtual async Task<IReadOnlyList<TResult>> ListAsync<TResult>(
        ISpecification<T, TResult> specification,
        CancellationToken cancellationToken = default) =>
        await ApplySpecification(specification).ToListAsync(cancellationToken).ConfigureAwait(false);

    public virtual async Task<PagedResult<T>> PageAsync(
        ISpecification<T> specification,
        int pageNumber,
        int pageSize,
        CancellationToken cancellationToken = default)
    {
        // Count on the filtered-but-unpaged query, then page.
        var filtered = SpecificationEvaluator.GetQuery(Set.AsQueryable(), specification);
        var total = await filtered.LongCountAsync(cancellationToken).ConfigureAwait(false);

        var items = await SpecificationEvaluator
            .ApplyPaging(filtered, specification)
            .ToListAsync(cancellationToken)
            .ConfigureAwait(false);

        return new PagedResult<T>(items, total, pageNumber, pageSize);
    }

    public virtual async Task<PagedResult<TResult>> PageAsync<TResult>(
        ISpecification<T, TResult> specification,
        int pageNumber,
        int pageSize,
        CancellationToken cancellationToken = default)
    {
        var baseQuery = SpecificationEvaluator.GetQuery(Set.AsQueryable(), (ISpecification<T>)specification);
        var total = await baseQuery.LongCountAsync(cancellationToken).ConfigureAwait(false);

        var projected = SpecificationEvaluator.GetQuery(Set.AsQueryable(), specification);
        var paged = SpecificationEvaluator.ApplyPaging<T, TResult>(projected, specification);

        var items = await paged.ToListAsync(cancellationToken).ConfigureAwait(false);
        return new PagedResult<TResult>(items, total, pageNumber, pageSize);
    }

    public virtual Task<int> CountAsync(
        ISpecification<T> specification,
        CancellationToken cancellationToken = default) =>
        SpecificationEvaluator.GetQuery(Set.AsQueryable(), specification).CountAsync(cancellationToken);

    public virtual Task<decimal> SumAsync(
        ISpecification<T> specification,
        Expression<Func<T, decimal>> selector,
        CancellationToken cancellationToken = default) =>
        SpecificationEvaluator.GetQuery(Set.AsQueryable(), specification).SumAsync(selector, cancellationToken);

    public virtual Task<bool> AnyAsync(
        ISpecification<T> specification,
        CancellationToken cancellationToken = default) =>
        SpecificationEvaluator.GetQuery(Set.AsQueryable(), specification).AnyAsync(cancellationToken);

    public virtual async Task<bool> ExistsAsync(TId id, CancellationToken cancellationToken = default) =>
        await GetByIdAsync(id, cancellationToken).ConfigureAwait(false) is not null;

    public virtual async Task AddAsync(T entity, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(entity);
        await Set.AddAsync(entity, cancellationToken).ConfigureAwait(false);
    }

    public virtual async Task AddRangeAsync(IEnumerable<T> entities, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(entities);
        await Set.AddRangeAsync(entities, cancellationToken).ConfigureAwait(false);
    }

    public virtual void Update(T entity)
    {
        ArgumentNullException.ThrowIfNull(entity);
        Set.Update(entity);
    }

    public virtual void Remove(T entity)
    {
        ArgumentNullException.ThrowIfNull(entity);
        Set.Remove(entity);
    }

    public virtual void RemoveRange(IEnumerable<T> entities)
    {
        ArgumentNullException.ThrowIfNull(entities);
        Set.RemoveRange(entities);
    }

    // e => e.Id == id, with id captured from a closure so EF Core sends it as a parameter.
    private static Expression<Func<T, bool>> ByIdPredicate(TId id)
    {
        var entity = Expression.Parameter(typeof(T), "e");
        Expression<Func<TId>> captured = () => id;
        var body = Expression.Equal(Expression.Property(entity, nameof(IEntity<TId>.Id)), captured.Body);
        return Expression.Lambda<Func<T, bool>>(body, entity);
    }

    private IQueryable<T> ApplySpecification(ISpecification<T> specification)
    {
        var query = SpecificationEvaluator.GetQuery(Set.AsQueryable(), specification);
        return SpecificationEvaluator.ApplyPaging(query, specification);
    }

    private IQueryable<TResult> ApplySpecification<TResult>(ISpecification<T, TResult> specification)
    {
        var query = SpecificationEvaluator.GetQuery(Set.AsQueryable(), specification);
        return SpecificationEvaluator.ApplyPaging<T, TResult>(query, specification);
    }
}

/// <summary>Guid-keyed convenience repository.</summary>
public class Repository<T> : Repository<T, Guid>, IRepository<T>
    where T : class, IAggregateRoot, IEntity<Guid>
{
    public Repository(IDbContextResolver contexts)
        : base(contexts)
    {
    }
}
