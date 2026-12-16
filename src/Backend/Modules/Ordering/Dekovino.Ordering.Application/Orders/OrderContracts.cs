using Dekovino.Ordering.Domain.Orders;

namespace Dekovino.Ordering.Application.Orders;

public sealed record PartyRef(Guid Id, string? Code, string? Name, string? Mobile = null);

/// <summary>
/// A row of the order console and of the Payments billing queue. In the dealer app the
/// customer's name is null until the order is paid.
/// </summary>
public sealed record OrderSummaryDto(
    Guid Id,
    string Code,
    OrderRoute Route,
    PartyRef Client,
    PartyRef? Dealer,
    string? CustomerName,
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

/// <summary>
/// An order's detail. In the dealer app the customer's mobile and address are null until the
/// order is paid (contact details are released after payment). <see cref="ChallanUrl"/> is a
/// short-lived link to the delivery challan.
/// </summary>
public sealed record OrderDetailDto(
    OrderSummaryDto Summary,
    Guid ProductId,
    string? CustomerMobile,
    string? DeliveryAddress,
    string DeliveryPincode,
    IReadOnlyList<OrderHistoryDto> History,
    Uri? ChallanUrl,
    DateTimeOffset? ChallanUploadedAtUtc,
    string? Finish = null);

/// <summary>The dealer app's three order lists.</summary>
public enum DealerOrderStage
{
    /// <summary>"Buy order requests": placed (needs response) and confirmed (awaiting customer payment).</summary>
    Requests = 0,

    /// <summary>"Pending fulfilment": paid, and out for delivery.</summary>
    Fulfilment = 1,

    /// <summary>"Completed orders".</summary>
    Completed = 2,
}

/// <summary>Billing queue filters on the Payments screen.</summary>
public enum BillingFilter
{
    All = 0,
    QuotesPending = 1,
    PaymentActivity = 2,

    /// <summary>Paid orders (payment done or later).</summary>
    Paid = 3,

    /// <summary>Confirmed and quoted, waiting for the customer to pay.</summary>
    AwaitingPayment = 4,

    /// <summary>Listed in the prototype's Payments filter; nothing produces this yet, so it matches no order.</summary>
    DueOnDelivery = 5,

    /// <summary>Listed in the prototype's Payments filter; failed attempts leave the order awaiting payment, so it matches no order.</summary>
    Failed = 6,

    /// <summary>Listed in the prototype's Payments filter; orders can't be cancelled yet, so it matches no order.</summary>
    Cancelled = 7,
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
    int PageSize,
    IReadOnlyCollection<OrderStatus>? Statuses = null,
    IReadOnlyCollection<Guid>? BrandIds = null);

/// <summary>
/// Records an order. Dealer orders need a dealer of the client; direct orders none.
/// Without <see cref="Total"/> the order is "Quote pending". <see cref="CustomerUserId"/>: the
/// customer account when the customer places it in the customer app.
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
    decimal? Total,
    Guid? CustomerUserId = null,
    string? Finish = null);

public sealed record SetQuoteRequest(decimal Total);

/// <summary>The console's status dropdown: a later status, with an optional note for the history.</summary>
public sealed record ChangeOrderStatusRequest(OrderStatus Status, string? Note);

/// <summary>
/// "Confirm availability" by the fulfiller: the quantity it can supply (up to the ordered one)
/// and the delivery estimate in days. <see cref="Total"/> is needed only when the order has no
/// quoted total yet; otherwise the quoted total stays.
/// </summary>
public sealed record ConfirmOrderRequest(int Quantity, int DeliveryDays, decimal? Total = null);

/// <summary>The delivery challan, uploaded with purpose <c>delivery-challan</c> through <c>POST /api/files/uploads</c>.</summary>
public sealed record UploadChallanRequest(string UploadKey);
