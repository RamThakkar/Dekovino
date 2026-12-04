using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Notifications.Contracts;
using Dekovino.Ordering.Application.Orders;
using Dekovino.Ordering.Domain.Orders;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Ordering.Api.Endpoints;

/// <summary>
/// Client portal: "Dealer orders" (monitor, remind the dealer) and "Direct orders"
/// (the company fulfils: confirm terms, then out for delivery and delivered once paid).
/// Only the caller's own orders are visible (tenant filter).
/// </summary>
public static class ClientPortalEndpoints
{
    public static IEndpointRouteBuilder MapOrderingClientPortalEndpoints(this IEndpointRouteBuilder app)
    {
        var orders = app.MapApiGroup("client/orders", "Client portal").RequireAuthorization(Permissions.Client.OrdersView);
        var edit = Permissions.Client.OrdersEdit;

        orders.MapGet("/", SearchAsync).WithName("SearchClientOrders")
            .WithSummary("route=Dealer for dealer orders, route=Direct for direct orders; filter by dealer, status, awaiting party, overdue.");
        orders.MapGet("/{id:guid}", async Task<Ok<OrderDetailDto>> (OrderService service, Guid id, CancellationToken cancellationToken) =>
            TypedResults.Ok(await service.GetAsync(id, cancellationToken))).WithName("GetClientOrder");
        orders.MapPost("/{id:guid}/reminders", async Task<Ok<LoggedNotice>> (OrderService service, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.RemindDealerAsync(id, cancellationToken)))
            .RequireAuthorization(edit).WithName("RemindOrderDealer")
            .WithSummary("Dealer orders waiting for the dealer: log a reminder. Nothing is sent yet.");
        orders.MapPost("/{id:guid}/confirm", async Task<Ok<OrderDetailDto>> (
                OrderService service, Guid id, ConfirmOrderRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.ConfirmAsync(id, request, OrderRoute.Direct, cancellationToken)))
            .WithValidation<ConfirmOrderRequest>().RequireAuthorization(edit).WithName("ConfirmDirectOrder")
            .WithSummary("Direct orders just placed: confirm the available quantity, delivery days and total. The customer pays next.");
        orders.MapPost("/{id:guid}/status", async Task<Ok<OrderDetailDto>> (
                OrderService service, Guid id, ChangeOrderStatusRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.FulfilAsync(id, request, OrderRoute.Direct, cancellationToken)))
            .WithValidation<ChangeOrderStatusRequest>().RequireAuthorization(edit).WithName("FulfilDirectOrder")
            .WithSummary("Paid direct orders: move to a fulfilment status (Ordering:FulfilmentStatuses).");
        return app;
    }

    private static async Task<Ok<PagedResponse<OrderSummaryDto>>> SearchAsync(
        OrderService service,
        ICurrentUser user,
        [AsParameters] PageRequest page,
        OrderRoute? route,
        Guid? dealerId,
        OrderStatus? status,
        AwaitingParty? awaiting,
        bool? overdue,
        string? search,
        CancellationToken cancellationToken) =>
        TypedResults.Ok((await service.SearchAsync(
            new SearchOrdersQuery(route, user.RequireTenantId(), dealerId, status, awaiting, overdue, BillingFilter.All, search, page.PageNumber, page.PageSize),
            cancellationToken)).ToResponse());
}
