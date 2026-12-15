using Dekovino.BuildingBlocks.Abstractions.Overview;
using Dekovino.Engagement.Application.Designs;
using Dekovino.Engagement.Application.Enquiries;
using Dekovino.Notifications.Contracts;
using FluentValidation;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Engagement.Application.DependencyInjection;

public static class EngagementApplicationServiceCollectionExtensions
{
    public static IServiceCollection AddEngagementApplication(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        services.AddOptions<EngagementOptions>()
            .Bind(configuration.GetSection(EngagementOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();
        services.AddOptions<RequiredNoticeKinds>().Configure<IOptions<EngagementOptions>>((kinds, engagement) =>
        {
            var o = engagement.Value;
            kinds.Add(o.DesignAssignedKind, $"{EngagementOptions.SectionName}:{nameof(o.DesignAssignedKind)}");
            kinds.Add(o.DesignerReminderKind, $"{EngagementOptions.SectionName}:{nameof(o.DesignerReminderKind)}");
            kinds.Add(o.DesignReadyKind, $"{EngagementOptions.SectionName}:{nameof(o.DesignReadyKind)}");
            kinds.Add(o.CustomerFollowUpKind, $"{EngagementOptions.SectionName}:{nameof(o.CustomerFollowUpKind)}");
            kinds.Add(o.DesignRequestedKind, $"{EngagementOptions.SectionName}:{nameof(o.DesignRequestedKind)}");
            kinds.Add(o.EnquiryAnsweredKind, $"{EngagementOptions.SectionName}:{nameof(o.EnquiryAnsweredKind)}");
            kinds.Add(o.EnquiryRaisedKind, $"{EngagementOptions.SectionName}:{nameof(o.EnquiryRaisedKind)}");
        });
        services.AddValidatorsFromAssemblyContaining<EnquiryService>(ServiceLifetime.Scoped, includeInternalTypes: true);
        services.AddScoped<DesignRequestService>();
        services.AddScoped<RoomSceneService>();
        services.AddScoped<EnquiryService>();
        services.AddScoped<IOverviewProvider, EngagementOverviewProvider>();
        return services;
    }
}
