using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Catalogue.Application.Brands;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Catalogue.Api.Endpoints;

/// <summary>
/// Client portal: the company's assigned brands ("Brand scope" on the overview, and the
/// category → brand steps of "Dealer activation"). Read-only; the client is the caller's tenant.
/// </summary>
public static class ClientPortalEndpoints
{
    public static IEndpointRouteBuilder MapCatalogueClientPortalEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapApiGroup("client/brands", "Client portal").RequireAuthorization(Permissions.Client.OverviewView)
            .MapGet("/", async Task<Ok<PagedResponse<BrandDto>>> (
                    BrandService service, ICurrentUser user, [AsParameters] PageRequest page, string? search, CancellationToken cancellationToken) =>
                    TypedResults.Ok((await service.SearchAsync(
                        new SearchBrandsQuery(user.RequireTenantId(), search, page.PageNumber, page.PageSize), cancellationToken)).ToResponse()))
            .WithName("SearchClientBrands").WithSummary("The company's brands with their categories, access status and product count.");
        return app;
    }
}
