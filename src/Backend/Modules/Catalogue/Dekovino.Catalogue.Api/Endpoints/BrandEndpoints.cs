using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Catalogue.Application.Brands;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Catalogue.Api.Endpoints;

/// <summary>"Brand Management" (Super Admin): a client's brands, add and activate/renew.</summary>
public static class BrandEndpoints
{
    private const string Path = "catalogue/brands";

    public static IEndpointRouteBuilder MapBrandEndpoints(this IEndpointRouteBuilder app)
    {
        var byClient = app.MapApiGroup("catalogue/clients/{clientId:guid}/brands", "Brands")
            .RequireAuthorization(Permissions.SuperAdmin.BrandsView);
        byClient.MapGet("/", SearchAsync).WithName("SearchBrands").WithSummary("A client's brands; search by code or name.");
        byClient.MapPost("/", RegisterAsync).RequireAuthorization(Permissions.SuperAdmin.BrandsAdd).WithValidation<RegisterBrandRequest>().WithName("RegisterBrand")
            .WithSummary("Add a brand (starts as Pending activation).");

        var brands = app.MapApiGroup(Path, "Brands").RequireAuthorization(Permissions.SuperAdmin.BrandsView);
        brands.MapGet("/{id:guid}", GetAsync).WithName("GetBrand");
        brands.MapPost("/{id:guid}/activate", ActivateAsync).RequireAuthorization(Permissions.SuperAdmin.BrandsEdit).WithValidation<ActivateBrandRequest>().WithName("ActivateBrand")
            .WithSummary("Activate or renew a brand until a date (today or later).");
        brands.MapPost("/{id:guid}/revoke", RevokeAsync).RequireAuthorization(Permissions.SuperAdmin.BrandsEdit).WithName("RevokeBrand")
            .WithSummary("Withdraw a brand's access at any time; Activate / Renew restores it.");

        return app;
    }

    private static async Task<Ok<PagedResponse<BrandDto>>> SearchAsync(
        BrandService service, Guid clientId, [AsParameters] PageRequest page, string? search, CancellationToken cancellationToken) =>
        TypedResults.Ok((await service.SearchAsync(new SearchBrandsQuery(clientId, search, page.PageNumber, page.PageSize), cancellationToken)).ToResponse());

    private static async Task<Created<BrandDto>> RegisterAsync(
        BrandService service, Guid clientId, RegisterBrandRequest request, CancellationToken cancellationToken)
    {
        var brand = await service.RegisterAsync(clientId, request, cancellationToken);
        return TypedResults.Created(ApiRouteExtensions.ApiPath($"{Path}/{brand.Id}"), brand);
    }

    private static async Task<Ok<BrandDto>> GetAsync(BrandService service, Guid id, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.GetAsync(id, cancellationToken));

    private static async Task<Ok<BrandDto>> RevokeAsync(BrandService service, Guid id, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.RevokeAsync(id, cancellationToken));

    private static async Task<Ok<BrandDto>> ActivateAsync(BrandService service, Guid id, ActivateBrandRequest request, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.ActivateAsync(id, request, cancellationToken));
}
