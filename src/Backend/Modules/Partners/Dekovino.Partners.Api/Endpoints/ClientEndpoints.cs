using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Partners.Application.Clients;
using Dekovino.Partners.Application.Common;
using Dekovino.Partners.Domain;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Partners.Api.Endpoints;

/// <summary>
/// "Onboard clients" and "Manage clients" (Super Admin). Thin adapters over
/// <see cref="ClientService"/>; errors become ProblemDetails in the global handler.
/// </summary>
public static class ClientEndpoints
{
    private const string Path = "partners/clients";

    public static IEndpointRouteBuilder MapClientEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapApiGroup(Path, "Clients").RequireAuthorization(Permissions.SuperAdmin.ClientsView);

        group.MapGet("/", SearchAsync).WithName("SearchClients").WithSummary("List clients with dealer counts; search by code, name or email.");
        group.MapGet("/{id:guid}", GetAsync).WithName("GetClient");
        group.MapPost("/", OnboardAsync).RequireAuthorization(Permissions.SuperAdmin.ClientsAdd).WithValidation<OnboardClientRequest>().WithName("OnboardClient")
            .WithSummary("Onboard a client, optionally with a sign-in password and an ID proof upload.");
        group.MapPut("/{id:guid}", UpdateAsync).RequireAuthorization(Permissions.SuperAdmin.ClientsEdit).WithValidation<UpdateClientRequest>().WithName("UpdateClient");
        group.MapPost("/import", ImportAsync).RequireAuthorization(Permissions.SuperAdmin.ClientsAdd).WithValidation<ImportClientsRequest>().WithName("ImportClients")
            .WithSummary("Create clients from parsed CSV rows: all rows or none.");
        group.MapPost("/{id:guid}/renew", RenewAsync).RequireAuthorization(Permissions.SuperAdmin.ClientsEdit).WithValidation<RenewAccessRequest>().WithName("RenewClientAccess");
        group.MapPost("/{id:guid}/revoke", RevokeAsync).RequireAuthorization(Permissions.SuperAdmin.ClientsEdit).WithName("RevokeClientAccess");
        group.MapPost("/{id:guid}/restore", RestoreAsync).RequireAuthorization(Permissions.SuperAdmin.ClientsEdit).WithName("RestoreClientAccess");
        group.MapPut("/{id:guid}/password", SetPasswordAsync).RequireAuthorization(Permissions.SuperAdmin.ClientsEdit).WithValidation<SetPasswordRequest>().WithName("SetClientPassword");
        group.MapDelete("/{id:guid}", RemoveAsync).RequireAuthorization(Permissions.SuperAdmin.ClientsEdit).WithName("RemoveClient")
            .WithSummary("Remove a client (refused while it still has dealers).");

        return app;
    }

    private static async Task<Ok<PagedResponse<ClientSummaryDto>>> SearchAsync(
        ClientService service, [AsParameters] PageRequest page, string? search, PartnerStatus? status, CancellationToken cancellationToken) =>
        TypedResults.Ok((await service.SearchAsync(new SearchClientsQuery(search, status, page.PageNumber, page.PageSize), cancellationToken)).ToResponse());

    private static async Task<Ok<ClientDetailDto>> GetAsync(ClientService service, Guid id, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.GetAsync(id, cancellationToken));

    private static async Task<Created<ClientDetailDto>> OnboardAsync(ClientService service, OnboardClientRequest request, CancellationToken cancellationToken)
    {
        var client = await service.OnboardAsync(request, cancellationToken);
        return TypedResults.Created(ApiRouteExtensions.ApiPath($"{Path}/{client.Id}"), client);
    }

    private static async Task<Ok<ClientDetailDto>> UpdateAsync(ClientService service, Guid id, UpdateClientRequest request, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.UpdateAsync(id, request, cancellationToken));

    private static async Task<Ok<ImportResult>> ImportAsync(ClientService service, ImportClientsRequest request, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.ImportAsync(request, cancellationToken));

    private static async Task<NoContent> RenewAsync(ClientService service, Guid id, RenewAccessRequest request, CancellationToken cancellationToken)
    {
        await service.RenewAsync(id, request, cancellationToken);
        return TypedResults.NoContent();
    }

    private static async Task<NoContent> RevokeAsync(ClientService service, Guid id, CancellationToken cancellationToken)
    {
        await service.RevokeAsync(id, cancellationToken);
        return TypedResults.NoContent();
    }

    private static async Task<NoContent> RestoreAsync(ClientService service, Guid id, CancellationToken cancellationToken)
    {
        await service.RestoreAsync(id, cancellationToken);
        return TypedResults.NoContent();
    }

    private static async Task<NoContent> SetPasswordAsync(ClientService service, Guid id, SetPasswordRequest request, CancellationToken cancellationToken)
    {
        await service.SetPasswordAsync(id, request, cancellationToken);
        return TypedResults.NoContent();
    }

    private static async Task<NoContent> RemoveAsync(ClientService service, Guid id, CancellationToken cancellationToken)
    {
        await service.RemoveAsync(id, cancellationToken);
        return TypedResults.NoContent();
    }
}
