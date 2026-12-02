namespace Dekovino.BuildingBlocks.Caching;

/// <summary>
/// Provider-agnostic distributed cache. Application code depends on this, never
/// on StackExchange.Redis directly, so the backing store is swappable and so
/// cache failures can be degraded gracefully in one place.
/// <para>
/// This is a performance optimization layer ONLY. Never treat the cache as the
/// source of truth for permissions, audit records or critical business data.
/// </para>
/// </summary>
public interface ICacheService
{
    /// <summary>Gets a cached value, or null if absent (or on a degraded cache).</summary>
    Task<T?> GetAsync<T>(string key, CancellationToken cancellationToken = default);

    /// <summary>Sets a value with an optional expiration (falls back to a configured default).</summary>
    Task SetAsync<T>(
        string key,
        T value,
        TimeSpan? expiration = null,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Cache-aside helper: returns the cached value if present, otherwise invokes
    /// <paramref name="factory"/>, caches the result and returns it. A cache
    /// outage degrades to calling the factory directly.
    /// </summary>
    Task<T> GetOrSetAsync<T>(
        string key,
        Func<CancellationToken, Task<T>> factory,
        TimeSpan? expiration = null,
        CancellationToken cancellationToken = default);

    /// <summary>Removes a single key.</summary>
    Task RemoveAsync(string key, CancellationToken cancellationToken = default);

    /// <summary>Removes all keys matching a prefix (used for targeted invalidation).</summary>
    Task RemoveByPrefixAsync(string prefix, CancellationToken cancellationToken = default);
}
