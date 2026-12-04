using Dekovino.Billing.Application.Packages;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Billing.Api.Endpoints;

/// <summary>Premium packages on the storefront (custom design, room upload), open to guests.</summary>
public static class StorePackageEndpoints
{
    public static IEndpointRouteBuilder MapStorePackageEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapApiGroup("store/packages", "Storefront").AllowAnonymous()
            .MapGet("/", async Task<Ok<IReadOnlyList<PackageDto>>> (PackageService service, CancellationToken cancellationToken) =>
                TypedResults.Ok((await service.SearchAsync(new SearchPackagesQuery(null, true, 1, PageRequest.MaxPageSize), cancellationToken)).Items))
            .WithName("GetStorePackages").WithSummary("Active packages with price and validity.");
        return app;
    }
}
