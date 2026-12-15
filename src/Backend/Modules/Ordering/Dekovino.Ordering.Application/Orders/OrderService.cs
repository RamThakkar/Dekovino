using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Storage;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Catalogue.Contracts;
using Dekovino.Notifications.Contracts;
using Dekovino.Ordering.Domain;
using Dekovino.Ordering.Domain.Orders;
using Dekovino.Partners.Contracts;
using FluentValidation;
using FluentValidation.Results;
using Microsoft.Extensions.Options;

namespace Dekovino.Ordering.Application.Orders;

/// <summary>
/// The order console (Dealer and Direct orders: list, detail, status changes, quotes),
/// the Payments billing queue, and the fulfiller's actions (confirm, fulfil, remind)
/// used by the client portal now and the dealer app later. Orders are placed through
/// <see cref="PlaceAsync"/>, which the customer and dealer apps will call too.
/// </summary>
public sealed class OrderService
{
    private readonly IRepository<Order> _orders;
    private readonly IOrderingUnitOfWork _unitOfWork;
    private readonly IClientDirectory _clients;
    private readonly IDealerDirectory _dealers;
    private readonly ICataloguePlacements _catalogue;
    private readonly ICodeGenerator _codes;
    private readonly IClock _clock;
    private readonly ICurrentUser _currentUser;
    private readonly INotificationLog _notices;
    private readonly IFileStorageService _files;
    private readonly OrderingOptions _options;

    public OrderService(
        IRepository<Order> orders,
        IOrderingUnitOfWork unitOfWork,
        IClientDirectory clients,
        IDealerDirectory dealers,
        ICataloguePlacements catalogue,
        ICodeGenerator codes,
        IClock clock,
        ICurrentUser currentUser,
        INotificationLog notices,
        IFileStorageService files,
        IOptions<OrderingOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _orders = orders;
        _unitOfWork = unitOfWork;
        _clients = clients;
        _dealers = dealers;
        _catalogue = catalogue;
        _codes = codes;
        _clock = clock;
        _currentUser = currentUser;
        _notices = notices;
        _files = files;
        _options = options.Value;
    }

    public async Task<PagedResult<OrderSummaryDto>> SearchAsync(SearchOrdersQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        var page = await _orders.PageAsync(new SearchOrdersSpec(query, _clock.UtcNow, _options), query.PageNumber, query.PageSize, cancellationToken)
            .ConfigureAwait(false);
        var items = await SummariesAsync(page.Items, cancellationToken).ConfigureAwait(false);
        return new PagedResult<OrderSummaryDto>(items, page.TotalCount, page.PageNumber, page.PageSize);
    }

