using Dekovino.Billing.Application.Packages;
using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Billing.Api.Endpoints;

/// <summary>"Package prices" (Super Admin).</summary>
public static class PackageEndpoints
{
    private const string Path = "billing/packages";

    public static IEndpointRouteBuilder MapPackageEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapApiGroup(Path, "Packages").RequireAuthorization(Permissions.SuperAdmin.PackagesView);
        group.MapGet("/", SearchAsync).WithName("SearchPackages");
        group.MapGet("/{id:guid}", GetAsync).WithName("GetPackage");
        group.MapPost("/", CreateAsync).RequireAuthorization(Permissions.SuperAdmin.PackagesAdd).WithValidation<SavePackageRequest>().WithName("CreatePackage");
        group.MapPut("/{id:guid}", UpdateAsync).RequireAuthorization(Permissions.SuperAdmin.PackagesEdit).WithValidation<SavePackageRequest>().WithName("UpdatePackage");
        group.MapDelete("/{id:guid}", RemoveAsync).RequireAuthorization(Permissions.SuperAdmin.PackagesEdit).WithName("RemovePackage");
        return app;
    }

    private static async Task<Ok<PagedResponse<PackageDto>>> SearchAsync(
        PackageService service, [AsParameters] PageRequest page, string? search, bool? isActive, CancellationToken cancellationToken) =>
        TypedResults.Ok((await service.SearchAsync(new SearchPackagesQuery(search, isActive, page.PageNumber, page.PageSize), cancellationToken)).ToResponse());

    private static async Task<Ok<PackageDto>> GetAsync(PackageService service, Guid id, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.GetAsync(id, cancellationToken));

    private static async Task<Created<PackageDto>> CreateAsync(PackageService service, SavePackageRequest request, CancellationToken cancellationToken)
    {
        var package = await service.CreateAsync(request, cancellationToken);
        return TypedResults.Created(ApiRouteExtensions.ApiPath($"{Path}/{package.Id}"), package);
    }

    private static async Task<Ok<PackageDto>> UpdateAsync(PackageService service, Guid id, SavePackageRequest request, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.UpdateAsync(id, request, cancellationToken));

    private static async Task<NoContent> RemoveAsync(PackageService service, Guid id, CancellationToken cancellationToken)
    {
        await service.RemoveAsync(id, cancellationToken);
        return TypedResults.NoContent();
    }
}
