using Microsoft.Extensions.Diagnostics.HealthChecks;
using StackExchange.Redis;

namespace Dekovino.BuildingBlocks.Caching;

/// <summary>Readiness health check that pings Redis.</summary>
public sealed class RedisHealthCheck : IHealthCheck
{
    private readonly IConnectionMultiplexer _connection;

    public RedisHealthCheck(IConnectionMultiplexer connection) => _connection = connection;

    public async Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        try
        {
            var db = _connection.GetDatabase();
            var latency = await db.PingAsync().ConfigureAwait(false);
            return HealthCheckResult.Healthy($"Redis ping {latency.TotalMilliseconds:F1}ms");
        }
        catch (Exception ex)
        {
            // Cache is non-critical: report Degraded, not Unhealthy, so the app
            // stays "ready" (it degrades gracefully without the cache).
            return HealthCheckResult.Degraded("Redis unavailable; serving without cache.", ex);
        }
    }
}
