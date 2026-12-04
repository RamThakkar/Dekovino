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

    /// <summary>Longest delivery estimate a fulfiller may give when confirming an order.</summary>
    [Range(1, 365)]
    public int MaxDeliveryDays { get; set; } = 30;

    /// <summary>
    /// Statuses the fulfiller sets itself after payment (e.g. OutForDelivery, Delivered); only statuses after PaymentDone.
    /// Provisional until the client confirms the status list.
    /// </summary>
    public List<OrderStatus> FulfilmentStatuses { get; set; } = [];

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
