using Dekovino.Access.Application.Designers;
using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Access.Api.Endpoints;

/// <summary>"Designer access" (Super Admin): designers and the work areas they can open.</summary>
public static class DesignerAccessEndpoints
{
    private const string Path = "access/designers";

    public static IEndpointRouteBuilder MapDesignerAccessEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapApiGroup(Path, "Designer access").RequireAuthorization(Permissions.SuperAdmin.DesignersView);
        var edit = Permissions.SuperAdmin.DesignersEdit;

        group.MapGet("/work-areas", (DesignerAccessService service) => TypedResults.Ok(service.WorkAreas())).WithName("ListDesignerWorkAreas");
        group.MapGet("/", SearchAsync).WithName("SearchDesigners");
        group.MapGet("/{id:guid}", GetAsync).WithName("GetDesigner");
        group.MapPost("/", CreateAsync).WithValidation<SaveDesignerRequest>()
            .RequireAuthorization(Permissions.SuperAdmin.DesignersAdd).WithName("CreateDesigner");
        group.MapPut("/{id:guid}", UpdateAsync).WithValidation<SaveDesignerRequest>().RequireAuthorization(edit).WithName("UpdateDesigner");
        group.MapPost("/{id:guid}/revoke", RevokeAsync).RequireAuthorization(edit).WithName("RevokeDesigner");
        group.MapPost("/{id:guid}/restore", RestoreAsync).RequireAuthorization(edit).WithName("RestoreDesigner");
        group.MapDelete("/{id:guid}", RemoveAsync).RequireAuthorization(edit).WithName("RemoveDesigner");
        return app;
    }

    private static async Task<Ok<PagedResponse<DesignerDto>>> SearchAsync(
        DesignerAccessService service, [AsParameters] PageRequest page, string? search, CancellationToken cancellationToken) =>
        TypedResults.Ok((await service.SearchAsync(new SearchDesignersQuery(search, page.PageNumber, page.PageSize), cancellationToken)).ToResponse());

    private static async Task<Ok<DesignerDto>> GetAsync(DesignerAccessService service, Guid id, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.GetAsync(id, cancellationToken));

    private static async Task<Created<DesignerDto>> CreateAsync(DesignerAccessService service, SaveDesignerRequest request, CancellationToken cancellationToken)
    {
        var designer = await service.CreateAsync(request, cancellationToken);
        return TypedResults.Created(ApiRouteExtensions.ApiPath($"{Path}/{designer.Id}"), designer);
    }

    private static async Task<Ok<DesignerDto>> UpdateAsync(DesignerAccessService service, Guid id, SaveDesignerRequest request, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.UpdateAsync(id, request, cancellationToken));

    private static async Task<NoContent> RevokeAsync(DesignerAccessService service, Guid id, CancellationToken cancellationToken)
    {
        await service.RevokeAsync(id, cancellationToken);
        return TypedResults.NoContent();
    }

    private static async Task<NoContent> RestoreAsync(DesignerAccessService service, Guid id, CancellationToken cancellationToken)
    {
        await service.RestoreAsync(id, cancellationToken);
        return TypedResults.NoContent();
    }

    private static async Task<NoContent> RemoveAsync(DesignerAccessService service, Guid id, CancellationToken cancellationToken)
    {
        await service.RemoveAsync(id, cancellationToken);
        return TypedResults.NoContent();
    }
}
