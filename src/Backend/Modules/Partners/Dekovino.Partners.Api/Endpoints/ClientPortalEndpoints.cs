using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Notifications.Contracts;
using Dekovino.Partners.Application.Clients;
using Dekovino.Partners.Application.Dealers;
using Dekovino.Partners.Domain;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Partners.Api.Endpoints;

/// <summary>
/// Client portal: the company profile and "Dealer activation". The client is the
/// caller's tenant (from the token); dealers of other clients are never visible.
/// Dealer details stay read-only here: changes go through the platform administrator.
/// </summary>
public static class ClientPortalEndpoints
{
    public static IEndpointRouteBuilder MapPartnersClientPortalEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapApiGroup("client/profile", "Client portal").RequireAuthorization(Permissions.Client.AccountView)
            .MapGet("/", async Task<Ok<ClientDetailDto>> (ClientService service, ICurrentUser user, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.GetAsync(user.RequireTenantId(), cancellationToken)))
            .WithName("GetClientProfile").WithSummary("The signed-in company: name, contacts, access period, dealer count.");

        var dealers = app.MapApiGroup("client/dealers", "Client portal").RequireAuthorization(Permissions.Client.DealersView);
        dealers.MapGet("/", SearchDealersAsync).WithName("SearchClientDealers")
            .WithSummary("The company's dealers; filter by brand and status, search name, code, mobile.");
        dealers.MapGet("/{id:guid}", async Task<Ok<DealerDetailDto>> (DealerService service, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.GetAsync(id, cancellationToken)))
            .WithName("GetClientDealer");
        dealers.MapPost("/{id:guid}/reminders", async Task<Ok<LoggedNotice>> (DealerService service, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.RemindAsync(id, cancellationToken)))
            .RequireAuthorization(Permissions.Client.DealersEdit).WithName("RemindClientDealer")
            .WithSummary("Remind a dealer waiting for activation. Logged; nothing is sent yet.");

        return app;
    }

    private static async Task<Ok<PagedResponse<DealerSummaryDto>>> SearchDealersAsync(
        DealerService service,
        ICurrentUser user,
        [AsParameters] PageRequest page,
        string? search,
        PartnerStatus? status,
        Guid? brandId,
        CancellationToken cancellationToken) =>
        TypedResults.Ok((await service.SearchAsync(
            new SearchDealersQuery(user.RequireTenantId(), search, status, page.PageNumber, page.PageSize, brandId), cancellationToken)).ToResponse());
}
