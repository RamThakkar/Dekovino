using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.Catalogue.Application.Banners;
using Dekovino.Catalogue.Application.Storefront;
using Dekovino.Catalogue.Domain.Banners;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Catalogue.Api.Endpoints;

/// <summary>
/// The customer storefront, open to guests: browse category → brand / e-catalogue → design →
/// texture, search, filter, sort, the product page and the home banners. Read only.
/// </summary>
public static class StorefrontEndpoints
{
    public const string Tag = "Storefront";

    public static IEndpointRouteBuilder MapCatalogueStorefrontEndpoints(this IEndpointRouteBuilder app)
    {
        var store = app.MapApiGroup("store", Tag).AllowAnonymous();

        store.MapGet("/categories", async Task<Ok<IReadOnlyList<StoreCategoryDto>>> (StorefrontService service, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.CategoriesAsync(cancellationToken)))
            .WithName("GetStoreCategories").WithSummary("Active categories with how many brands and products can be browsed.");

        store.MapGet("/brands", async Task<Ok<IReadOnlyList<StoreBrandDto>>> (
                StorefrontService service, Guid? categoryId, string? search, StoreBrandSort sort = StoreBrandSort.Featured,
                CancellationToken cancellationToken = default) =>
                TypedResults.Ok(await service.BrandsAsync(categoryId, search, sort, cancellationToken)))
            .WithName("GetStoreBrands").WithSummary("Brands (sort=Featured: with an e-catalogue first, then A to Z; or Name).");

        store.MapGet("/catalogues", async Task<Ok<IReadOnlyList<StoreCatalogueDto>>> (
                StorefrontService service, Guid? categoryId, Guid? brandId, string? search, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.CataloguesAsync(categoryId, brandId, search, cancellationToken)))
            .WithName("GetStoreCatalogues").WithSummary("E-catalogue PDFs to open or download.");

        store.MapGet("/products", async Task<Ok<PagedResponse<StoreProductDto>>> (
                StorefrontService service, [AsParameters] PageRequest page, Guid? categoryId, Guid? brandId, Guid? catalogueId,
                string? group, string? finish, string? search, bool discountedOnly = false, StoreProductSort sort = StoreProductSort.Name,
                CancellationToken cancellationToken = default) =>
                TypedResults.Ok((await service.ProductsAsync(
                    new StoreProductsQuery(categoryId, brandId, catalogueId, group, finish, discountedOnly, search, sort, page.PageNumber, page.PageSize),
                    cancellationToken)).ToResponse()))
            .WithName("SearchStoreProducts").WithSummary("Designs: filter by category, brand, catalogue, style group, finish, offers; sort Name, NameDescending, Newest.");

        store.MapGet("/products/filters", async Task<Ok<StoreFiltersDto>> (
                StorefrontService service, Guid? categoryId, Guid? brandId, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.FiltersAsync(categoryId, brandId, cancellationToken)))
            .WithName("GetStoreProductFilters").WithSummary("Style groups and finishes available for a category and/or brand.");

        store.MapGet("/products/{id:guid}", async Task<Ok<StoreProductDetailDto>> (StorefrontService service, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.ProductAsync(id, cancellationToken)))
            .WithName("GetStoreProduct").WithSummary("Product page: full sheet and close-up images, finishes, size, discount, e-catalogue, related samples.");

        store.MapGet("/banners", async Task<Ok<IReadOnlyList<BannerDto>>> (BannerService service, CancellationToken cancellationToken) =>
                TypedResults.Ok((await service.SearchAsync(new SearchBannersQuery(null, BannerState.Published, 1, PageRequest.MaxPageSize), cancellationToken)).Items))
            .WithName("GetStoreBanners").WithSummary("Home banners in display order (published, not expired).");

        return app;
    }
}
