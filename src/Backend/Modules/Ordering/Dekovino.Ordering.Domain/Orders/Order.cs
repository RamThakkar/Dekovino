using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Values;

namespace Dekovino.Ordering.Domain.Orders;

/// <summary>Who fulfils the order: a dealer of the client, or the client directly.</summary>
public enum OrderRoute
{
    Dealer = 0,
    Direct = 1,
}

/// <summary>The order console's "current order status", in order. Orders only move forward.</summary>
public enum OrderStatus
{
    Placed = 0,
    Confirmed = 1,
    PaymentDone = 2,
    OutForDelivery = 3,
    Delivered = 4,
}

/// <summary>Who has to act next (the portal's "Awaiting …"); derived from status and route.</summary>
public enum AwaitingParty
{
    None = 0,
    Dealer = 1,
    Client = 2,
    Customer = 3,
}

/// <summary>The customer and delivery details captured with the order.</summary>
public sealed record OrderCustomer(string Name, string? Mobile, string DeliveryAddress, string DeliveryPincode);

/// <summary>What was ordered, with the names as they were when ordering, and the finish (texture) the customer chose.</summary>
public sealed record OrderItem(Guid ProductId, string ProductName, string DesignCode, Guid BrandId, string? BrandName, int Quantity, string? Finish = null);

/// <summary>One step of the status history.</summary>
public sealed record OrderStatusChange(OrderStatus From, OrderStatus To, DateTimeOffset AtUtc, string? By, string? Note);

/// <summary>
/// An order for one client's product (tenant = client), fulfilled through a dealer
/// or directly. The total stays empty ("Quote pending") until a quote is set; payment
/// can only be recorded once it is. Every status change is kept in the history.
/// </summary>
public sealed class Order : AuditableAggregate, ITenantOwned
{
    public const int CodeMaxLength = 32;
    public const int NameMaxLength = 200;
    public const int AddressMaxLength = 500;
    public const int NoteMaxLength = 500;

    private readonly List<OrderStatusChange> _history = [];

    private Order()
    {
        Code = string.Empty;
        Customer = null!;
        Item = null!;
    }

    public Guid TenantId { get; set; }

    public Guid ClientId => TenantId;

    public string Code { get; private set; }

    public OrderRoute Route { get; private set; }

    public Guid? DealerId { get; private set; }

    public OrderCustomer Customer { get; private set; }

    public OrderItem Item { get; private set; }

    /// <summary>Quoted total; null while the quote is pending.</summary>
    public decimal? Total { get; private set; }

    /// <summary>The quantity the fulfiller (dealer or client) confirmed it can supply; null until confirmed.</summary>
    public int? ConfirmedQuantity { get; private set; }

    /// <summary>The fulfiller's delivery estimate in days; null until confirmed.</summary>
    public int? DeliveryDays { get; private set; }

    /// <summary>Storage key of the delivery challan the dealer uploaded on delivery (private).</summary>
    public string? ChallanKey { get; private set; }

    public DateTimeOffset? ChallanUploadedAtUtc { get; private set; }

    /// <summary>The customer account that placed the order in the customer app; null for orders entered by staff.</summary>
    public Guid? CustomerUserId { get; private set; }

    /// <summary>The promo code applied when paying online, and what it took off the total.</summary>
    public string? PromoCode { get; private set; }

    public decimal? DiscountAmount { get; private set; }

    /// <summary>What the customer paid online, the payment's code (Billing) and when.</summary>
    public decimal? AmountPaid { get; private set; }

    public string? PaymentReference { get; private set; }

    public DateTimeOffset? PaidAtUtc { get; private set; }

    public OrderStatus Status { get; private set; }

    public DateTimeOffset PlacedAtUtc { get; private set; }

    /// <summary>When the order entered its current status (turnaround is measured from here).</summary>
    public DateTimeOffset StatusChangedAtUtc { get; private set; }

    public IReadOnlyCollection<OrderStatusChange> History => _history;

    public bool IsQuotePending => Total is null;

    public bool IsPaid => Status >= OrderStatus.PaymentDone;

