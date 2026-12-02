using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Catalogue.Application.Categories;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Catalogue.Api.Endpoints;

/// <summary>Product categories. Any signed-in user can list active ones; Super Admin manages them.</summary>
public static class CategoryEndpoints
{
    private const string Path = "catalogue/categories";

    public static IEndpointRouteBuilder MapCategoryEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapApiGroup(Path, "Categories").RequireAuthorization();

        group.MapGet("/", ListAsync).WithName("ListCategories")
            .WithSummary("Categories in display order; includeInactive needs SuperAdmin.Categories.Manage.");
        group.MapPost("/", CreateAsync).WithValidation<CreateCategoryRequest>()
            .RequireAuthorization(Permissions.SuperAdmin.CategoriesManage).WithName("CreateCategory");
        group.MapPut("/{id:guid}", UpdateAsync).WithValidation<UpdateCategoryRequest>()
            .RequireAuthorization(Permissions.SuperAdmin.CategoriesManage).WithName("UpdateCategory");

        return app;
    }

    private static async Task<Results<Ok<IReadOnlyList<CategoryDto>>, ForbidHttpResult>> ListAsync(
        CategoryService service, HttpContext http, bool includeInactive = false, CancellationToken cancellationToken = default)
    {
        if (includeInactive && !http.User.HasClaim(Permissions.ClaimType, Permissions.SuperAdmin.CategoriesManage))
        {
            return TypedResults.Forbid();
        }

        return TypedResults.Ok(await service.ListAsync(includeInactive, cancellationToken));
    }

    private static async Task<Created<CategoryDto>> CreateAsync(CategoryService service, CreateCategoryRequest request, CancellationToken cancellationToken)
    {
        var category = await service.CreateAsync(request, cancellationToken);
        return TypedResults.Created(ApiRouteExtensions.ApiPath($"{Path}/{category.Id}"), category);
    }

    private static async Task<Ok<CategoryDto>> UpdateAsync(CategoryService service, Guid id, UpdateCategoryRequest request, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.UpdateAsync(id, request, cancellationToken));
}
