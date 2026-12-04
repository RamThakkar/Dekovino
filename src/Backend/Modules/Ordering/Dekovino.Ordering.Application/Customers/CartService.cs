using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.Catalogue.Contracts;
using Dekovino.Customers.Contracts;
using Dekovino.Ordering.Application.Orders;
using Dekovino.Ordering.Domain;
using Dekovino.Ordering.Domain.Carts;
using Dekovino.Ordering.Domain.Orders;
using Dekovino.Partners.Contracts;
using Dekovino.Serviceability.Contracts;
using Microsoft.Extensions.Options;

namespace Dekovino.Ordering.Application.Customers;

internal sealed class CartOfCustomerSpec : Specification<Cart>
{
    public CartOfCustomerSpec(Guid customerUserId) => AddCriteria(c => c.CustomerUserId == customerUserId);
}

/// <summary>
/// The customer's cart and checkout. Checkout places one order per design for that design's
/// client: routed to the client's dealer that has the brand active and serves the pincode, or
/// a direct order to the client when none does. Totals are quoted by the fulfiller later.
/// </summary>
public sealed class CartService
{
    private readonly IRepository<Cart> _carts;
    private readonly IOrderingUnitOfWork _unitOfWork;
    private readonly IStoreCatalogue _catalogue;
    private readonly ICustomerDirectory _customers;
    private readonly IPincodeDirectory _pincodes;
    private readonly IDealerDirectory _dealers;
    private readonly ITenantScope _tenant;
    private readonly OrderService _orders;
    private readonly CustomerOrderService _customerOrders;
    private readonly IClock _clock;
    private readonly IBusinessCalendar _calendar;
    private readonly OrderingOptions _options;

    public CartService(
        IRepository<Cart> carts,
        IOrderingUnitOfWork unitOfWork,
        IStoreCatalogue catalogue,
        ICustomerDirectory customers,
        IPincodeDirectory pincodes,
        IDealerDirectory dealers,
        ITenantScope tenant,
        OrderService orders,
        CustomerOrderService customerOrders,
        IClock clock,
        IBusinessCalendar calendar,
        IOptions<OrderingOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _carts = carts;
        _unitOfWork = unitOfWork;
        _catalogue = catalogue;
        _customers = customers;
        _pincodes = pincodes;
        _dealers = dealers;
        _tenant = tenant;
        _orders = orders;
        _customerOrders = customerOrders;
        _clock = clock;
        _calendar = calendar;
        _options = options.Value;
    }

    public async Task<CartDto> GetAsync(Guid customerUserId, CancellationToken cancellationToken = default) =>
        await ToDtoAsync(await _carts.FirstOrDefaultAsync(new CartOfCustomerSpec(customerUserId), cancellationToken).ConfigureAwait(false), cancellationToken)
            .ConfigureAwait(false);

    /// <summary>Adds a design (one that can be bought) or changes its quantity and finish.</summary>
    public async Task<CartDto> SetLineAsync(Guid customerUserId, Guid productId, SetCartLineRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var product = (await _catalogue.FindProductsAsync([productId], cancellationToken).ConfigureAwait(false)).FirstOrDefault();
        if (product is not { IsAvailable: true })
        {
            throw new NotFoundException($"Product {productId} is not available.", OrderingErrors.ProductNotAvailable);
        }

        if (request.Finish is { } finish && product.Finishes.Count > 0 && !product.Finishes.Contains(finish.Trim(), StringComparer.OrdinalIgnoreCase))
        {
            throw new DomainException($"Choose one of the finishes: {string.Join(", ", product.Finishes)}.", OrderingErrors.InvalidFinish);
        }

        var cart = await LoadOrCreateAsync(customerUserId, cancellationToken).ConfigureAwait(false);
        cart.Set(productId, request.Quantity, request.Finish, _clock.UtcNow, _options.MaxCartLines, _options.MaxLineQuantity);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await ToDtoAsync(cart, cancellationToken).ConfigureAwait(false);
    }

