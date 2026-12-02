using System.ComponentModel.DataAnnotations;

namespace Dekovino.BuildingBlocks.Caching;

/// <summary>Validated configuration for the Redis cache. Bound from "Redis".</summary>
public sealed class RedisCacheOptions
{
    public const string SectionName = "Redis";

    /// <summary>StackExchange.Redis connection string (from Secrets Manager in prod).</summary>
    [Required]
    public string ConnectionString { get; set; } = string.Empty;

    /// <summary>Prefix applied to every key, e.g. "acme:prod:". Keeps envs/products isolated.</summary>
    [Required]
    public string KeyPrefix { get; set; } = "bp:";

    /// <summary>Default entry TTL when none is specified.</summary>
    [Range(1, 86_400)]
    public int DefaultExpirationSeconds { get; set; } = 300;

    /// <summary>Per-operation timeout; on exceeding it the cache degrades gracefully.</summary>
    [Range(10, 10_000)]
    public int OperationTimeoutMs { get; set; } = 200;

    /// <summary>
    /// When true (default), cache errors are logged and swallowed so a cache
    /// outage never takes down the request path. When false, errors propagate.
    /// </summary>
    public bool DegradeGracefully { get; set; } = true;
}
