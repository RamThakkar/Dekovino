namespace Dekovino.BuildingBlocks.Abstractions.Values;

/// <summary>
/// Phone numbers as entered in the portals (<c>+91 98765 43210</c>, <c>(022) 1234-5678</c>).
/// Valid: digits with optional leading <c>+</c>, spaces, dashes and brackets, and
/// 10–15 digits in total. <see cref="Normalize"/> keeps the <c>+</c> and digits only,
/// which is how numbers are stored and how dealers sign in.
/// </summary>
public static class PhoneNumber
{
    public const int MinDigits = 10;
    public const int MaxDigits = 15;

    public static bool IsValid(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return false;
        }

        var trimmed = value.Trim();
        var digits = 0;
        for (var i = 0; i < trimmed.Length; i++)
        {
            var c = trimmed[i];
            if (char.IsAsciiDigit(c))
            {
                digits++;
            }
            else if (!(c is ' ' or '-' or '(' or ')' || (c == '+' && i == 0)))
            {
                return false;
            }
        }

        return digits is >= MinDigits and <= MaxDigits;
    }

    /// <summary>The number as <c>+</c> (if given) followed by its digits. Call only on valid numbers.</summary>
    public static string Normalize(string value)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(value);
        var trimmed = value.Trim();
        var digits = new string(trimmed.Where(char.IsAsciiDigit).ToArray());
        return trimmed.StartsWith('+') ? "+" + digits : digits;
    }
}
