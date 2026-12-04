using FluentValidation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Notifications.Application.DependencyInjection;

public static class NotificationsApplicationServiceCollectionExtensions
{
    public static IServiceCollection AddNotificationsApplication(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        services.AddOptions<NotificationsOptions>()
            .Bind(configuration.GetSection(NotificationsOptions.SectionName))
            .Validate(o => o.RequestKinds.Count > 0
                    && o.RequestKinds.All(k => !string.IsNullOrWhiteSpace(k.Key) && !string.IsNullOrWhiteSpace(k.Label) && Enum.IsDefined(k.Recipient))
                    && o.RequestKinds.GroupBy(k => k.Key, StringComparer.OrdinalIgnoreCase).All(g => g.Count() == 1),
                "Notifications:RequestKinds needs at least one kind, each with a unique Key, a Label and a valid Recipient.")
            .ValidateOnStart();
        services.AddValidatorsFromAssemblyContaining<NoticeService>(ServiceLifetime.Scoped, includeInternalTypes: true);
        services.AddScoped<NoticeService>();
        return services;
    }
}
