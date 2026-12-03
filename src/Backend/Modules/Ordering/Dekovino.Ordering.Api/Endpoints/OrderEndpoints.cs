using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Ordering.Application.Orders;
using Dekovino.Ordering.Domain.Orders;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Ordering.Api.Endpoints;

/// <summary>"Order console" and the billing queue on "Payments &amp; subscriptions" (Super Admin).</summary>
public static class OrderEndpoints
{
    private const string Path = "ordering/orders";

    public static IEndpointRouteBuilder MapOrderEndpoints(this IEndpointRouteBuilder app)
    {
        var orders = app.MapApiGroup(Path, "Orders").RequireAuthorization(Permissions.SuperAdmin.OrdersView);
        var edit = Permissions.SuperAdmin.OrdersEdit;

        orders.MapGet("/", SearchAsync).WithName("SearchOrders")
            .WithSummary("Filter by route, client, dealer, status, awaiting party, overdue; search code, customer, product, design code.");
        orders.MapGet("/{id:guid}", GetAsync).WithName("GetOrder");
        orders.MapPost("/", PlaceAsync).WithValidation<PlaceOrderRequest>()
            .RequireAuthorization(Permissions.SuperAdmin.OrdersAdd).WithName("PlaceOrder");
        orders.MapPut("/{id:guid}/quote", SetQuoteAsync).WithValidation<SetQuoteRequest>().RequireAuthorization(edit).WithName("SetOrderQuote");
        orders.MapPost("/{id:guid}/status", ChangeStatusAsync).WithValidation<ChangeOrderStatusRequest>().RequireAuthorization(edit)
            .WithName("ChangeOrderStatus").WithSummary("Move the order to a later status (never back; payment needs a quote).");

        app.MapApiGroup("billing/queue", "Payments").RequireAuthorization(Permissions.SuperAdmin.PaymentsView)
            .MapGet("/", BillingQueueAsync).WithName("BillingQueue")
            .WithSummary("Payments screen: orders filtered All, QuotesPending or PaymentActivity.");

        return app;
    }

    private static async Task<Ok<PagedResponse<OrderSummaryDto>>> SearchAsync(
        OrderService service,
        [AsParameters] PageRequest page,
        OrderRoute? route,
        Guid? clientId,
        Guid? dealerId,
        OrderStatus? status,
        AwaitingParty? awaiting,
        bool? overdue,
        string? search,
        CancellationToken cancellationToken) =>
        TypedResults.Ok((await service.SearchAsync(
            new SearchOrdersQuery(route, clientId, dealerId, status, awaiting, overdue, BillingFilter.All, search, page.PageNumber, page.PageSize),
            cancellationToken)).ToResponse());

    private static async Task<Ok<PagedResponse<OrderSummaryDto>>> BillingQueueAsync(
        OrderService service, [AsParameters] PageRequest page, string? search, BillingFilter filter = BillingFilter.All,
        CancellationToken cancellationToken = default) =>
        TypedResults.Ok((await service.SearchAsync(
            new SearchOrdersQuery(null, null, null, null, null, null, filter, search, page.PageNumber, page.PageSize),
            cancellationToken)).ToResponse());

    private static async Task<Ok<OrderDetailDto>> GetAsync(OrderService service, Guid id, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.GetAsync(id, cancellationToken));

    private static async Task<Created<OrderDetailDto>> PlaceAsync(OrderService service, PlaceOrderRequest request, CancellationToken cancellationToken)
    {
        var order = await service.PlaceAsync(request, cancellationToken);
        return TypedResults.Created(ApiRouteExtensions.ApiPath($"{Path}/{order.Summary.Id}"), order);
    }

    private static async Task<Ok<OrderDetailDto>> SetQuoteAsync(OrderService service, Guid id, SetQuoteRequest request, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.SetQuoteAsync(id, request, cancellationToken));

    private static async Task<Ok<OrderDetailDto>> ChangeStatusAsync(
        OrderService service, Guid id, ChangeOrderStatusRequest request, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.ChangeStatusAsync(id, request, cancellationToken));
}
