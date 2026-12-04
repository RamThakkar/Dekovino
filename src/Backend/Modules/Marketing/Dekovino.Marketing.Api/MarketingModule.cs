using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Marketing.Api.Endpoints;
using Dekovino.Marketing.Application.DependencyInjection;
using Dekovino.Marketing.Domain.Promotions;
using Dekovino.Marketing.Infrastructure.DependencyInjection;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Marketing.Api;

/// <summary>Entry point of the Marketing module (promo codes, discounted ranges) for the API host.</summary>
public static class MarketingModule
{
    public static IServiceCollection AddMarketingModule(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddMarketingApplication();
        services.AddMarketingInfrastructure(configuration);
        return services;
    }

    public static IEndpointRouteBuilder MapMarketingModule(this IEndpointRouteBuilder app)
    {
        app.MapPromotionEndpoints(PromotionKind.PromoCode, "marketing/promo-codes", "Promo codes",
            new PromotionEndpoints.ScreenPermissions(Permissions.SuperAdmin.PromoCodesView, Permissions.SuperAdmin.PromoCodesAdd, Permissions.SuperAdmin.PromoCodesEdit));
        app.MapPromotionEndpoints(PromotionKind.DiscountedRange, "marketing/discounted-ranges", "Discounted ranges",
            new PromotionEndpoints.ScreenPermissions(Permissions.SuperAdmin.DiscountedRangesView, Permissions.SuperAdmin.DiscountedRangesAdd, Permissions.SuperAdmin.DiscountedRangesEdit));
        app.MapStoreOfferEndpoints();
        return app;
    }
}
