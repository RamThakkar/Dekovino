using Dekovino.Ordering.Domain.Orders;

namespace Dekovino.Ordering.Application.Orders;

public sealed record PartyRef(Guid Id, string? Code, string? Name, string? Mobile = null);

/// <summary>A row of the order console and of the Payments billing queue.</summary>
public sealed record OrderSummaryDto(
    Guid Id,
    string Code,
    OrderRoute Route,
    PartyRef Client,
    PartyRef? Dealer,
    string CustomerName,
    string ProductName,
    string DesignCode,
    string? BrandName,
    int Quantity,
    decimal? Total,
    string Currency,
    bool IsQuotePending,
    OrderStatus Status,
    AwaitingParty Awaiting,
    bool IsOverdue,
    bool IsPaid,
    DateTimeOffset PlacedAtUtc,
    DateTimeOffset StatusChangedAtUtc,
    int? ConfirmedQuantity,
    int? DeliveryDays,
    DateTimeOffset? LastReminderAtUtc);

public sealed record OrderHistoryDto(OrderStatus From, OrderStatus To, DateTimeOffset AtUtc, string? By, string? Note);

public sealed record OrderDetailDto(
    OrderSummaryDto Summary,
    Guid ProductId,
    string? CustomerMobile,
    string DeliveryAddress,
    string DeliveryPincode,
    IReadOnlyList<OrderHistoryDto> History);

/// <summary>Billing queue filters on the Payments screen.</summary>
public enum BillingFilter
{
    All = 0,
    QuotesPending = 1,
    PaymentActivity = 2,
}

public sealed record SearchOrdersQuery(
    OrderRoute? Route,
    Guid? ClientId,
    Guid? DealerId,
    OrderStatus? Status,
    AwaitingParty? Awaiting,
    bool? Overdue,
    BillingFilter Billing,
    string? Search,
    int PageNumber,
    int PageSize);

/// <summary>
/// Records an order. Dealer orders need a dealer of the client; direct orders none.
/// Without <see cref="Total"/> the order is "Quote pending".
/// </summary>
public sealed record PlaceOrderRequest(
    Guid ClientId,
    OrderRoute Route,
    Guid? DealerId,
    Guid ProductId,
    int Quantity,
    string CustomerName,
    string? CustomerMobile,
    string DeliveryAddress,
    string DeliveryPincode,
    decimal? Total);

public sealed record SetQuoteRequest(decimal Total);

/// <summary>The console's status dropdown: a later status, with an optional note for the history.</summary>
public sealed record ChangeOrderStatusRequest(OrderStatus Status, string? Note);

/// <summary>
/// "Confirm terms" by the fulfiller: the quantity it can supply (up to the ordered one),
/// the delivery estimate in days and the total the customer will pay.
/// </summary>
public sealed record ConfirmOrderRequest(int Quantity, int DeliveryDays, decimal Total);
