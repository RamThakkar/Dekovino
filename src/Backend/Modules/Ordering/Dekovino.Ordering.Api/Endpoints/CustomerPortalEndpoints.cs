using Dekovino.Billing.Contracts;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Ordering.Application.Customers;
using Dekovino.Ordering.Domain.Orders;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Ordering.Api.Endpoints;

/// <summary>Customer app: cart, checkout, "My orders" and "Make payment".</summary>
public static class CustomerPortalEndpoints
{
    private const string Tag = "Customer app";

    public static IEndpointRouteBuilder MapOrderingCustomerPortalEndpoints(this IEndpointRouteBuilder app)
    {
        var cart = app.MapApiGroup("customer/cart", Tag).RequireAuthorization(Permissions.EndUser.CartManage);
        cart.MapGet("/", async Task<Ok<CartDto>> (CartService service, ICurrentUser user, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.GetAsync(user.RequireUserId(), cancellationToken)))
            .WithName("GetCustomerCart").WithSummary("Designs, finish and quantity (no total: the order is quoted after placing).");
        cart.MapPut("/{productId:guid}", async Task<Ok<CartDto>> (
                CartService service, ICurrentUser user, Guid productId, SetCartLineRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.SetLineAsync(user.RequireUserId(), productId, request, cancellationToken)))
            .WithValidation<SetCartLineRequest>().WithName("SetCustomerCartLine").WithSummary("Add a design or change its quantity (sheets) and finish.");
        cart.MapDelete("/{productId:guid}", async Task<Ok<CartDto>> (CartService service, ICurrentUser user, Guid productId, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.RemoveLineAsync(user.RequireUserId(), productId, cancellationToken)))
            .WithName("RemoveCustomerCartLine");

        app.MapApiGroup("customer/checkout", Tag).RequireAuthorization(Permissions.EndUser.CartManage)
            .MapPost("/", async Task<Ok<IReadOnlyList<CustomerOrderDto>>> (
                    CartService service, ICurrentUser user, CheckoutRequest request, CancellationToken cancellationToken) =>
                    TypedResults.Ok(await service.CheckoutAsync(user.RequireUserId(), request, cancellationToken)))
            .WithValidation<CheckoutRequest>().WithName("CheckoutCustomerCart")
            .WithSummary("Place the cart: one order per design, to the dealer serving the pincode or directly to the company.");

        var orders = app.MapApiGroup("customer/orders", Tag).RequireAuthorization(Permissions.EndUser.OrdersRead);
        orders.MapGet("/", async Task<Ok<PagedResponse<CustomerOrderDto>>> (
                CustomerOrderService service, ICurrentUser user, [AsParameters] PageRequest page, OrderStatus? status, CancellationToken cancellationToken) =>
                TypedResults.Ok((await service.SearchAsync(user.RequireUserId(), status, page.PageNumber, page.PageSize, cancellationToken)).ToResponse()))
            .WithName("SearchCustomerOrders").WithSummary("My orders, newest first. awaiting=Customer means \"Make payment\".");
        orders.MapGet("/{id:guid}", async Task<Ok<CustomerOrderDto>> (CustomerOrderService service, ICurrentUser user, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.GetAsync(user.RequireUserId(), id, cancellationToken)))
            .WithName("GetCustomerOrder").WithSummary("Status history, confirmed quantity and delivery days, payment, delivery challan.");
        orders.MapGet("/{id:guid}/payment", async Task<Ok<PaymentQuoteDto>> (
                CustomerOrderService service, ICurrentUser user, Guid id, string? promoCode, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.QuoteAsync(user.RequireUserId(), id, promoCode, cancellationToken)))
            .RequireAuthorization(Permissions.EndUser.OrdersPay)
            .ProducesProblem(StatusCodes.Status409Conflict).ProducesProblem(StatusCodes.Status422UnprocessableEntity)
            .WithName("QuoteCustomerOrderPayment")
            .WithSummary("Total, discount for promoCode, payable, and the promo codes on offer (confirmed orders).");
        orders.MapPost("/{id:guid}/payment", async Task<Ok<PaymentSessionDto>> (
                CustomerOrderService service, ICurrentUser user, Guid id, PayOrderRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.PayAsync(user.RequireUserId(), id, request, cancellationToken)))
            .WithValidation<PayOrderRequest>().RequireAuthorization(Permissions.EndUser.OrdersPay).WithName("PayCustomerOrder")
            .WithSummary("Open the online payment (card or UPI); then POST /api/customer/payments/{paymentId}/verify with the checkout result.");
        return app;
    }
}
