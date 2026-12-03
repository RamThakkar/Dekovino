using Dekovino.Access.Application.Dashboards;
using Dekovino.Access.Domain.Dashboards;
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

/// <summary>"Dashboard access" (Super Admin): client users' dashboard grants.</summary>
public static class DashboardAccessEndpoints
{
    private const string Path = "access/dashboard-access";

    public static IEndpointRouteBuilder MapDashboardAccessEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapApiGroup(Path, "Dashboard access").RequireAuthorization(Permissions.SuperAdmin.DashboardAccessView);
        var edit = Permissions.SuperAdmin.DashboardAccessEdit;

        group.MapGet("/dashboards", (DashboardAccessService service) => TypedResults.Ok(service.Dashboards())).WithName("ListDashboards");
        group.MapGet("/", SearchAsync).WithName("SearchDashboardGrants")
            .WithSummary("Grants by client, dashboard and status (Active or Expired); search code, user name or email.");
        group.MapGet("/{id:guid}", GetAsync).WithName("GetDashboardGrant");
        group.MapPost("/", CreateAsync).WithValidation<CreateDashboardGrantRequest>()
            .RequireAuthorization(Permissions.SuperAdmin.DashboardAccessAdd).WithName("CreateDashboardGrant");
        group.MapPut("/{id:guid}", UpdateAsync).WithValidation<UpdateDashboardGrantRequest>().RequireAuthorization(edit).WithName("UpdateDashboardGrant");
        group.MapDelete("/{id:guid}", RemoveAsync).RequireAuthorization(edit).WithName("RemoveDashboardGrant");
        return app;
    }

    private static async Task<Ok<PagedResponse<DashboardGrantDto>>> SearchAsync(
        DashboardAccessService service, [AsParameters] PageRequest page, Guid? clientId, string? dashboard, DashboardGrantState? status,
        string? search, CancellationToken cancellationToken) =>
        TypedResults.Ok((await service.SearchAsync(
            new SearchDashboardGrantsQuery(clientId, dashboard, status, search, page.PageNumber, page.PageSize), cancellationToken)).ToResponse());

    private static async Task<Ok<DashboardGrantDto>> GetAsync(DashboardAccessService service, Guid id, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.GetAsync(id, cancellationToken));

    private static async Task<Created<DashboardGrantDto>> CreateAsync(
        DashboardAccessService service, CreateDashboardGrantRequest request, CancellationToken cancellationToken)
    {
        var grant = await service.CreateAsync(request, cancellationToken);
        return TypedResults.Created(ApiRouteExtensions.ApiPath($"{Path}/{grant.Id}"), grant);
    }

    private static async Task<Ok<DashboardGrantDto>> UpdateAsync(
        DashboardAccessService service, Guid id, UpdateDashboardGrantRequest request, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.UpdateAsync(id, request, cancellationToken));

    private static async Task<NoContent> RemoveAsync(DashboardAccessService service, Guid id, CancellationToken cancellationToken)
    {
        await service.RemoveAsync(id, cancellationToken);
        return TypedResults.NoContent();
    }
}
