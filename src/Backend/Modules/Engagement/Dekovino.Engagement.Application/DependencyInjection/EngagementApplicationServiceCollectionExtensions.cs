using Dekovino.BuildingBlocks.Abstractions.Overview;
using Dekovino.Engagement.Application.Designs;
using Dekovino.Engagement.Application.Enquiries;
using FluentValidation;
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
        services.AddValidatorsFromAssemblyContaining<EnquiryService>(ServiceLifetime.Scoped, includeInternalTypes: true);
        services.AddScoped<DesignRequestService>();
        services.AddScoped<EnquiryService>();
        services.AddScoped<IOverviewProvider, EngagementOverviewProvider>();
        return services;
    }
}
