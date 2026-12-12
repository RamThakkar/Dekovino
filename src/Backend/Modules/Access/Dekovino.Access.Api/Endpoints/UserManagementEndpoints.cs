using Dekovino.Access.Application.Users;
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

/// <summary>"User Management" (Super Admin): users with a role, role ID and a View/Add/Edit matrix.</summary>
public static class UserManagementEndpoints
{
    private const string Path = "access/user-management";

    public static IEndpointRouteBuilder MapUserManagementEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapApiGroup(Path, "User Management").RequireAuthorization(Permissions.SuperAdmin.UsersView);

        group.MapGet("/options", (UserManagementService service) => TypedResults.Ok(service.FormOptions()))
            .WithName("GetUserFormOptions").WithSummary("Assignable roles and the modules of the permission matrix.");
        group.MapGet("/", SearchAsync).WithName("SearchManagedUsers").WithSummary("Users of the assignable roles; search name, email, role ID, WhatsApp.");
        group.MapGet("/{id:guid}", GetAsync).WithName("GetManagedUser");
        group.MapPost("/", CreateAsync).WithValidation<CreateUserRequest>()
            .RequireAuthorization(Permissions.SuperAdmin.UsersAdd).WithName("CreateManagedUser");
        group.MapPut("/{id:guid}", UpdateAsync).WithValidation<UpdateUserRequest>()
            .RequireAuthorization(Permissions.SuperAdmin.UsersEdit).WithName("UpdateManagedUser");
        group.MapPost("/{id:guid}/deactivate", async Task<Ok<UserDto>> (UserManagementService service, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.DeactivateAsync(id, cancellationToken)))
            .RequireAuthorization(Permissions.SuperAdmin.UsersEdit).WithName("DeactivateManagedUser")
            .WithSummary("Block sign-in and sign the user out everywhere; history is kept.");
        group.MapPost("/{id:guid}/reactivate", async Task<Ok<UserDto>> (UserManagementService service, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.ReactivateAsync(id, cancellationToken)))
            .RequireAuthorization(Permissions.SuperAdmin.UsersEdit).WithName("ReactivateManagedUser");
        group.MapDelete("/{id:guid}", async Task<NoContent> (UserManagementService service, Guid id, CancellationToken cancellationToken) =>
            {
                await service.RemoveAsync(id, cancellationToken);
                return TypedResults.NoContent();
            })
            .RequireAuthorization(Permissions.SuperAdmin.UsersEdit).WithName("DeleteManagedUser")
            .WithSummary("Delete a user for good; only a deactivated user can be deleted.");

        return app;
    }

    private static async Task<Ok<PagedResponse<UserDto>>> SearchAsync(
        UserManagementService service, [AsParameters] PageRequest page, string? role, string? search, CancellationToken cancellationToken) =>
        TypedResults.Ok((await service.SearchAsync(new SearchUsersQuery(role, search, page.PageNumber, page.PageSize), cancellationToken)).ToResponse());

    private static async Task<Ok<UserDto>> GetAsync(UserManagementService service, Guid id, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.GetAsync(id, cancellationToken));

    private static async Task<Created<UserDto>> CreateAsync(UserManagementService service, CreateUserRequest request, CancellationToken cancellationToken)
    {
        var user = await service.CreateAsync(request, cancellationToken);
        return TypedResults.Created(ApiRouteExtensions.ApiPath($"{Path}/{user.Id}"), user);
    }

    private static async Task<Ok<UserDto>> UpdateAsync(UserManagementService service, Guid id, UpdateUserRequest request, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.UpdateAsync(id, request, cancellationToken));
}
