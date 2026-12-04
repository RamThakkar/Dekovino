using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.Marketing.Application.Promotions;
using Dekovino.Marketing.Domain.Promotions;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Marketing.Api.Endpoints;

/// <summary>Storefront "Promotions &amp; offers", open to guests.</summary>
public static class StoreOfferEndpoints
{
    public static IEndpointRouteBuilder MapStoreOfferEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapApiGroup("store/offers", "Storefront").AllowAnonymous()
            .MapGet("/", async Task<Ok<IReadOnlyList<StoreOfferDto>>> (
                    StoreOfferService service, PromotionKind? kind, Guid? brandId, CancellationToken cancellationToken) =>
                    TypedResults.Ok(await service.ListAsync(kind, brandId, cancellationToken)))
            .WithName("GetStoreOffers").WithSummary("Valid promo codes (the name is the code) and discounted ranges on products that can be bought.");
        return app;
    }
}
