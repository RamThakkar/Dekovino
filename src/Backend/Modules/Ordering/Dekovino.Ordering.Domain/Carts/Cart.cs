using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.Ordering.Domain.Carts;

/// <summary>One design in the cart: how many sheets and in which finish (texture).</summary>
public sealed class CartLine
{
    public const int FinishMaxLength = 100;

    private CartLine()
    {
    }

    public Guid ProductId { get; private set; }

    public string? Finish { get; private set; }

    public int Quantity { get; private set; }

    public DateTimeOffset AddedAtUtc { get; private set; }

    internal static CartLine Create(Guid productId, DateTimeOffset now) => new() { ProductId = productId, AddedAtUtc = now };

    internal void Set(int quantity, string? finish, int maxQuantity)
    {
        if (quantity < 1 || quantity > maxQuantity)
        {
            throw new DomainException($"Quantity must be between 1 and {maxQuantity}.", OrderingErrors.InvalidQuantity);
        }

        var trimmed = string.IsNullOrWhiteSpace(finish) ? null : finish.Trim();
        if (trimmed?.Length > FinishMaxLength)
        {
            throw new DomainException("The finish name is too long.", OrderingErrors.TooLong);
        }

        Quantity = quantity;
        Finish = trimmed;
    }
}

/// <summary>
/// A customer's cart (one per customer account, across every client's products). Checkout turns
/// each line into an order for that product's client.
/// </summary>
public sealed class Cart : Entity, IAggregateRoot, IAuditableEntity
{
    private readonly List<CartLine> _lines = [];

    private Cart()
    {
    }

    public Guid CustomerUserId { get; private set; }

    public IReadOnlyCollection<CartLine> Lines => _lines;

    public DateTimeOffset CreatedAtUtc { get; set; }

    public string? CreatedBy { get; set; }

    public DateTimeOffset? ModifiedAtUtc { get; set; }

    public string? ModifiedBy { get; set; }

    public static Cart For(Guid customerUserId) =>
        customerUserId == Guid.Empty
            ? throw new DomainException("A cart needs a customer.", OrderingErrors.Required)
            : new Cart { Id = Guid.CreateVersion7(), CustomerUserId = customerUserId };

    /// <summary>Adds the design or changes its quantity and finish.</summary>
    public void Set(Guid productId, int quantity, string? finish, DateTimeOffset now, int maxLines, int maxQuantity)
    {
        var line = _lines.Find(l => l.ProductId == productId);
        if (line is null)
        {
            if (_lines.Count >= maxLines)
            {
                throw new DomainException($"The cart can hold up to {maxLines} designs.", OrderingErrors.CartLimit);
            }

            line = CartLine.Create(productId, now);
            line.Set(quantity, finish, maxQuantity);
            _lines.Add(line);
            return;
        }

        line.Set(quantity, finish, maxQuantity);
    }

    public void Remove(Guid productId) => _lines.RemoveAll(l => l.ProductId == productId);

    public void Clear() => _lines.Clear();
}
