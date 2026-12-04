using Dekovino.BuildingBlocks.Abstractions.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace Dekovino.BuildingBlocks.Persistence.EFCore.HealthChecks;

/// <summary>
/// Readiness check: can <typeparamref name="TContext"/> open a connection to its
/// database? A task that can't reach the database must not receive traffic.
/// </summary>
public sealed class DbContextHealthCheck<TContext> : IHealthCheck
    where TContext : DbContext
{
    private readonly IServiceScopeFactory _scopeFactory;

    public DbContextHealthCheck(IServiceScopeFactory scopeFactory) => _scopeFactory = scopeFactory;

    public async Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        // Own scope: the check runs outside any request and the context is scoped.
        await using var scope = _scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TContext>();

        try
        {
            return await db.Database.CanConnectAsync(cancellationToken).ConfigureAwait(false)
                ? HealthCheckResult.Healthy()
                : HealthCheckResult.Unhealthy("Database is not reachable.");
        }
#pragma warning disable CA1031 // A health check reports failures instead of throwing.
        catch (Exception ex)
#pragma warning restore CA1031
        {
            return HealthCheckResult.Unhealthy("Database check failed.", ex);
        }
    }
}

public static class DbContextHealthCheckExtensions
{
    /// <summary>Adds a readiness check for <typeparamref name="TContext"/>'s database.</summary>
    public static IHealthChecksBuilder AddDbContextReadinessCheck<TContext>(this IHealthChecksBuilder builder)
        where TContext : DbContext
    {
        ArgumentNullException.ThrowIfNull(builder);
        return builder.AddCheck<DbContextHealthCheck<TContext>>(
            $"db:{typeof(TContext).Name}",
            failureStatus: HealthStatus.Unhealthy,
            tags: [HealthCheckTags.Ready, "db"]);
    }
}
