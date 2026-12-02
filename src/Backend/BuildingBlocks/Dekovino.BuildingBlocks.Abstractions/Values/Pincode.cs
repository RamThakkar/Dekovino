using System.Text.RegularExpressions;
using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.BuildingBlocks.Abstractions.Values;

/// <summary>
/// Value object for a 6-digit Indian postal code, shared by every module that
/// stores one (serviceability, dealer service areas, delivery addresses).
/// Enforces format at creation; equality is by value.
/// </summary>
public sealed partial class Pincode : IEquatable<Pincode>
{
    public const int Length = 6;

    private Pincode(string value) => Value = value;

    public string Value { get; }

    public static Pincode Create(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            throw new DomainException("Pincode is required.");
        }

        var trimmed = value.Trim();

        if (!PincodePattern().IsMatch(trimmed))
        {
            throw new DomainException(
                $"Pincode '{value}' is invalid. Expected a 6-digit code not starting with 0.");
        }

        return new Pincode(trimmed);
    }

    /// <summary>True when <paramref name="value"/> (trimmed) is a valid pincode.</summary>
    public static bool IsValid(string? value) =>
        !string.IsNullOrWhiteSpace(value) && PincodePattern().IsMatch(value.Trim());

    public override string ToString() => Value;

    public bool Equals(Pincode? other) =>
        other is not null && string.Equals(Value, other.Value, StringComparison.Ordinal);

    public override bool Equals(object? obj) => obj is Pincode other && Equals(other);

    public override int GetHashCode() => Value.GetHashCode(StringComparison.Ordinal);

    // Indian pincodes: 6 digits, first digit 1-9.
    [GeneratedRegex("^[1-9][0-9]{5}$", RegexOptions.CultureInvariant)]
    private static partial Regex PincodePattern();
}
