using System.Text.RegularExpressions;

namespace Dekovino.BuildingBlocks.Abstractions.Values;

/// <summary>Indian GST identification number: 15 characters, e.g. <c>27AAPFU0939F1ZV</c>.</summary>
public static partial class Gstin
{
    public const int Length = 15;

    public static bool IsValid(string? value) =>
        !string.IsNullOrWhiteSpace(value) && Pattern().IsMatch(value.Trim().ToUpperInvariant());

    /// <summary>Upper-case, trimmed form for storage. Call only on valid values.</summary>
    public static string Normalize(string value)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(value);
        return value.Trim().ToUpperInvariant();
    }

    [GeneratedRegex("^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$", RegexOptions.CultureInvariant)]
    private static partial Regex Pattern();
}
