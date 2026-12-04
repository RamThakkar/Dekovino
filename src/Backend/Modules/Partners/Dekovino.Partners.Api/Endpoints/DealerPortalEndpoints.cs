using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Partners.Application.Dealers;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Partners.Api.Endpoints;

/// <summary>
/// Dealer app: "Access &amp; brands". The dealer is the signed-in account's dealer; its
/// details stay read-only here (changes go through Admin), but it activates its brands.
/// </summary>
public static class DealerPortalEndpoints
{
    public static IEndpointRouteBuilder MapPartnersDealerPortalEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapApiGroup("dealer/profile", "Dealer app").RequireAuthorization(Permissions.Dealer.WorkspaceView)
            .MapGet("/", async Task<Ok<DealerDetailDto>> (DealerService service, ICurrentUser user, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.GetForUserAsync(user.RequireUserId(), cancellationToken)))
            .WithName("GetDealerProfile").WithSummary("The signed-in dealer: details, assigned brands, which are active, ID proof.");

        app.MapApiGroup("dealer/brands", "Dealer app").RequireAuthorization(Permissions.Dealer.BrandsEdit)
            .MapPut("/{brandId:guid}", async Task<Ok<DealerDetailDto>> (
                    DealerService service, ICurrentUser user, Guid brandId, SetBrandActivationRequest request, CancellationToken cancellationToken) =>
                {
                    var dealerId = await service.DealerIdOfUserAsync(user.RequireUserId(), cancellationToken);
                    return TypedResults.Ok(await service.SetBrandActiveAsync(dealerId, brandId, request.Active, cancellationToken));
                })
            .WithName("SetDealerBrandActivation")
            .WithSummary("Activate or deactivate an assigned brand; only active brands' orders reach the dealer.");
        return app;
    }
}
