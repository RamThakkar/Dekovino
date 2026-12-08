using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.BuildingBlocks.Abstractions.Values;

public enum DiscountType
{
    /// <summary>A share of the price, 0 to 100.</summary>
    Percentage = 0,

    /// <summary>A fixed amount in rupees.</summary>
    Amount = 1,
}

/// <summary>
/// A discount as the portals enter it (products, promo codes, discounted ranges):
/// a percentage up to 100 or a fixed amount, never negative.
/// </summary>
public sealed record Discount
{
    private Discount(DiscountType type, decimal value)
    {
        Type = type;
        Value = value;
    }

    public DiscountType Type { get; }

    public decimal Value { get; }

    public static Discount Create(DiscountType type, decimal value)
    {
        if (!Enum.IsDefined(type))
        {
            throw new DomainException($"Unknown discount type '{type}'.", "discount.invalid_type");
        }

        if (value < 0)
        {
            throw new DomainException("A discount cannot be negative.", "discount.negative");
        }

        if (type == DiscountType.Percentage && value > 100)
        {
            throw new DomainException("A percentage discount cannot exceed 100.", "discount.over_100_percent");
        }

        if (value > Money.MaxAmount)
        {
            throw new DomainException("The discount amount is too large.", "discount.too_large");
        }

        return new Discount(type, decimal.Round(value, 2));
    }

    /// <summary>True when <paramref name="value"/> is a valid discount of <paramref name="type"/> (for validators).</summary>
    public static bool IsValid(DiscountType type, decimal value) =>
        Enum.IsDefined(type) && value >= 0 && Money.HasValidScale(value)
        && (type != DiscountType.Percentage || value <= 100);

    /// <summary>The validator message that goes with <see cref="IsValid"/>.</summary>
    public const string InvalidMessage =
        "A discount is 0 or more with at most 2 decimals; a percentage is at most 100.";
}
