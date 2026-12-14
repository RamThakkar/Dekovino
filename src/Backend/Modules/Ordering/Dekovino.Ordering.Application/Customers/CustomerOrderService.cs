using System.Globalization;
using Dekovino.Billing.Contracts;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Storage;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.Customers.Contracts;
using Dekovino.Marketing.Contracts;
using Dekovino.Ordering.Application.Orders;
using Dekovino.Ordering.Domain;
using Dekovino.Ordering.Domain.Orders;
using Microsoft.Extensions.Options;

namespace Dekovino.Ordering.Application.Customers;

// A customer's orders span every client, so these read across tenants and filter by the customer account.

internal sealed class CustomerOrdersSpec : Specification<Order>
{
    public CustomerOrdersSpec(Guid customerUserId, OrderStatus? status, int pageNumber, int pageSize)
    {
        AddCriteria(o => o.CustomerUserId == customerUserId);
        if (status is { } s)
        {
            AddCriteria(o => o.Status == s);
        }

        AddOrderByDescending(o => o.PlacedAtUtc);
        AddOrderBy(o => o.Id);
        ApplyIgnoreQueryFilters();
        ApplyNoTracking();
        ApplyPaging(pageNumber, pageSize);
    }
}

internal sealed class CustomerOrdersByIdSpec : Specification<Order>
{
    public CustomerOrdersByIdSpec(Guid customerUserId, IReadOnlyCollection<Guid> ids)
    {
        AddCriteria(o => o.CustomerUserId == customerUserId && ids.Contains(o.Id));
        AddOrderBy(o => o.PlacedAtUtc);
        ApplyIgnoreQueryFilters();
        ApplyNoTracking();
    }
}

/// <summary>An order by id in any client's data (for the payment side, which then enters that client's data).</summary>
internal sealed class OrderAnyTenantSpec : Specification<Order>
{
    public OrderAnyTenantSpec(Guid id)
    {
        AddCriteria(o => o.Id == id);
        ApplyIgnoreQueryFilters();
        ApplyNoTracking();
    }
}

/// <summary>
/// "My orders" in the customer app: the list, the order page with its status history, and
/// "Make payment" once the fulfiller has confirmed (quantity, delivery days, total): see the
/// promo codes, apply one, accept, and pay online.
/// </summary>
public sealed class CustomerOrderService
{
    /// <summary>Keys of the order payment's details.</summary>
    internal const string PromoCodeDetail = "promoCode";
    internal const string DiscountDetail = "discount";

    private readonly IReadRepository<Order> _orders;
    private readonly IPromoCodes _promoCodes;
    private readonly IPayments _payments;
    private readonly ICustomerDirectory _customers;
    private readonly IFileStorageService _files;
    private readonly IClock _clock;
    private readonly OrderingOptions _options;

    public CustomerOrderService(
        IReadRepository<Order> orders,
        IPromoCodes promoCodes,
        IPayments payments,
        ICustomerDirectory customers,
        IFileStorageService files,
        IClock clock,
        IOptions<OrderingOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _orders = orders;
        _clock = clock;
        _promoCodes = promoCodes;
        _payments = payments;
        _customers = customers;
        _files = files;
        _options = options.Value;
    }

    public async Task<PagedResult<CustomerOrderDto>> SearchAsync(
        Guid customerUserId, OrderStatus? status, int pageNumber, int pageSize, CancellationToken cancellationToken = default)
    {
        var page = await _orders.PageAsync(new CustomerOrdersSpec(customerUserId, status, pageNumber, pageSize), pageNumber, pageSize, cancellationToken)
            .ConfigureAwait(false);
        return new PagedResult<CustomerOrderDto>(await ToDtosAsync(page.Items).ConfigureAwait(false), page.TotalCount, page.PageNumber, page.PageSize);
    }

    public async Task<CustomerOrderDto> GetAsync(Guid customerUserId, Guid id, CancellationToken cancellationToken = default) =>
        (await ToDtosAsync([await LoadAsync(customerUserId, id, cancellationToken).ConfigureAwait(false)]).ConfigureAwait(false))[0];

    public async Task<IReadOnlyList<CustomerOrderDto>> ManyAsync(Guid customerUserId, IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken = default) =>
        (ids ?? throw new ArgumentNullException(nameof(ids))).Count == 0
            ? []
            : await ToDtosAsync(await _orders.ListAsync(new CustomerOrdersByIdSpec(customerUserId, ids), cancellationToken).ConfigureAwait(false))
                .ConfigureAwait(false);

