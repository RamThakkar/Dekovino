using Dekovino.BuildingBlocks.Abstractions.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using StackExchange.Redis;

namespace Dekovino.BuildingBlocks.Caching.DependencyInjection;

/// <summary>One-call registration for the Redis cache and its health check.</summary>
public static class CachingServiceCollectionExtensions
{
    public static IServiceCollection AddPlatformCaching(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);

        services.AddOptions<RedisCacheOptions>()
            .Bind(configuration.GetSection(RedisCacheOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        var options = configuration.GetSection(RedisCacheOptions.SectionName).Get<RedisCacheOptions>()
            ?? throw new InvalidOperationException("Redis configuration section is missing.");

        // Single shared multiplexer (thread-safe, reused across the app).
        services.AddSingleton<IConnectionMultiplexer>(_ =>
        {
            var config = ConfigurationOptions.Parse(options.ConnectionString);
            config.AbortOnConnectFail = false; // allow degraded start if Redis is briefly down
            config.ConnectRetry = 3;
            return ConnectionMultiplexer.Connect(config);
        });

        services.AddSingleton<CacheMetrics>();
        services.AddSingleton<ICacheService, RedisCacheService>();

        services.AddHealthChecks()
            .AddCheck<RedisHealthCheck>(
                "redis",
                failureStatus: HealthStatus.Degraded,
                tags: [HealthCheckTags.Ready, "cache"]);

        return services;
    }
}
