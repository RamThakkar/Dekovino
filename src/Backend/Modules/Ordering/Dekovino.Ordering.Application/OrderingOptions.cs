using System.ComponentModel.DataAnnotations;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.Ordering.Domain.Orders;

namespace Dekovino.Ordering.Application;

/// <summary>Ordering settings, bound from <c>Ordering</c>.</summary>
public sealed class OrderingOptions
{
    public const string SectionName = "Ordering";

    /// <summary>
    /// Allowed hours in each status before an order shows as Overdue, keyed by status
    /// name (<c>Placed</c>, <c>Confirmed</c>, <c>PaymentDone</c>, <c>OutForDelivery</c>).
    /// A status without an entry is never overdue. Provisional until the client sets TAT rules.
    /// </summary>
    public Dictionary<string, int> TurnaroundHours { get; set; } = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>Notice kind (Notifications:RequestKinds) for "remind the dealer" about an order.</summary>
    [Required]
    public string DealerReminderKind { get; set; } = "dealer-follow-up";

    /// <summary>Upload purpose (Storage:UploadPolicies) of the dealer's delivery challan.</summary>
    [Required]
    public string ChallanPurpose { get; set; } = "delivery-challan";

    /// <summary>Notice kind sent to the customer when the dealer or client confirms the order.</summary>
    [Required]
    public string OrderConfirmedKind { get; set; } = "order-confirmed";

    /// <summary>Notice kind sent to the dealer when the customer has paid (contact details released).</summary>
    [Required]
    public string OrderPaidKind { get; set; } = "order-paid";

    /// <summary>Notice kind sent to the dealer when a customer's order is routed to it.</summary>
    [Required]
    public string OrderRequestKind { get; set; } = "order-request";

    /// <summary>Notice kind sent to the client when no dealer serves the order (a direct order).</summary>
    [Required]
    public string DirectOrderRequestKind { get; set; } = "direct-order-request";

    /// <summary>Notice kind sent to the client when the customer has paid a direct order.</summary>
    [Required]
    public string DirectOrderPaidKind { get; set; } = "direct-order-paid";

    /// <summary>Notice kind sent to the customer when the order goes out for delivery.</summary>
    [Required]
    public string OrderDispatchedKind { get; set; } = "order-dispatched";

    /// <summary>Notice kind sent to the customer when the order is delivered.</summary>
    [Required]
    public string OrderDeliveredKind { get; set; } = "order-delivered";

    /// <summary>Notice kind sent to the customer when the online payment is received.</summary>
    [Required]
    public string PaymentReceivedKind { get; set; } = "payment-received";

    /// <summary>Payment purpose (Billing) of order payments.</summary>
    [Required]
    public string PaymentPurpose { get; set; } = "order";

    /// <summary>Most designs in one cart.</summary>
    [Range(1, 200)]
    public int MaxCartLines { get; set; } = 50;

    /// <summary>Most sheets of one design per order.</summary>
    [Range(1, 1_000_000)]
    public int MaxLineQuantity { get; set; } = 999;

    /// <summary>Longest delivery estimate a fulfiller may give when confirming an order.</summary>
    [Range(1, 365)]
    public int MaxDeliveryDays { get; set; } = 30;

    /// <summary>
    /// Statuses the fulfiller sets itself after payment (e.g. OutForDelivery, Delivered); only statuses after PaymentDone.
    /// Provisional until the client confirms the status list.
    /// </summary>
    public List<OrderStatus> FulfilmentStatuses { get; set; } = [];

    /// <summary>Days a confirmation stays valid. An order not paid by then goes back to the fulfiller to confirm again.</summary>
    [Range(1, 365)]
    public int ConfirmationValidityDays { get; set; } = 7;

    /// <summary>Currency of order totals; set from <c>Platform:Currency</c>.</summary>
    [Required]
    public string Currency { get; set; } = "INR";

    public TimeSpan? Turnaround(OrderStatus status) =>
        TurnaroundHours.TryGetValue(status.ToString(), out var hours) && hours > 0 ? TimeSpan.FromHours(hours) : null;
}

/// <summary>Commits changes to the Ordering module's data.</summary>
public interface IOrderingUnitOfWork : IUnitOfWork;

public static class OrderingCodeKinds
{
    public const string Order = "order";
}