    public static Order Place(
        string code,
        Guid clientId,
        OrderRoute route,
        Guid? dealerId,
        OrderCustomer customer,
        OrderItem item,
        decimal? total,
        DateTimeOffset now,
        Guid? customerUserId = null)
    {
        ArgumentNullException.ThrowIfNull(customer);
        ArgumentNullException.ThrowIfNull(item);

        if (clientId == Guid.Empty || string.IsNullOrWhiteSpace(code))
        {
            throw new DomainException("An order needs a code and a client.", OrderingErrors.Required);
        }

        if (route == OrderRoute.Dealer && dealerId is null)
        {
            throw new DomainException("A dealer order needs a dealer.", OrderingErrors.DealerRequired);
        }

        if (route == OrderRoute.Direct && dealerId is not null)
        {
            throw new DomainException("A direct order has no dealer.", OrderingErrors.DealerNotAllowed);
        }

        if (item.Quantity < 1)
        {
            throw new DomainException("Quantity must be at least 1.", OrderingErrors.InvalidQuantity);
        }

        if (!Pincode.IsValid(customer.DeliveryPincode))
        {
            throw new DomainException("The delivery pincode is not valid.", OrderingErrors.InvalidPincode);
        }

        var order = new Order
        {
            Id = Guid.CreateVersion7(),
            Code = code.Trim(),
            TenantId = clientId,
            Route = route,
            DealerId = dealerId,
            Customer = customer with
            {
                Name = Required(customer.Name, NameMaxLength, "Customer name"),
                DeliveryAddress = Required(customer.DeliveryAddress, AddressMaxLength, "Delivery address"),
                DeliveryPincode = Pincode.Create(customer.DeliveryPincode).Value,
            },
            Item = item,
            CustomerUserId = customerUserId,
            Status = OrderStatus.Placed,
            PlacedAtUtc = now,
            StatusChangedAtUtc = now,
        };
        if (total is not null)
        {
            order.SetQuote(total.Value);
        }

        return order;
    }

    /// <summary>Sets or changes the quoted total; locked once payment is recorded.</summary>
    public void SetQuote(decimal total)
    {
        if (IsPaid)
        {
            throw new DomainException("The total can't change after payment.", OrderingErrors.QuoteLocked);
        }

        if (total <= 0)
        {
            throw new DomainException("The total must be more than 0.", OrderingErrors.InvalidAmount);
        }

        Total = decimal.Round(total, 2);
    }

    /// <summary>
    /// The fulfiller confirms a newly placed order: the quantity it can supply (up to the
    /// ordered quantity), a delivery estimate and, when the order has no quoted total yet, the
    /// total. The order becomes Confirmed and waits for the customer's payment.
    /// </summary>
    public void Confirm(int quantity, int deliveryDays, decimal? total, DateTimeOffset now, string? by)
    {
        if (Status != OrderStatus.Placed)
        {
            throw new DomainException("Only a newly placed order can be confirmed.", OrderingErrors.NotConfirmable);
        }

        if (quantity < 1 || quantity > Item.Quantity)
        {
            throw new DomainException($"Confirm a quantity from 1 to {Item.Quantity}.", OrderingErrors.InvalidQuantity);
        }

        if (deliveryDays < 1)
        {
            throw new DomainException("The delivery estimate must be at least 1 day.", OrderingErrors.InvalidDeliveryDays);
        }

        if (total is { } quoted)
        {
            SetQuote(quoted);
        }
        else if (Total is null)
        {
            throw new DomainException("Enter the total: this order has no quoted price yet.", OrderingErrors.QuoteRequired);
        }

        ConfirmedQuantity = quantity;
        DeliveryDays = deliveryDays;
        ChangeStatus(OrderStatus.Confirmed, now, by, $"Confirmed {quantity} of {Item.Quantity}, delivery in {deliveryDays} days.");
    }

    /// <summary>
    /// The customer paid online (confirmed orders only): keeps the promo code, the discount and the
    /// amount, and moves the order to Payment done.
    /// </summary>
    public void RecordPayment(decimal amountPaid, string? promoCode, decimal discount, string reference, DateTimeOffset now, string? by)
    {
        if (Status != OrderStatus.Confirmed || Total is null)
        {
            throw new DomainException("Only a confirmed order with a total can be paid.", OrderingErrors.NotPayable);
        }

        if (amountPaid <= 0 || discount < 0)
        {
            throw new DomainException("The amount must be more than 0.", OrderingErrors.InvalidAmount);
        }

        PromoCode = string.IsNullOrWhiteSpace(promoCode) ? null : promoCode.Trim().ToUpperInvariant();
        DiscountAmount = discount > 0 ? decimal.Round(discount, 2) : null;
        AmountPaid = decimal.Round(amountPaid, 2);
        PaymentReference = Required(reference, CodeMaxLength, "Payment reference");
        PaidAtUtc = now;
        ChangeStatus(OrderStatus.PaymentDone, now, by, PromoCode is null ? $"Paid online ({PaymentReference})." : $"Paid online ({PaymentReference}), code {PromoCode}.");
    }

