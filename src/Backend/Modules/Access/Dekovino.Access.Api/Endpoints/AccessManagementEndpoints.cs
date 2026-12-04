using Dekovino.Access.Application.Management;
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

/// <summary>
/// Access-management API behind the super-admin "Access Management" screen: users and roles, a
/// user's permission matrix (grouped by module), and saving role assignments and per-user
/// permission overrides. Requires <c>SuperAdmin.Access.Manage</c>; the rules about who may
/// change what live in <see cref="IAccessManagement"/>.
/// </summary>
public static class AccessManagementEndpoints
{
    public static IEndpointRouteBuilder MapAccessManagementEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapApiGroup("access", "Access Management")
            .RequireAuthorization(Permissions.SuperAdmin.AccessManage);

        group.MapGet("/users", async Task<Ok<PagedResponse<UserSummary>>> (
                IAccessManagement access, [AsParameters] PageRequest page, string? search, CancellationToken cancellationToken) =>
                TypedResults.Ok((await access.ListUsersAsync(search, page.PageNumber, page.PageSize, cancellationToken)).ToResponse()))
            .WithName("ListUsers");
        group.MapGet("/roles", async Task<Ok<IReadOnlyList<RoleSummary>>> (IAccessManagement access, CancellationToken cancellationToken) =>
                TypedResults.Ok(await access.ListRolesAsync(cancellationToken)))
            .WithName("ListRoles");
        group.MapGet("/users/{id:guid}/access", async Task<Ok<UserAccessView>> (IAccessManagement access, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await access.GetUserAccessAsync(id, cancellationToken)))
            .WithName("GetUserAccess");
        group.MapPut("/users/{id:guid}/access", async Task<NoContent> (
                IAccessManagement access, Guid id, UpdateUserAccessRequest request, CancellationToken cancellationToken) =>
            {
                await access.UpdateUserAccessAsync(id, request, cancellationToken);
                return TypedResults.NoContent();
            })
            .WithValidation<UpdateUserAccessRequest>().WithName("UpdateUserAccess");

        return app;
    }
}
