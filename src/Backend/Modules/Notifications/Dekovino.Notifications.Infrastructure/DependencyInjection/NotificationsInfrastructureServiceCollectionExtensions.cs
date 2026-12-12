using Dekovino.BuildingBlocks.Abstractions.Privacy;
using Dekovino.BuildingBlocks.Persistence.EFCore.Configuration;
using Dekovino.BuildingBlocks.Persistence.EFCore.DependencyInjection;
using Dekovino.BuildingBlocks.Persistence.EFCore.HealthChecks;
using Dekovino.Notifications.Application;
using Dekovino.Notifications.Application.Delivery;
using Dekovino.Notifications.Infrastructure.Delivery;
using Dekovino.Notifications.Infrastructure.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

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
            options.UsePlatformPostgres(connectionString, NotificationsDbContext.Schema, configuration));
        services.AddModuleDbContext<NotificationsDbContext>(configuration);
        services.AddScoped<IPersonalDataSource, Privacy.NotificationsPersonalData>();
        services.AddScoped<INotificationsUnitOfWork, NotificationsUnitOfWork>();
        services.AddHealthChecks().AddDbContextReadinessCheck<NotificationsDbContext>();
        services.AddOptions<NoticeRetentionOptions>()
            .Bind(configuration.GetSection(NoticeRetentionOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();
        services.AddScoped<NoticeRetention>();
        services.AddNotificationsDelivery(configuration);
        return services;
    }

    /// <summary>
    /// The delivery dispatcher (outbox → senders) as a background service. Hosts that only
    /// send (the Worker) call this with the persistence registration; it runs only when
    /// <c>Notifications:Delivery:Enabled</c> is true. Senders come from <c>AddPlatformMessaging</c>.
    /// </summary>
    public static IServiceCollection AddNotificationsDelivery(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        services.AddOptions<DeliveryOptions>()
            .Bind(configuration.GetSection(DeliveryOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();
        // The Worker has no Application registration: the HTML emails the dispatcher fills in need their options here.
        services.AddOptions<EmailAppearanceOptions>().Bind(configuration.GetSection(EmailAppearanceOptions.SectionName));
        services.TryAddSingleton<EmailHtml>();
        services.TryAddSingleton<DeliverySignal>();
        services.TryAddScoped<IDeliveryQueue, DeliveryQueue>();
        services.TryAddScoped<DeliveryDispatcher>();
        if (!services.Any(d => d.ImplementationType == typeof(DeliveryBackgroundService)))
        {
            services.AddHostedService<DeliveryBackgroundService>();
        }

        return services;
    }
}
