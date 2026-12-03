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
