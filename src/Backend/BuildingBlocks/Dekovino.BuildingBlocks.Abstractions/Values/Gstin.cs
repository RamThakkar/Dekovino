using System.Text.RegularExpressions;

namespace Dekovino.BuildingBlocks.Abstractions.Values;

/// <summary>
/// Indian GST identification number: 15 characters, e.g. <c>27AAPFU0939F1ZV</c>. The last
/// character is a check digit over the first 14 (base 36, weights 1 and 2 alternating), so a
/// mistyped character is caught.
/// </summary>
public static partial class Gstin
{
    public const int Length = 15;

    private const string Alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

    public static bool IsValid(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return false;
        }

        var gstin = value.Trim().ToUpperInvariant();
        return Pattern().IsMatch(gstin) && gstin[Length - 1] == CheckDigit(gstin);
    }

    /// <summary>Upper-case, trimmed form for storage. Call only on valid values.</summary>
    public static string Normalize(string value)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(value);
        return value.Trim().ToUpperInvariant();
    }

    private static char CheckDigit(string gstin)
    {
        var sum = 0;
        for (var i = 0; i < Length - 1; i++)
        {
            var product = Alphabet.IndexOf(gstin[i], StringComparison.Ordinal) * (i % 2 == 0 ? 1 : 2);
            sum += (product / Alphabet.Length) + (product % Alphabet.Length);
        }

        return Alphabet[(Alphabet.Length - (sum % Alphabet.Length)) % Alphabet.Length];
    }

    [GeneratedRegex("^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$", RegexOptions.CultureInvariant)]
    private static partial Regex Pattern();
}