    public async Task<CartDto> RemoveLineAsync(Guid customerUserId, Guid productId, CancellationToken cancellationToken = default)
    {
        var cart = await _carts.FirstOrDefaultAsync(new CartOfCustomerSpec(customerUserId), cancellationToken).ConfigureAwait(false);
        if (cart is not null)
        {
            cart.Remove(productId);
            await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }

        return await ToDtoAsync(cart, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// "Place order": checks the profile, the address and its pincode, and that every design can
    /// still be bought, then places one order per design and empties the cart. A design whose
    /// order was placed leaves the cart at once, so a failure part-way leaves only the rest.
    /// </summary>
    public async Task<IReadOnlyList<CustomerOrderDto>> CheckoutAsync(Guid customerUserId, CheckoutRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var customer = await _customers.FindAsync(customerUserId, cancellationToken).ConfigureAwait(false)
            ?? throw new UnauthorizedAccessException("This is only available to customer accounts.");
        if (customer.Name is null)
        {
            throw new DomainException("Complete your profile (name) before ordering.", OrderingErrors.ProfileIncomplete);
        }

        var delivery = Delivery(customer, request);
        if (!await _pincodes.IsServiceableAsync(delivery.Pincode, cancellationToken).ConfigureAwait(false))
        {
            throw new DomainException($"We don't deliver to {delivery.Pincode} yet.", OrderingErrors.NotServiceable);
        }

        var cart = await _carts.FirstOrDefaultAsync(new CartOfCustomerSpec(customerUserId), cancellationToken).ConfigureAwait(false);
        if (cart is null || cart.Lines.Count == 0)
        {
            throw new DomainException("Your cart is empty.", OrderingErrors.CartEmpty);
        }

        var products = (await _catalogue.FindProductsAsync(cart.Lines.Select(l => l.ProductId).ToList(), cancellationToken).ConfigureAwait(false))
            .ToDictionary(p => p.Id);
        var unavailable = cart.Lines.Where(l => products.GetValueOrDefault(l.ProductId) is not { IsAvailable: true }).ToList();
        if (unavailable.Count > 0)
        {
            var names = unavailable.Select(l => products.GetValueOrDefault(l.ProductId)?.Name ?? "a removed design");
            throw new DomainException($"Remove what can no longer be bought: {string.Join(", ", names)}.", OrderingErrors.ProductNotAvailable);
        }

        var address = string.Join(", ", new[] { delivery.Line, delivery.City, delivery.State }.Where(p => !string.IsNullOrWhiteSpace(p)));
        var today = _calendar.Today;
        var placed = new List<Guid>();
        foreach (var line in cart.Lines.OrderBy(l => l.AddedAtUtc).ToList())
        {
            var product = products[line.ProductId];
            var dealer = await _dealers.FindServingAsync(product.ClientId, product.BrandId, delivery.Pincode, today, cancellationToken).ConfigureAwait(false);

            // The order belongs to the product's client: write it within that client's data.
            OrderDetailDto order;
            using (_tenant.Enter(product.ClientId))
            {
                order = await _orders.PlaceAsync(
                    new PlaceOrderRequest(
                        product.ClientId, dealer is null ? OrderRoute.Direct : OrderRoute.Dealer, dealer?.Id, product.Id, line.Quantity,
                        delivery.RecipientName, delivery.RecipientMobile, address, delivery.Pincode, null, customerUserId, line.Finish),
                    cancellationToken).ConfigureAwait(false);
            }

            cart.Remove(line.ProductId);
            await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
            placed.Add(order.Summary.Id);
        }

        return await _customerOrders.ManyAsync(customerUserId, placed, cancellationToken).ConfigureAwait(false);
    }

    private static CheckoutAddress Delivery(CustomerRef customer, CheckoutRequest request)
    {
        if (request.Address is { } typed)
        {
            return typed;
        }

        var saved = customer.Addresses.FirstOrDefault(a => a.Id == request.AddressId)
            ?? throw new NotFoundException($"Address {request.AddressId} was not found.", OrderingErrors.AddressNotFound);
        return new CheckoutAddress(saved.RecipientName, saved.RecipientMobile, saved.Line, saved.City, saved.State, saved.Pincode);
    }

    private async Task<Cart> LoadOrCreateAsync(Guid customerUserId, CancellationToken cancellationToken)
    {
        var cart = await _carts.FirstOrDefaultAsync(new CartOfCustomerSpec(customerUserId), cancellationToken).ConfigureAwait(false);
        if (cart is null)
        {
            cart = Cart.For(customerUserId);
            await _carts.AddAsync(cart, cancellationToken).ConfigureAwait(false);
        }

        return cart;
    }

    private async Task<CartDto> ToDtoAsync(Cart? cart, CancellationToken cancellationToken)
    {
        if (cart is null || cart.Lines.Count == 0)
        {
            return new CartDto([], 0, 0);
        }

        var lines = cart.Lines.OrderBy(l => l.AddedAtUtc).ToList();
        var products = (await _catalogue.FindProductsAsync(lines.Select(l => l.ProductId).ToList(), cancellationToken).ConfigureAwait(false))
            .ToDictionary(p => p.Id);
        var result = lines
            .Where(l => products.ContainsKey(l.ProductId))
            .Select(l =>
            {
                var p = products[l.ProductId];
                return new CartLineDto(p.Id, p.Name, p.DesignCode, p.BrandName, p.ThumbnailUrl, p.Finishes, l.Finish, l.Quantity, p.IsAvailable);
            })
            .ToList();
        return new CartDto(result, result.Count, result.Sum(l => l.Quantity));
    }
}
