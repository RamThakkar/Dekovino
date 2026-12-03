using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Catalogue.Application.Banners;
using Dekovino.Catalogue.Domain.Banners;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Catalogue.Api.Endpoints;

/// <summary>The Banners screen (Super Admin): storefront banners in display order.</summary>
public static class BannerEndpoints
{
    private const string Path = "catalogue/banners";

    public static IEndpointRouteBuilder MapBannerEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapApiGroup(Path, "Banners").RequireAuthorization(Permissions.SuperAdmin.BannersView);
        group.MapGet("/", SearchAsync).WithName("SearchBanners").WithSummary("Banners by display order; status Draft|Published|Expired.");
        group.MapGet("/{id:guid}", GetAsync).WithName("GetBanner");
        group.MapPost("/", CreateAsync).RequireAuthorization(Permissions.SuperAdmin.BannersAdd).WithValidation<SaveBannerRequest>().WithName("CreateBanner");
        group.MapPut("/{id:guid}", UpdateAsync).RequireAuthorization(Permissions.SuperAdmin.BannersEdit).WithValidation<SaveBannerRequest>().WithName("UpdateBanner");
        group.MapDelete("/{id:guid}", RemoveAsync).RequireAuthorization(Permissions.SuperAdmin.BannersEdit).WithName("RemoveBanner");
        return app;
    }

    private static async Task<Ok<PagedResponse<BannerDto>>> SearchAsync(
        BannerService service, [AsParameters] PageRequest page, string? search, BannerState? status, CancellationToken cancellationToken) =>
        TypedResults.Ok((await service.SearchAsync(new SearchBannersQuery(search, status, page.PageNumber, page.PageSize), cancellationToken)).ToResponse());

    private static async Task<Ok<BannerDto>> GetAsync(BannerService service, Guid id, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.GetAsync(id, cancellationToken));

    private static async Task<Created<BannerDto>> CreateAsync(BannerService service, SaveBannerRequest request, CancellationToken cancellationToken)
    {
        var banner = await service.CreateAsync(request, cancellationToken);
        return TypedResults.Created(ApiRouteExtensions.ApiPath($"{Path}/{banner.Id}"), banner);
    }

    private static async Task<Ok<BannerDto>> UpdateAsync(BannerService service, Guid id, SaveBannerRequest request, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.UpdateAsync(id, request, cancellationToken));

    private static async Task<NoContent> RemoveAsync(BannerService service, Guid id, CancellationToken cancellationToken)
    {
        await service.RemoveAsync(id, cancellationToken);
        return TypedResults.NoContent();
    }
}
