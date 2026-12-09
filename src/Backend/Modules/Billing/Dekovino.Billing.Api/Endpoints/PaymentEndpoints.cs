using Dekovino.Billing.Application.Packages;
using Dekovino.Billing.Application.Payments;
using Dekovino.Billing.Contracts;
using Dekovino.Billing.Domain.Payments;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Payments;
using Dekovino.BuildingBlocks.Security.Permissions;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Billing.Api.Endpoints;

/// <summary>
/// Online payments: the customer's package purchases and checkout verification, the gateway's
/// webhook, and the payment list on "Payments &amp; subscriptions".
/// </summary>
public static class PaymentEndpoints
{
    private const string CustomerTag = "Customer app";

    public static IEndpointRouteBuilder MapPaymentEndpoints(this IEndpointRouteBuilder app)
    {
        var packages = app.MapApiGroup("customer/packages", CustomerTag).RequireAuthorization(Permissions.EndUser.DesignsManage);
        packages.MapGet("/", async Task<Ok<IReadOnlyList<PackagePurchaseDto>>> (
                PackagePurchaseService service, ICurrentUser user, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.MineAsync(user.RequireUserId(), cancellationToken)))
            .WithName("GetCustomerPackages").WithSummary("Packages I bought, and whether each can still be used.");
        packages.MapPost("/{id:guid}/purchase", async Task<Ok<PaymentSessionDto>> (
                PackagePurchaseService service, ICurrentUser user, Guid id, PurchasePackageRequest? request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.PurchaseAsync(user.RequireUserId(), id, request?.Invoice, cancellationToken)))
            .WithValidation<PurchasePackageRequest>().WithName("PurchasePackage").WithSummary("Pay for a package: opens the gateway checkout; verify it with POST /api/customer/payments/{id}/verify.");

        var payments = app.MapApiGroup("customer/payments", CustomerTag).RequireAuthorization(Permissions.EndUser.OrdersPay);
        payments.MapGet("/{id:guid}", async Task<Ok<PaymentDto>> (PaymentService service, ICurrentUser user, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.GetForCustomerAsync(user.RequireUserId(), id, cancellationToken)))
            .WithName("GetCustomerPayment");
        payments.MapPost("/{id:guid}/verify", async Task<Ok<PaymentDto>> (
                PaymentService service, ICurrentUser user, Guid id, VerifyPaymentRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.VerifyAsync(user.RequireUserId(), id, request, cancellationToken)))
            .WithValidation<VerifyPaymentRequest>().WithName("VerifyCustomerPayment")
            .WithSummary("The checkout result (gateway order, payment id, signature): when verified, the order or package is paid.");

        app.MapApiGroup("payments", "Payments").AllowAnonymous()
            .MapPost("/webhook", async Task<Results<NoContent, UnauthorizedHttpResult>> (
                PaymentService service, HttpRequest request, CancellationToken cancellationToken) =>
            {
                using var reader = new StreamReader(request.Body);
                var body = await reader.ReadToEndAsync(cancellationToken);
                var headers = request.Headers.ToDictionary(h => h.Key, h => h.Value.ToString(), StringComparer.OrdinalIgnoreCase);
                if (!await service.HandleWebhookAsync(new WebhookRequest(body, headers), cancellationToken))
                {
                    return TypedResults.Unauthorized();
                }

                return TypedResults.NoContent();
            })
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .WithName("PaymentWebhook").WithSummary("Gateway events (signed by the gateway; anything else gets 401).");

        var billing = app.MapApiGroup("billing/payments", "Payments").RequireAuthorization(Permissions.SuperAdmin.PaymentsView);
        billing.MapGet("/summary", async Task<Ok<PaymentSummaryDto>> (PaymentService service, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.SummaryAsync(cancellationToken)))
            .WithName("PaymentSummary").WithSummary("Paid payments: how many, and the amount collected.");
        billing.MapGet("/", async Task<Ok<PagedResponse<PaymentDto>>> (
                    PaymentService service, [AsParameters] PageRequest page, PaymentStatus? status, string? purpose, string? search,
                    CancellationToken cancellationToken) =>
                    TypedResults.Ok((await service.SearchAsync(new SearchPaymentsQuery(status, purpose, search, page.PageNumber, page.PageSize), cancellationToken))
                        .ToResponse()))
            .WithName("SearchPayments").WithSummary("Online payments (orders and packages), newest first.");
        return app;
    }
}
