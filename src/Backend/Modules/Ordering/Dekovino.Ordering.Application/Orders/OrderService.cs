using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Catalogue.Contracts;
using Dekovino.Ordering.Domain;
using Dekovino.Ordering.Domain.Orders;
using Dekovino.Partners.Contracts;
using FluentValidation;
using FluentValidation.Results;
using Microsoft.Extensions.Options;

namespace Dekovino.Ordering.Application.Orders;

/// <summary>
/// The order console (Dealer and Direct orders: list, detail, status changes, quotes)
/// and the Payments billing queue. Orders are placed through <see cref="PlaceAsync"/>,
/// which the customer and dealer apps will call too.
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
            order.History.OrderBy(h => h.AtUtc).Select(h => new OrderHistoryDto(h.From, h.To, h.AtUtc, h.By, h.Note)).ToList());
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

        if (request.DealerId is { } dealerId)
        {
            var dealer = (await _dealers.FindManyAsync([dealerId], cancellationToken).ConfigureAwait(false)).FirstOrDefault();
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
            new OrderItem(product!.Id, product.Name, product.DesignCode, product.BrandId, product.BrandName, request.Quantity),
            request.Total,
            _clock.UtcNow);

        await _orders.AddAsync(order, cancellationToken).ConfigureAwait(false);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await GetAsync(order.Id, cancellationToken).ConfigureAwait(false);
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
        order.ChangeStatus(request.Status, _clock.UtcNow, _currentUser.UserName ?? _currentUser.UserId, request.Note);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    private async Task<List<OrderSummaryDto>> SummariesAsync(IReadOnlyList<Order> orders, CancellationToken cancellationToken)
    {
        var clients = (await _clients.FindManyAsync(orders.Select(o => o.ClientId).Distinct().ToList(), cancellationToken).ConfigureAwait(false))
            .ToDictionary(c => c.Id);
        var dealers = (await _dealers.FindManyAsync(orders.Where(o => o.DealerId is not null).Select(o => o.DealerId!.Value).Distinct().ToList(), cancellationToken)
            .ConfigureAwait(false)).ToDictionary(d => d.Id);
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
                o.IsOverdue(now, _options.Turnaround(o.Status)), o.IsPaid, o.PlacedAtUtc, o.StatusChangedAtUtc);
        }).ToList();
    }

    private async Task<Order> LoadAsync(Guid id, CancellationToken cancellationToken) =>
        await _orders.GetByIdAsync(id, cancellationToken).ConfigureAwait(false)
        ?? throw new NotFoundException($"Order {id} was not found.", OrderingErrors.OrderNotFound);
}
