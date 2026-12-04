using Dekovino.Partners.Application.Clients;
using Dekovino.Partners.Application.Common;
using Dekovino.Partners.Application.Dealers;
using FluentValidation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Partners.Application.DependencyInjection;

public static class PartnersApplicationServiceCollectionExtensions
{
    public static IServiceCollection AddPartnersApplication(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);

        services.AddOptions<PartnersOptions>()
            .Bind(configuration.GetSection(PartnersOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.AddValidatorsFromAssemblyContaining<ClientService>(ServiceLifetime.Scoped, includeInternalTypes: true);
        services.AddScoped<PartnerServiceDependencies>();
        services.AddScoped<ClientService>();
        services.AddScoped<DealerService>();
        services.AddScoped<Dekovino.BuildingBlocks.Abstractions.Overview.IOverviewProvider, PartnersOverviewProvider>();
        return services;
    }
}
