using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.BuildingBlocks.Auditing.DependencyInjection;

/// <summary>
/// Registers audit options, the SaveChanges interceptor and the retention service.
/// The host adds the interceptor to each module DbContext via
/// options.AddInterceptors(sp.GetRequiredService&lt;AuditSaveChangesInterceptor&gt;()).
/// </summary>
public static class AuditingServiceCollectionExtensions
{
    public static IServiceCollection AddPlatformAuditing(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);

        services.AddOptions<AuditOptions>()
            .Bind(configuration.GetSection(AuditOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        // Scoped: the interceptor depends on the per-request ICurrentUser / IAuditContext.
        services.AddScoped<AuditSaveChangesInterceptor>();

        return services;
    }

    /// <summary>
    /// Registers the retention service bound to the DbContext that owns the audit
    /// table. Call once with the context that maps AuditEntry.
    /// </summary>
    public static IServiceCollection AddAuditRetention<TContext>(this IServiceCollection services)
        where TContext : DbContext
    {
        services.AddScoped<IAuditRetentionService, AuditRetentionService<TContext>>();
        return services;
    }
}