    public async Task<OrderDetailDto> GetAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var order = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        var summary = (await SummariesAsync([order], cancellationToken).ConfigureAwait(false))[0];
        return new OrderDetailDto(
            summary, order.Item.ProductId, order.Customer.Mobile, order.Customer.DeliveryAddress, order.Customer.DeliveryPincode,
            order.History.OrderBy(h => h.AtUtc).Select(h => new OrderHistoryDto(h.From, h.To, h.AtUtc, h.By, h.Note)).ToList(),
            order.ChallanKey is null ? null : await _files.GetDownloadUrlAsync(order.ChallanKey).ConfigureAwait(false),
            order.ChallanUploadedAtUtc,
            order.Item.Finish);
    }

    public async Task<OrderDetailDto> PlaceAsync(PlaceOrderRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (await _clients.FindAsync(request.ClientId, cancellationToken).ConfigureAwait(false) is null)
        {
            throw new NotFoundException($"Client {request.ClientId} was not found.", OrderingErrors.ClientNotFound);
        }

        var failures = new List<ValidationFailure>();
        var product = await _catalogue.FindProductAsync(request.ProductId, cancellationToken).ConfigureAwait(false);
        if (product is null || product.ClientId != request.ClientId)
        {
            failures.Add(new ValidationFailure("ProductId", "The product does not exist for this client.") { ErrorCode = OrderingErrors.ProductNotOfClient });
        }

        DealerRef? dealer = null;
        if (request.DealerId is { } dealerId)
        {
            dealer = (await _dealers.FindManyAsync([dealerId], cancellationToken).ConfigureAwait(false)).FirstOrDefault();
            if (dealer is null || dealer.ClientId != request.ClientId)
            {
                failures.Add(new ValidationFailure("DealerId", "The dealer does not belong to this client.") { ErrorCode = OrderingErrors.DealerNotOfClient });
            }
        }

        if (failures.Count > 0)
        {
            throw new ValidationException(failures);
        }

        var code = await _codes.NextAsync(OrderingCodeKinds.Order, cancellationToken).ConfigureAwait(false);
        var order = Order.Place(
            code, request.ClientId, request.Route, request.DealerId,
            new OrderCustomer(
                request.CustomerName,
                string.IsNullOrWhiteSpace(request.CustomerMobile) ? null : PhoneNumber.Normalize(request.CustomerMobile),
                request.DeliveryAddress,
                request.DeliveryPincode),
            new OrderItem(product!.Id, product.Name, product.DesignCode, product.BrandId, product.BrandName, request.Quantity,
                string.IsNullOrWhiteSpace(request.Finish) ? null : request.Finish.Trim()),
            request.Total,
            _clock.UtcNow,
            request.CustomerUserId);

        await _orders.AddAsync(order, cancellationToken).ConfigureAwait(false);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

        // "New order request" to whoever fulfils it: the dealer, or the client for a direct order.
        if (order.Route == OrderRoute.Dealer)
        {
            await NotifyDealerAsync(_options.OrderRequestKind, order, dealer, cancellationToken).ConfigureAwait(false);
        }
        else
        {
            await _notices.LogAsync(
                new NoticeEntry(_options.DirectOrderRequestKind, $"{order.Code} {order.Item.ProductName}", null, "order", order.Id, order.ClientId,
                    $"{order.Item.Quantity} sheets to {order.Customer.DeliveryPincode}."),
                cancellationToken).ConfigureAwait(false);
        }

        return await GetAsync(order.Id, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// The customer paid online (called by the payment side, once, with what was paid). Moves a
    /// confirmed order to Payment done and tells the dealer (contact details released) and the
    /// customer. An order already paid is left as it is.
    /// </summary>
    public async Task<bool> RecordOnlinePaymentAsync(
        Guid id, decimal amountPaid, string? promoCode, decimal discount, string reference, CancellationToken cancellationToken = default)
    {
        var order = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        if (order.IsPaid)
        {
            return false;
        }

        order.RecordPayment(amountPaid, promoCode, discount, reference, _clock.UtcNow, Actor);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

        if (order.DealerId is { } dealerId)
        {
            var dealer = (await _dealers.FindManyAsync([dealerId], cancellationToken).ConfigureAwait(false)).FirstOrDefault();
            await NotifyDealerAsync(_options.OrderPaidKind, order, dealer, cancellationToken).ConfigureAwait(false);
        }

        await NotifyDirectPaidAsync(order, cancellationToken).ConfigureAwait(false);
        await _notices.LogAsync(
            new NoticeEntry(_options.PaymentReceivedKind, $"{order.Code} {order.Item.ProductName}", order.Customer.Name, "order", order.Id, order.ClientId,
                $"{amountPaid:0.00} {_options.Currency} received ({reference}).", CustomerContact(order)),
            cancellationToken).ConfigureAwait(false);
        return true;
    }

    /// <summary>
    /// A confirmed order the customer did not pay in time goes back to the fulfiller to confirm again (the stock may be gone);
    /// the fulfiller is asked, as for a new order. Does nothing when the order was paid or confirmed again meanwhile.
    /// </summary>
    public async Task<bool> ExpireConfirmationAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var order = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        var now = _clock.UtcNow;
        if (order.Status != OrderStatus.Confirmed || order.StatusChangedAtUtc.AddDays(_options.ConfirmationValidityDays) >= now)
        {
            return false;
        }

        order.ExpireConfirmation(now, "System", _options.ConfirmationValidityDays);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

        if (order.Route == OrderRoute.Dealer)
        {
            var dealer = order.DealerId is { } dealerId
                ? (await _dealers.FindManyAsync([dealerId], cancellationToken).ConfigureAwait(false)).FirstOrDefault()
                : null;
            await NotifyDealerAsync(_options.OrderRequestKind, order, dealer, cancellationToken).ConfigureAwait(false);
        }
        else
        {
            await _notices.LogAsync(
                new NoticeEntry(_options.DirectOrderRequestKind, $"{order.Code} {order.Item.ProductName}", null, "order", order.Id, order.ClientId,
                    $"Confirm the stock again: {order.Item.Quantity} sheets to {order.Customer.DeliveryPincode}."),
                cancellationToken).ConfigureAwait(false);
        }

        return true;
    }

    public async Task<OrderDetailDto> SetQuoteAsync(Guid id, SetQuoteRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var order = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        order.SetQuote(request.Total);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    public async Task<OrderDetailDto> ChangeStatusAsync(Guid id, ChangeOrderStatusRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var order = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        var wasPaid = order.IsPaid;
        order.ChangeStatus(request.Status, _clock.UtcNow, Actor, request.Note);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

        // "Payment done, with customer contact details" to the dealer.
        if (!wasPaid && order.IsPaid && order.DealerId is { } dealerId)
        {
            var dealer = (await _dealers.FindManyAsync([dealerId], cancellationToken).ConfigureAwait(false)).FirstOrDefault();
            await NotifyDealerAsync(_options.OrderPaidKind, order, dealer, cancellationToken).ConfigureAwait(false);
        }

        if (!wasPaid && order.IsPaid)
        {
            await NotifyDirectPaidAsync(order, cancellationToken).ConfigureAwait(false);
        }

        await NotifyProgressAsync(order, cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// The fulfiller of <paramref name="route"/> orders confirms a placed order: quantity,
    /// delivery estimate and total. The order then waits for the customer's payment.
    /// </summary>
    public async Task<OrderDetailDto> ConfirmAsync(Guid id, ConfirmOrderRequest request, OrderRoute route, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var order = await LoadForAsync(id, route, cancellationToken).ConfigureAwait(false);
        await ConfirmCoreAsync(order, request, cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    // ---- Dealer app: the signed-in dealer's orders (assigned to it, of brands it has activated) ----

    /// <summary>"Buy order requests", "Pending fulfilment" or "Completed orders" of the signed-in dealer.</summary>
    public async Task<PagedResult<OrderSummaryDto>> SearchForDealerAsync(
        Guid userId, DealerOrderStage stage, string? search, int pageNumber, int pageSize, CancellationToken cancellationToken = default)
    {
        var dealer = await DealerOfAsync(userId, cancellationToken).ConfigureAwait(false);
        var page = await SearchAsync(
            new SearchOrdersQuery(OrderRoute.Dealer, null, dealer.Id, null, null, null, BillingFilter.All, search, pageNumber, pageSize,
                StatusesOf(stage), dealer.ActiveBrandIds ?? []),
            cancellationToken).ConfigureAwait(false);
        return new PagedResult<OrderSummaryDto>(page.Items.Select(ForDealer).ToList(), page.TotalCount, page.PageNumber, page.PageSize);
    }

    /// <summary>One of the dealer's orders; the customer's name, mobile and address only once paid.</summary>
    public async Task<OrderDetailDto> GetForDealerAsync(Guid userId, Guid id, CancellationToken cancellationToken = default)
    {
        await LoadForDealerAsync(userId, id, cancellationToken).ConfigureAwait(false);
        return ForDealer(await GetAsync(id, cancellationToken).ConfigureAwait(false));
    }

    /// <summary>"Confirm availability": quantity (up to the ordered one) and delivery days; the customer is told.</summary>
    public async Task<OrderDetailDto> ConfirmForDealerAsync(Guid userId, Guid id, ConfirmOrderRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var order = await LoadForDealerAsync(userId, id, cancellationToken).ConfigureAwait(false);
        await ConfirmCoreAsync(order, request, cancellationToken).ConfigureAwait(false);
        return await GetForDealerAsync(userId, id, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>"Order will be delivered today": a paid order goes out for delivery.</summary>
    public async Task<OrderDetailDto> DeliverTodayAsync(Guid userId, Guid id, CancellationToken cancellationToken = default)
    {
        var order = await LoadForDealerAsync(userId, id, cancellationToken).ConfigureAwait(false);
        if (order.Status != OrderStatus.PaymentDone)
        {
            throw new ConflictException("Only paid orders can go out for delivery.", OrderingErrors.PaymentRequired);
        }

        order.ChangeStatus(OrderStatus.OutForDelivery, _clock.UtcNow, Actor, "Delivery scheduled for today.");
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        await NotifyProgressAsync(order, cancellationToken).ConfigureAwait(false);
        return await GetForDealerAsync(userId, id, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>"Upload delivery challan": verifies and stores the challan, and completes the order.</summary>
    public async Task<OrderDetailDto> UploadChallanAsync(Guid userId, Guid id, UploadChallanRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var order = await LoadForDealerAsync(userId, id, cancellationToken).ConfigureAwait(false);
        if (order.Status != OrderStatus.OutForDelivery)
        {
            throw new ConflictException("Mark the order as delivered today before uploading the challan.", OrderingErrors.NotOutForDelivery);
        }

        var stored = await _files.CommitUploadAsync(_options.ChallanPurpose, request.UploadKey, userId.ToString(), cancellationToken).ConfigureAwait(false);
        try
        {
            order.CompleteWithChallan(stored.Key, _clock.UtcNow, Actor);
            await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }
        catch
        {
            await _files.DeleteAsync(stored.Key, CancellationToken.None).ConfigureAwait(false);
            throw;
        }

        await NotifyProgressAsync(order, cancellationToken).ConfigureAwait(false);

        return await GetForDealerAsync(userId, id, cancellationToken).ConfigureAwait(false);
    }

    private static IReadOnlyCollection<OrderStatus> StatusesOf(DealerOrderStage stage) => stage switch
    {
        DealerOrderStage.Fulfilment => [OrderStatus.PaymentDone, OrderStatus.OutForDelivery],
        DealerOrderStage.Completed => [OrderStatus.Delivered],
        _ => [OrderStatus.Placed, OrderStatus.Confirmed],
    };

    /// <summary>Contact details are released to the dealer only after payment.</summary>
    private static OrderSummaryDto ForDealer(OrderSummaryDto s) => s.IsPaid ? s : s with { CustomerName = null };

    private static OrderDetailDto ForDealer(OrderDetailDto d) =>
        d.Summary.IsPaid ? d : d with { Summary = ForDealer(d.Summary), CustomerMobile = null, DeliveryAddress = null };

    private async Task<DealerRef> DealerOfAsync(Guid userId, CancellationToken cancellationToken) =>
        await _dealers.FindByUserIdAsync(userId, cancellationToken).ConfigureAwait(false)
        ?? throw new UnauthorizedAccessException("This is only available to dealer accounts.");

    /// <summary>The dealer's own order of an active brand; any other order is reported as not found.</summary>
    private async Task<Order> LoadForDealerAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        var dealer = await DealerOfAsync(userId, cancellationToken).ConfigureAwait(false);
        var order = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        if (order.Route != OrderRoute.Dealer || order.DealerId != dealer.Id)
        {
            throw new NotFoundException($"Order {id} was not found.", OrderingErrors.OrderNotFound);
        }

        return (dealer.ActiveBrandIds ?? []).Contains(order.Item.BrandId)
            ? order
            : throw new ConflictException("Activate this order's brand first.", OrderingErrors.BrandNotActive);
    }

    /// <summary>Confirms quantity, delivery days and (if not quoted yet) the total; tells the customer.</summary>
    private async Task ConfirmCoreAsync(Order order, ConfirmOrderRequest request, CancellationToken cancellationToken)
    {
        if (request.DeliveryDays > _options.MaxDeliveryDays)
        {
            throw new DomainException($"The delivery estimate can be at most {_options.MaxDeliveryDays} days.", OrderingErrors.InvalidDeliveryDays);
        }

        order.Confirm(request.Quantity, request.DeliveryDays, request.Total, _clock.UtcNow, Actor);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

        // "Dealer confirmed the order" to the customer: quantity and delivery days, then pay.
        await _notices.LogAsync(
            new NoticeEntry(_options.OrderConfirmedKind, $"{order.Code} {order.Item.ProductName}", order.Customer.Name, "order", order.Id, order.ClientId,
                $"{request.Quantity} sheets, delivery in {request.DeliveryDays} days.", CustomerContact(order)),
            cancellationToken).ConfigureAwait(false);
    }

    /// <summary>Tells the customer when the order goes out for delivery and when it is delivered.</summary>
    private async Task NotifyProgressAsync(Order order, CancellationToken cancellationToken)
    {
        var (kind, note) = order.Status switch
        {
            OrderStatus.OutForDelivery => (_options.OrderDispatchedKind, "It is on its way."),
            OrderStatus.Delivered => (_options.OrderDeliveredKind, "It has been delivered."),
            _ => (null, null),
        };
        if (kind is null)
        {
            return;
        }

        await _notices.LogAsync(
            new NoticeEntry(kind, $"{order.Code} {order.Item.ProductName}", order.Customer.Name, "order", order.Id, order.ClientId, note, CustomerContact(order)),
            cancellationToken).ConfigureAwait(false);
    }

    /// <summary>Tells the client that the customer paid a direct order (no dealer is involved).</summary>
    private Task NotifyDirectPaidAsync(Order order, CancellationToken cancellationToken) =>
        order.Route == OrderRoute.Dealer
            ? Task.CompletedTask
            : _notices.LogAsync(
                new NoticeEntry(_options.DirectOrderPaidKind, $"{order.Code} {order.Item.ProductName}", null, "order", order.Id, order.ClientId,
                    "Paid. Deliver it and mark it out for delivery in the client portal."),
                cancellationToken);

    /// <summary>The customer's mobile, and the customer account (in-app and push) when ordered in the app.</summary>
    private static NoticeContact CustomerContact(Order order) => new(null, order.Customer.Mobile, order.CustomerUserId);

    private Task<LoggedNotice> NotifyDealerAsync(string kind, Order order, DealerRef? dealer, CancellationToken cancellationToken) =>
        _notices.LogAsync(
            new NoticeEntry(kind, $"{order.Code} {order.Item.ProductName}", dealer?.Name, "order", order.Id, order.ClientId,
                Contact: dealer is null ? null : new NoticeContact(dealer.Email, dealer.Mobile, dealer.UserId)),
            cancellationToken);

    /// <summary>
    /// The fulfiller of <paramref name="route"/> orders moves a paid order to one of
    /// <c>Ordering:FulfilmentStatuses</c> (e.g. out for delivery, delivered). Payment
    /// itself is recorded by the payment side, never by the fulfiller.
    /// </summary>
    public async Task<OrderDetailDto> FulfilAsync(Guid id, ChangeOrderStatusRequest request, OrderRoute route, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var order = await LoadForAsync(id, route, cancellationToken).ConfigureAwait(false);
        if (!order.IsPaid)
        {
            throw new ConflictException("Fulfilment starts once the customer has paid.", OrderingErrors.PaymentRequired);
        }

        if (!_options.FulfilmentStatuses.Contains(request.Status))
        {
            throw new BadRequestException(
                $"Choose one of: {string.Join(", ", _options.FulfilmentStatuses)}.", OrderingErrors.StatusNotAllowed);
        }

        order.ChangeStatus(request.Status, _clock.UtcNow, Actor, request.Note);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        await NotifyProgressAsync(order, cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>"Remind the dealer" about a dealer order that waits for the dealer. Logged; nothing is sent yet.</summary>
    public async Task<LoggedNotice> RemindDealerAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var order = await LoadForAsync(id, OrderRoute.Dealer, cancellationToken).ConfigureAwait(false);
        if (order.Awaiting() != AwaitingParty.Dealer)
        {
            throw new ConflictException("This order is not waiting for the dealer.", OrderingErrors.NotAwaitingDealer);
        }

        var dealer = (await _dealers.FindManyAsync([order.DealerId!.Value], cancellationToken).ConfigureAwait(false)).FirstOrDefault();
        return await NotifyDealerAsync(_options.DealerReminderKind, order, dealer, cancellationToken).ConfigureAwait(false);
    }

    private string? Actor => _currentUser.UserName ?? _currentUser.UserId;

    /// <summary>Loads an order the caller fulfils: it must be a <paramref name="route"/> order.</summary>
    private async Task<Order> LoadForAsync(Guid id, OrderRoute route, CancellationToken cancellationToken)
    {
        var order = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        return order.Route == route
            ? order
            : throw new ConflictException(
                route == OrderRoute.Direct
                    ? "This is a dealer order: the dealer confirms and fulfils it."
                    : "This is a direct order: it has no dealer.",
                OrderingErrors.NotYourRoute);
    }

    private async Task<List<OrderSummaryDto>> SummariesAsync(IReadOnlyList<Order> orders, CancellationToken cancellationToken)
    {
        var clients = (await _clients.FindManyAsync(orders.Select(o => o.ClientId).Distinct().ToList(), cancellationToken).ConfigureAwait(false))
            .ToDictionary(c => c.Id);
        var dealers = (await _dealers.FindManyAsync(orders.Where(o => o.DealerId is not null).Select(o => o.DealerId!.Value).Distinct().ToList(), cancellationToken)
            .ConfigureAwait(false)).ToDictionary(d => d.Id);
        var reminded = await _notices.LastLoggedAsync(
            _options.DealerReminderKind, orders.Where(o => o.Route == OrderRoute.Dealer).Select(o => o.Id).ToList(), cancellationToken).ConfigureAwait(false);
        var now = _clock.UtcNow;

        return orders.Select(o =>
        {
            var client = clients.GetValueOrDefault(o.ClientId);
            PartyRef? dealer = null;
            if (o.DealerId is { } dealerId)
            {
                var d = dealers.GetValueOrDefault(dealerId);
                dealer = new PartyRef(dealerId, d?.Code, d?.Name, d?.Mobile);
            }

            return new OrderSummaryDto(
                o.Id, o.Code, o.Route, new PartyRef(o.ClientId, client?.Code, client?.Name), dealer,
                o.Customer.Name, o.Item.ProductName, o.Item.DesignCode, o.Item.BrandName, o.Item.Quantity,
                o.Total, _options.Currency, o.IsQuotePending, o.Status, o.Awaiting(),
                o.IsOverdue(now, _options.Turnaround(o.Status)), o.IsPaid, o.PlacedAtUtc, o.StatusChangedAtUtc,
                o.ConfirmedQuantity, o.DeliveryDays, reminded.TryGetValue(o.Id, out var at) ? at : null);
        }).ToList();
    }

    private async Task<Order> LoadAsync(Guid id, CancellationToken cancellationToken) =>
        await _orders.GetByIdAsync(id, cancellationToken).ConfigureAwait(false)
        ?? throw new NotFoundException($"Order {id} was not found.", OrderingErrors.OrderNotFound);
}
