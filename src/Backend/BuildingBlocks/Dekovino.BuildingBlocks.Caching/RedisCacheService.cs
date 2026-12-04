using System.Diagnostics;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using StackExchange.Redis;

namespace Dekovino.BuildingBlocks.Caching;

/// <summary>
/// Redis-backed <see cref="ICacheService"/> (Amazon ElastiCache for Redis/Valkey).
/// Implements cache-aside, key prefixing, JSON serialization, per-op timeouts,
/// metrics and graceful degradation.
/// </summary>
public sealed class RedisCacheService : ICacheService
{
    private static readonly JsonSerializerOptions SerializerOptions =
        new(JsonSerializerDefaults.Web);

    private readonly IConnectionMultiplexer _connection;
    private readonly RedisCacheOptions _options;
    private readonly CacheMetrics _metrics;
    private readonly ILogger<RedisCacheService> _logger;

    public RedisCacheService(
        IConnectionMultiplexer connection,
        IOptions<RedisCacheOptions> options,
        CacheMetrics metrics,
        ILogger<RedisCacheService> logger)
    {
        ArgumentNullException.ThrowIfNull(options);
        _connection = connection;
        _options = options.Value;
        _metrics = metrics;
        _logger = logger;
    }

    public async Task<T?> GetAsync<T>(string key, CancellationToken cancellationToken = default)
    {
        var fullKey = Prefix(key);
        var sw = Stopwatch.StartNew();
        try
        {
            var db = _connection.GetDatabase();
            var value = await WithTimeout(db.StringGetAsync(fullKey), cancellationToken)
                .ConfigureAwait(false);

            if (value.IsNullOrEmpty)
            {
                _metrics.RecordMiss();
                return default;
            }

            _metrics.RecordHit();
            return JsonSerializer.Deserialize<T>((string)value!, SerializerOptions);
        }
        catch (Exception ex) when (ShouldDegrade(ex))
        {
            _metrics.RecordError("get");
            _logger.LogWarning(ex, "Cache GET failed for {Key}; degrading.", fullKey);
            return default;
        }
        finally
        {
            _metrics.RecordLatency(sw.Elapsed.TotalMilliseconds, "get");
        }
    }

    public async Task SetAsync<T>(
        string key,
        T value,
        TimeSpan? expiration = null,
        CancellationToken cancellationToken = default)
    {
        var fullKey = Prefix(key);
        var sw = Stopwatch.StartNew();
        try
        {
            var payload = JsonSerializer.Serialize(value, SerializerOptions);
            var ttl = expiration ?? TimeSpan.FromSeconds(_options.DefaultExpirationSeconds);
            var db = _connection.GetDatabase();
            await WithTimeout(db.StringSetAsync(fullKey, payload, ttl), cancellationToken)
                .ConfigureAwait(false);
        }
        catch (Exception ex) when (ShouldDegrade(ex))
        {
            _metrics.RecordError("set");
            _logger.LogWarning(ex, "Cache SET failed for {Key}; degrading.", fullKey);
        }
        finally
        {
            _metrics.RecordLatency(sw.Elapsed.TotalMilliseconds, "set");
        }
    }

    public async Task<T> GetOrSetAsync<T>(
        string key,
        Func<CancellationToken, Task<T>> factory,
        TimeSpan? expiration = null,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(factory);
        var cached = await GetAsync<T>(key, cancellationToken).ConfigureAwait(false);
        if (cached is not null)
        {
            return cached;
        }

        // Cache miss or degraded cache: compute from source of truth.
        var fresh = await factory(cancellationToken).ConfigureAwait(false);
        if (fresh is not null)
        {
            await SetAsync(key, fresh, expiration, cancellationToken).ConfigureAwait(false);
        }
        return fresh;
    }

    public async Task RemoveAsync(string key, CancellationToken cancellationToken = default)
    {
        var fullKey = Prefix(key);
        try
        {
            var db = _connection.GetDatabase();
            await WithTimeout(db.KeyDeleteAsync(fullKey), cancellationToken).ConfigureAwait(false);
        }
        catch (Exception ex) when (ShouldDegrade(ex))
        {
            _metrics.RecordError("remove");
            _logger.LogWarning(ex, "Cache REMOVE failed for {Key}; degrading.", fullKey);
        }
    }

    public async Task RemoveByPrefixAsync(string prefix, CancellationToken cancellationToken = default)
    {
        var pattern = $"{Prefix(prefix)}*";
        try
        {
            // SCAN per endpoint (avoids blocking KEYS). Deletes in batches.
            foreach (var endpoint in _connection.GetEndPoints())
            {
                var server = _connection.GetServer(endpoint);
                if (!server.IsConnected || server.IsReplica)
                {
                    continue;
                }

                var db = _connection.GetDatabase();
                await foreach (var redisKey in server
                    .KeysAsync(pattern: pattern, pageSize: 250)
                    .WithCancellation(cancellationToken)
                    .ConfigureAwait(false))
                {
                    await db.KeyDeleteAsync(redisKey).ConfigureAwait(false);
                }
            }
        }
        catch (Exception ex) when (ShouldDegrade(ex))
        {
            _metrics.RecordError("remove_prefix");
            _logger.LogWarning(ex, "Cache REMOVE-PREFIX failed for {Pattern}; degrading.", pattern);
        }
    }

    private string Prefix(string key) => $"{_options.KeyPrefix}{key}";

    private async Task<TResult> WithTimeout<TResult>(
        Task<TResult> operation,
        CancellationToken cancellationToken)
    {
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        cts.CancelAfter(_options.OperationTimeoutMs);

        var timeoutTask = Task.Delay(Timeout.Infinite, cts.Token);
        var completed = await Task.WhenAny(operation, timeoutTask).ConfigureAwait(false);
        if (completed != operation)
        {
            throw new TimeoutException($"Redis operation exceeded {_options.OperationTimeoutMs}ms.");
        }

        return await operation.ConfigureAwait(false);
    }

    private bool ShouldDegrade(Exception ex) =>
        _options.DegradeGracefully &&
        ex is RedisException or TimeoutException or ObjectDisposedException;
}
