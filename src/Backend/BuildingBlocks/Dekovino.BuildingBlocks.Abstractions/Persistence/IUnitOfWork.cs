namespace Dekovino.BuildingBlocks.Abstractions.Persistence;

/// <summary>
/// Commits a set of staged changes atomically.
/// <para>
/// EF Core's DbContext is itself a unit of work and an identity map, so this
/// abstraction intentionally stays thin: it exposes SaveChanges and explicit
/// transaction control, nothing more. It does not re-implement change tracking.
/// </para>
/// <para>
/// All repositories resolved in the same DI scope share one DbContext, so a
/// single <see cref="SaveChangesAsync"/> persists every change made through them.
/// </para>
/// </summary>
public interface IUnitOfWork
{
    /// <summary>Persists all staged changes. Returns the number of affected rows.</summary>
    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);

    /// <summary>
    /// Runs <paramref name="operation"/> inside an explicit database transaction,
    /// saving changes and committing on success, rolling back on any exception.
    /// Use only when the default per-SaveChanges transaction is insufficient
    /// (e.g. multiple SaveChanges calls that must be atomic together).
    /// </summary>
    Task ExecuteInTransactionAsync(
        Func<CancellationToken, Task> operation,
        CancellationToken cancellationToken = default);

    /// <summary>Transactional variant that returns a result.</summary>
    Task<TResult> ExecuteInTransactionAsync<TResult>(
        Func<CancellationToken, Task<TResult>> operation,
        CancellationToken cancellationToken = default);
}
