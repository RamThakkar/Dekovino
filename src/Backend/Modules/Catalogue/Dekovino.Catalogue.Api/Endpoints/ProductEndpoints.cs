using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Catalogue.Application.Products;
using Dekovino.Catalogue.Domain;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Catalogue.Api.Endpoints;

/// <summary>The Products screen (Super Admin): a client's products by category and brand.</summary>
public static class ProductEndpoints
{
    private const string Path = "catalogue/products";

    public static IEndpointRouteBuilder MapProductEndpoints(this IEndpointRouteBuilder app)
    {
        var byClient = app.MapApiGroup("catalogue/clients/{clientId:guid}/products", "Products")
            .RequireAuthorization(Permissions.SuperAdmin.ProductsView);
        byClient.MapGet("/", SearchAsync).WithName("SearchProducts")
            .WithSummary("Filter by category, brand, e-catalogue, status, group; search name, code, design code, group; sort Name|Newest|DesignCode.");
        byClient.MapGet("/groups", GroupsAsync).WithName("ListProductGroups").WithSummary("Distinct product groups of the client (group filter).");
        byClient.MapPost("/", CreateAsync).RequireAuthorization(Permissions.SuperAdmin.ProductsAdd).WithValidation<SaveProductRequest>().WithName("CreateProduct");

        var products = app.MapApiGroup(Path, "Products").RequireAuthorization(Permissions.SuperAdmin.ProductsView);
        products.MapGet("/{id:guid}", GetAsync).WithName("GetProduct");
        products.MapPut("/{id:guid}", UpdateAsync).RequireAuthorization(Permissions.SuperAdmin.ProductsEdit).WithValidation<SaveProductRequest>().WithName("UpdateProduct");
        products.MapDelete("/{id:guid}", RemoveAsync).RequireAuthorization(Permissions.SuperAdmin.ProductsEdit).WithName("RemoveProduct");

        return app;
    }

    private static async Task<Ok<PagedResponse<ProductDto>>> SearchAsync(
        ProductService service,
        Guid clientId,
        [AsParameters] PageRequest page,
        Guid? categoryId,
        Guid? brandId,
        Guid? catalogueId,
        PublicationStatus? status,
        string? group,
        string? search,
        ProductSort sort = ProductSort.Name,
        CancellationToken cancellationToken = default) =>
        TypedResults.Ok((await service.SearchAsync(
            new SearchProductsQuery(clientId, categoryId, brandId, catalogueId, status, group, search, sort, page.PageNumber, page.PageSize),
            cancellationToken)).ToResponse());

    private static async Task<Ok<IReadOnlyList<string>>> GroupsAsync(ProductService service, Guid clientId, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.GroupsAsync(clientId, cancellationToken));

    private static async Task<Created<ProductDto>> CreateAsync(ProductService service, Guid clientId, SaveProductRequest request, CancellationToken cancellationToken)
    {
        var product = await service.CreateAsync(clientId, request, cancellationToken);
        return TypedResults.Created(ApiRouteExtensions.ApiPath($"{Path}/{product.Id}"), product);
    }

    private static async Task<Ok<ProductDto>> GetAsync(ProductService service, Guid id, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.GetAsync(id, cancellationToken));

    private static async Task<Ok<ProductDto>> UpdateAsync(ProductService service, Guid id, SaveProductRequest request, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.UpdateAsync(id, request, cancellationToken));

    private static async Task<NoContent> RemoveAsync(ProductService service, Guid id, CancellationToken cancellationToken)
    {
        await service.RemoveAsync(id, cancellationToken);
        return TypedResults.NoContent();
    }
}
