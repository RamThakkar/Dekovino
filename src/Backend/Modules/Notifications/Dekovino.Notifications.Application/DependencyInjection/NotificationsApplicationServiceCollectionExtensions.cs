using Dekovino.Notifications.Application.Delivery;
using Dekovino.Notifications.Contracts;
using FluentValidation;
using Microsoft.Extensions.Options;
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
            .Validate(o => o.ClientRequestKinds.All(c => o.RequestKinds.Exists(k => string.Equals(k.Key, c, StringComparison.OrdinalIgnoreCase))),
                "Notifications:ClientRequestKinds may only list keys of Notifications:RequestKinds.")
            .ValidateOnStart();
        services.AddSingleton<IValidateOptions<NotificationsOptions>, RequiredNoticeKindsValidator>();
        services.AddValidatorsFromAssemblyContaining<NoticeService>(ServiceLifetime.Scoped, includeInternalTypes: true);
        services.AddOptions<AdminContactOptions>().Bind(configuration.GetSection("Notifications:AdminContact"));
        services.AddOptions<EmailAppearanceOptions>().Bind(configuration.GetSection(EmailAppearanceOptions.SectionName));
        services.AddSingleton<EmailHtml>();
        services.AddScoped<DeliveryPlanner>();
        services.AddScoped<DeliveryService>();
        services.AddScoped<DeliveryMonitor>();
        services.AddScoped<NoticeService>();
        services.AddScoped<INotificationLog>(sp => sp.GetRequiredService<NoticeService>());
        return services;
    }
}
