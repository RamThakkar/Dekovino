using Dekovino.BuildingBlocks.Persistence.EFCore.Configuration;
using Dekovino.BuildingBlocks.Persistence.EFCore.DependencyInjection;
using Dekovino.BuildingBlocks.Persistence.EFCore.HealthChecks;
using Dekovino.Notifications.Application;
using Dekovino.Notifications.Infrastructure.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Notifications.Infrastructure.DependencyInjection;

public static class NotificationsInfrastructureServiceCollectionExtensions
{
    /// <summary>Module name for <c>ConnectionStrings:Notifications</c> (falls back to <c>Default</c>).</summary>
    public const string ModuleName = "Notifications";

    public static IServiceCollection AddNotificationsInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        var connectionString = configuration.GetModuleConnectionString(ModuleName);
        services.AddDbContext<NotificationsDbContext>(options =>
            options.UsePlatformSqlServer(connectionString, NotificationsDbContext.Schema, configuration));
        services.AddModuleDbContext<NotificationsDbContext>(configuration);
        services.AddScoped<INotificationsUnitOfWork, NotificationsUnitOfWork>();
        services.AddHealthChecks().AddDbContextReadinessCheck<NotificationsDbContext>();
        return services;
    }
}