    /// <summary>
    /// The dealer's delivery: an order out for delivery is completed by uploading its delivery
    /// challan (MS 4: "Delivered today", then the challan).
    /// </summary>
    public void CompleteWithChallan(string challanKey, DateTimeOffset now, string? by)
    {
        if (Status != OrderStatus.OutForDelivery)
        {
            throw new DomainException("Mark the order as delivered today before uploading the challan.", OrderingErrors.NotOutForDelivery);
        }

        ChallanKey = Required(challanKey, 512, "Delivery challan");
        ChallanUploadedAtUtc = now;
        ChangeStatus(OrderStatus.Delivered, now, by, "Delivery challan uploaded.");
    }

    /// <summary>
    /// A confirmation the customer did not pay within the allowed time no longer holds (the stock may be gone): the
    /// order goes back to Placed so the fulfiller confirms again. The price stays; the confirmed quantity and delivery
    /// days are cleared. This is the only way an order moves back.
    /// </summary>
    public void ExpireConfirmation(DateTimeOffset now, string? by, int validityDays)
    {
        if (Status != OrderStatus.Confirmed)
        {
            throw new DomainException("Only an unpaid, confirmed order can need confirming again.", OrderingErrors.NotPayable);
        }

        _history.Add(new OrderStatusChange(Status, OrderStatus.Placed, now, by,
            $"Not paid within {validityDays} days. The {(Route == OrderRoute.Dealer ? "dealer" : "company")} must confirm the stock again."));
        Status = OrderStatus.Placed;
        ConfirmedQuantity = null;
        DeliveryDays = null;
        StatusChangedAtUtc = now;
    }

    /// <summary>True when the order was confirmed, not paid in time, and is waiting to be confirmed again.</summary>
    public bool NeedsReconfirmation =>
        Status == OrderStatus.Placed && _history.Any(h => h.From == OrderStatus.Confirmed && h.To == OrderStatus.Placed);

    /// <summary>Moves the order forward (steps may be skipped, never reversed). Confirming or paying needs a quote.</summary>
    public void ChangeStatus(OrderStatus to, DateTimeOffset now, string? by, string? note)
    {
        if (!Enum.IsDefined(to) || to <= Status)
        {
            throw new DomainException($"An order can only move forward from {Status}.", OrderingErrors.StatusBackwards);
        }

        if (to >= OrderStatus.Confirmed && Total is null)
        {
            throw new DomainException("Set the quoted total before confirming the order or recording payment.", OrderingErrors.QuoteRequired);
        }

        // Delivery follows payment: an unpaid order must not be sent out or marked delivered (it would also show as paid).
        if (to >= OrderStatus.OutForDelivery && Status < OrderStatus.PaymentDone)
        {
            throw new DomainException("Record the payment before the order goes out for delivery.", OrderingErrors.PaymentRequired);
        }

        var trimmed = string.IsNullOrWhiteSpace(note) ? null : note.Trim();
        if (trimmed?.Length > NoteMaxLength)
        {
            throw new DomainException($"The note must be {NoteMaxLength} characters or fewer.", OrderingErrors.TooLong);
        }

        if (to == OrderStatus.Confirmed)
        {
            // Confirmed through a plain status change (not "Confirm availability"): the customer must still
            // be able to pay, so the whole ordered quantity counts as confirmed.
            ConfirmedQuantity ??= Item.Quantity;
        }

        _history.Add(new OrderStatusChange(Status, to, now, by, trimmed));
        Status = to;
        StatusChangedAtUtc = now;
    }

    /// <summary>Who must act next: the fulfiller confirms and dispatches, the customer pays.</summary>
    public AwaitingParty Awaiting()
    {
        var fulfiller = Route == OrderRoute.Dealer ? AwaitingParty.Dealer : AwaitingParty.Client;
        return Status switch
        {
            OrderStatus.Placed => fulfiller,
            OrderStatus.Confirmed => IsQuotePending ? fulfiller : AwaitingParty.Customer,
            OrderStatus.PaymentDone => fulfiller,
            _ => AwaitingParty.None,
        };
    }

    /// <summary>Overdue when the order has been in its status longer than the allowed turnaround.</summary>
    public bool IsOverdue(DateTimeOffset now, TimeSpan? allowed) =>
        allowed is { } limit && Status != OrderStatus.Delivered && now - StatusChangedAtUtc > limit;

    private static string Required(string? value, int maxLength, string field)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            throw new DomainException($"{field} is required.", OrderingErrors.Required);
        }

        var trimmed = value.Trim();
        return trimmed.Length <= maxLength
            ? trimmed
            : throw new DomainException($"{field} must be {maxLength} characters or fewer.", OrderingErrors.TooLong);
    }
}