    /// <summary>The amount to pay, with <paramref name="promoCode"/> applied (422 when it doesn't apply) and the codes on offer.</summary>
    public async Task<PaymentQuoteDto> QuoteAsync(Guid customerUserId, Guid id, string? promoCode, CancellationToken cancellationToken = default)
    {
        var order = await LoadAsync(customerUserId, id, cancellationToken).ConfigureAwait(false);
        return await QuoteAsync(order, promoCode, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>"Pay online": opens the gateway checkout for the payable amount; the app then verifies it with Billing.</summary>
    public async Task<PaymentSessionDto> PayAsync(Guid customerUserId, Guid id, PayOrderRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var order = await LoadAsync(customerUserId, id, cancellationToken).ConfigureAwait(false);
        var quote = await QuoteAsync(order, request.PromoCode, cancellationToken).ConfigureAwait(false);
        var customer = await _customers.FindAsync(customerUserId, cancellationToken).ConfigureAwait(false);

        var details = new Dictionary<string, string> { [DiscountDetail] = quote.Discount.ToString(CultureInfo.InvariantCulture) };
        if (quote.PromoCode is { } code)
        {
            details[PromoCodeDetail] = code;
        }

        var item = order.Item;
        var description = $"{(string.IsNullOrWhiteSpace(item.BrandName) ? string.Empty : item.BrandName + " ")}{item.ProductName} ({item.DesignCode})"
            + (string.IsNullOrWhiteSpace(item.Finish) ? string.Empty : $", {item.Finish}");
        return await _payments.StartAsync(
            new PaymentRequest(
                _options.PaymentPurpose, order.Id, order.Code, quote.Payable, customerUserId,
                customer?.Name ?? order.Customer.Name, customer?.Mobile ?? order.Customer.Mobile, customer?.Email, details,
                request.Invoice, new InvoiceLine(description, quote.ConfirmedQuantity, quote.Discount),
                order.Customer.DeliveryAddress, order.Customer.DeliveryPincode),
            cancellationToken).ConfigureAwait(false);
    }

    private async Task<PaymentQuoteDto> QuoteAsync(Order order, string? promoCode, CancellationToken cancellationToken)
    {
        if (order.Status != OrderStatus.Confirmed || order.Total is not { } total)
        {
            throw new ConflictException(
                order.IsPaid ? "This order is already paid." : "The order can be paid once the dealer or company confirms it.",
                OrderingErrors.NotPayable);
        }

        // A confirmation the customer left unpaid for too long no longer holds: the stock may be gone.
        if (order.StatusChangedAtUtc.AddDays(_options.ConfirmationValidityDays) < _clock.UtcNow)
        {
            throw new ConflictException(
                $"This confirmation is more than {_options.ConfirmationValidityDays} days old. The {(order.Route == OrderRoute.Dealer ? "dealer" : "company")} will confirm the stock again; we'll let you know.",
                OrderingErrors.ConfirmationExpired);
        }

        // Orders confirmed by a plain status change have no confirmed quantity: the ordered quantity applies.
        var quantity = order.ConfirmedQuantity ?? order.Item.Quantity;

        var offers = await _promoCodes.ForProductAsync(order.ClientId, order.Item.ProductId, cancellationToken).ConfigureAwait(false);
        PromoDiscount? discount = null;
        if (!string.IsNullOrWhiteSpace(promoCode))
        {
            discount = await _promoCodes.ApplyAsync(order.ClientId, order.Item.ProductId, promoCode, total, cancellationToken).ConfigureAwait(false)
                ?? throw new DomainException($"The code {promoCode.Trim()} doesn't apply to this order.", OrderingErrors.PromoNotApplicable);
        }

        var off = discount?.Discount ?? 0m;
        return new PaymentQuoteDto(
            order.Id, quantity, order.DeliveryDays ?? 0, total, discount?.Code, off, total - off, _options.Currency, offers);
    }

    private async Task<Order> LoadAsync(Guid customerUserId, Guid id, CancellationToken cancellationToken) =>
        (await _orders.ListAsync(new CustomerOrdersByIdSpec(customerUserId, [id]), cancellationToken).ConfigureAwait(false)).FirstOrDefault()
        ?? throw new NotFoundException($"Order {id} was not found.", OrderingErrors.OrderNotFound);

    private async Task<List<CustomerOrderDto>> ToDtosAsync(IReadOnlyList<Order> orders)
    {
        var result = new List<CustomerOrderDto>(orders.Count);
        foreach (var o in orders)
        {
            result.Add(new CustomerOrderDto(
                o.Id, o.Code, o.Status, o.Awaiting(), o.Route, o.Item.ProductId, o.Item.ProductName, o.Item.DesignCode, o.Item.BrandName, o.Item.Finish,
                o.Item.Quantity, o.ConfirmedQuantity, o.DeliveryDays, o.Total, o.PromoCode, o.DiscountAmount, o.AmountPaid, _options.Currency,
                o.Customer.Name, o.Customer.Mobile, o.Customer.DeliveryAddress, o.Customer.DeliveryPincode, o.PlacedAtUtc, o.StatusChangedAtUtc,
                o.History.OrderBy(h => h.AtUtc).Select(h => new OrderHistoryDto(h.From, h.To, h.AtUtc, h.By, h.Note)).ToList(),
                o.ChallanKey is null ? null : await _files.GetDownloadUrlAsync(o.ChallanKey).ConfigureAwait(false),
                o.NeedsReconfirmation,
                o.Status == OrderStatus.Confirmed && o.Total is not null ? o.StatusChangedAtUtc.AddDays(_options.ConfirmationValidityDays) : null));
        }

        return result;
    }
}

/// <summary>
/// Records an order payment once Billing reports it captured. The payment arrives from the
/// customer's verification or the gateway's webhook (neither has the client's tenant), so the
/// order's client is entered explicitly.
/// </summary>
internal sealed class OrderPaymentTarget(
    IReadRepository<Order> orders, OrderService service, ITenantScope tenant, IOptions<OrderingOptions> options) : IPaymentTarget
{
    public string Purpose => options.Value.PaymentPurpose;

    public async Task OnPaidAsync(PaidPayment payment, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(payment);
        var order = await orders.FirstOrDefaultAsync(new OrderAnyTenantSpec(payment.RelatedId), cancellationToken).ConfigureAwait(false)
            ?? throw new InvalidOperationException($"Order {payment.RelatedId} of payment {payment.Code} no longer exists.");

        var discount = payment.Details.TryGetValue(CustomerOrderService.DiscountDetail, out var raw)
            && decimal.TryParse(raw, NumberStyles.Number, CultureInfo.InvariantCulture, out var value)
            ? value
            : 0m;
        using (tenant.Enter(order.TenantId))
        {
            await service.RecordOnlinePaymentAsync(
                order.Id, payment.Amount, payment.Details.GetValueOrDefault(CustomerOrderService.PromoCodeDetail), discount, payment.Code, cancellationToken)
                .ConfigureAwait(false);
        }
    }
}
