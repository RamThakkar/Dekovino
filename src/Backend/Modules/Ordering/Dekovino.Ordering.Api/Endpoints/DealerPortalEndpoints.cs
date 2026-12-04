using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Ordering.Application.Orders;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Ordering.Api.Endpoints;

/// <summary>
/// Dealer app: "Buy order requests", "Pending fulfilment" and "Completed orders". Only the
/// signed-in dealer's orders of brands it has activated; the customer's contact details
/// appear only once the order is paid.
/// </summary>
public static class DealerPortalEndpoints
{
    public static IEndpointRouteBuilder MapOrderingDealerPortalEndpoints(this IEndpointRouteBuilder app)
    {
        var orders = app.MapApiGroup("dealer/orders", "Dealer app").RequireAuthorization(Permissions.Dealer.WorkspaceView);
        var edit = Permissions.Dealer.OrdersEdit;

        orders.MapGet("/", async Task<Ok<PagedResponse<OrderSummaryDto>>> (
                OrderService service, ICurrentUser user, [AsParameters] PageRequest page, string? search,
                DealerOrderStage stage = DealerOrderStage.Requests, CancellationToken cancellationToken = default) =>
                TypedResults.Ok((await service.SearchForDealerAsync(user.RequireUserId(), stage, search, page.PageNumber, page.PageSize, cancellationToken))
                    .ToResponse()))
            .WithName("SearchDealerOrders").WithSummary("stage=Requests (needs response, awaiting payment), Fulfilment (paid, out for delivery) or Completed.");
        orders.MapGet("/{id:guid}", async Task<Ok<OrderDetailDto>> (OrderService service, ICurrentUser user, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.GetForDealerAsync(user.RequireUserId(), id, cancellationToken)))
            .WithName("GetDealerOrder");
        orders.MapPost("/{id:guid}/confirm", async Task<Ok<OrderDetailDto>> (
                OrderService service, ICurrentUser user, Guid id, ConfirmOrderRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.ConfirmForDealerAsync(user.RequireUserId(), id, request, cancellationToken)))
            .WithValidation<ConfirmOrderRequest>().RequireAuthorization(edit).WithName("ConfirmDealerOrder")
            .WithSummary("Confirm availability: quantity (up to the ordered one) and delivery days; total only if not quoted yet.");
        orders.MapPost("/{id:guid}/delivery-today", async Task<Ok<OrderDetailDto>> (
                OrderService service, ICurrentUser user, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.DeliverTodayAsync(user.RequireUserId(), id, cancellationToken)))
            .RequireAuthorization(edit).WithName("DeliverDealerOrderToday").WithSummary("Order will be delivered today (paid orders).");
        orders.MapPut("/{id:guid}/challan", async Task<Ok<OrderDetailDto>> (
                OrderService service, ICurrentUser user, Guid id, UploadChallanRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.UploadChallanAsync(user.RequireUserId(), id, request, cancellationToken)))
            .WithValidation<UploadChallanRequest>().RequireAuthorization(edit).WithName("UploadDealerChallan")
            .WithSummary("Upload the delivery challan (purpose delivery-challan); the order is completed.");
        return app;
    }
}
