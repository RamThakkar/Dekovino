namespace Dekovino.BuildingBlocks.Abstractions.Values;

/// <summary>
/// Rupee amounts as the platform stores them (<c>numeric(18,2)</c>): never more than
/// <see cref="MaxAmount"/> and at most two decimal places (paise).
/// </summary>
public static class Money
{
    /// <summary>₹10 crore: far above any real order, well inside <c>numeric(18,2)</c>.</summary>
    public const decimal MaxAmount = 100_000_000m;

    /// <summary>True when <paramref name="amount"/> has at most two decimals and is at most <see cref="MaxAmount"/>.</summary>
    public static bool HasValidScale(decimal amount) =>
        amount <= MaxAmount && decimal.Round(amount, 2) == amount;
}
