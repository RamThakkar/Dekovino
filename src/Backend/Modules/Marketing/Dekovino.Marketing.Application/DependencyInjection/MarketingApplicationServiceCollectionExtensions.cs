using Dekovino.Marketing.Application.Promotions;
using FluentValidation;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Marketing.Application.DependencyInjection;

public static class MarketingApplicationServiceCollectionExtensions
{
    public static IServiceCollection AddMarketingApplication(this IServiceCollection services)
    {
        services.AddValidatorsFromAssemblyContaining<PromotionService>(ServiceLifetime.Scoped, includeInternalTypes: true);
        services.AddScoped<PromotionService>();
        services.AddScoped<StoreOfferService>();
        services.AddScoped<Dekovino.Marketing.Contracts.IPromoCodes, PromoCodes>();
        return services;
    }
}
