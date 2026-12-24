using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Catalogue.Application.ECatalogues;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Catalogue.Api.Endpoints;

/// <summary>"Upload e-catalogue" and the catalog table under a brand in Brand Management.</summary>
public static class ECatalogueEndpoints
{
    private const string Path = "catalogue/e-catalogues";

    public static IEndpointRouteBuilder MapECatalogueEndpoints(this IEndpointRouteBuilder app)
    {
        var byClient = app.MapApiGroup("catalogue/clients/{clientId:guid}/e-catalogues", "E-catalogues")
            .RequireAuthorization(Permissions.SuperAdmin.CataloguesView);
        byClient.MapGet("/", SearchAsync).WithName("SearchECatalogues")
            .WithSummary("Search the client's e-catalogues.");
        byClient.MapPost("/", UploadAsync).RequireAuthorization(Permissions.SuperAdmin.CataloguesAdd).WithValidation<UploadECatalogueRequest>().WithName("UploadECatalogue")
            .WithSummary("Save an uploaded PDF (purpose e-catalogue) under a category and brand.");

        var all = app.MapApiGroup(Path, "E-catalogues").RequireAuthorization(Permissions.SuperAdmin.CataloguesView);
        all.MapGet("/", SearchAllAsync).WithName("SearchAllECatalogues")
            .WithSummary("Search every uploaded e-catalogue (all clients, or one with clientId), newest first.");
        all.MapGet("/{id:guid}", GetAsync).WithName("GetECatalogue")
            .WithSummary("Get an e-catalogue.");

        app.MapApiGroup("catalogue/brands", "Brands").RequireAuthorization(Permissions.SuperAdmin.BrandsView)
            .MapGet("/{brandId:guid}/catalogues", ListForBrandAsync).WithName("ListBrandCatalogues")
            .WithSummary("Brand Management: the brand's catalogs with their design counts.");

        return app;
    }

    private static async Task<Ok<PagedResponse<ECatalogueDto>>> SearchAsync(
        ECatalogueService service, Guid clientId, [AsParameters] PageRequest page, Guid? categoryId, Guid? brandId, string? search,
        CancellationToken cancellationToken) =>
        TypedResults.Ok((await service.SearchAsync(
            new SearchECataloguesQuery(clientId, categoryId, brandId, search, page.PageNumber, page.PageSize), cancellationToken)).ToResponse());

    private static async Task<Ok<PagedResponse<ECatalogueDto>>> SearchAllAsync(
        ECatalogueService service, [AsParameters] PageRequest page, Guid? clientId, string? search, CancellationToken cancellationToken) =>
        TypedResults.Ok((await service.SearchAllAsync(
            new SearchAllECataloguesQuery(clientId, search, page.PageNumber, page.PageSize), cancellationToken)).ToResponse());

    private static async Task<Created<ECatalogueDto>> UploadAsync(
        ECatalogueService service, Guid clientId, UploadECatalogueRequest request, CancellationToken cancellationToken)
    {
        var catalogue = await service.UploadAsync(clientId, request, cancellationToken);
        return TypedResults.Created(ApiRouteExtensions.ApiPath($"{Path}/{catalogue.Id}"), catalogue);
    }

    private static async Task<Ok<ECatalogueDto>> GetAsync(ECatalogueService service, Guid id, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.GetAsync(id, cancellationToken));

    private static async Task<Ok<IReadOnlyList<ECatalogueDto>>> ListForBrandAsync(
        ECatalogueService service, Guid brandId, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.ListForBrandAsync(brandId, cancellationToken));
}
