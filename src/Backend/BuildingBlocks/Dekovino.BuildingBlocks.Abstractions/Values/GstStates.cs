namespace Dekovino.BuildingBlocks.Abstractions.Values;

/// <summary>
/// GST state codes (the first two digits of a GSTIN), used as an invoice's place of supply.
/// Supplies within the seller's state carry CGST + SGST; supplies to another state carry IGST.
/// </summary>
public static class GstStates
{
    private static readonly Dictionary<string, string> Names = new(StringComparer.Ordinal)
    {
        ["01"] = "Jammu and Kashmir",
        ["02"] = "Himachal Pradesh",
        ["03"] = "Punjab",
        ["04"] = "Chandigarh",
        ["05"] = "Uttarakhand",
        ["06"] = "Haryana",
        ["07"] = "Delhi",
        ["08"] = "Rajasthan",
        ["09"] = "Uttar Pradesh",
        ["10"] = "Bihar",
        ["11"] = "Sikkim",
        ["12"] = "Arunachal Pradesh",
        ["13"] = "Nagaland",
        ["14"] = "Manipur",
        ["15"] = "Mizoram",
        ["16"] = "Tripura",
        ["17"] = "Meghalaya",
        ["18"] = "Assam",
        ["19"] = "West Bengal",
        ["20"] = "Jharkhand",
        ["21"] = "Odisha",
        ["22"] = "Chhattisgarh",
        ["23"] = "Madhya Pradesh",
        ["24"] = "Gujarat",
        ["26"] = "Dadra and Nagar Haveli and Daman and Diu",
        ["27"] = "Maharashtra",
        ["29"] = "Karnataka",
        ["30"] = "Goa",
        ["31"] = "Lakshadweep",
        ["32"] = "Kerala",
        ["33"] = "Tamil Nadu",
        ["34"] = "Puducherry",
        ["35"] = "Andaman and Nicobar Islands",
        ["36"] = "Telangana",
        ["37"] = "Andhra Pradesh",
        ["38"] = "Ladakh",
        ["97"] = "Other Territory",
    };

    // Pincode prefixes that differ from their postal circle's main state (longest prefix wins).
    private static readonly (string Prefix, string State)[] PincodePrefixes =
    [
        ("160", "04"), ("194", "38"), ("246", "05"), ("248", "05"), ("249", "05"), ("262", "05"), ("263", "05"),
        ("3625", "26"), ("3962", "26"), ("403", "30"), ("605", "34"), ("6825", "31"), ("737", "11"), ("744", "35"),
        ("790", "12"), ("791", "12"), ("792", "12"), ("793", "17"), ("794", "17"), ("795", "14"), ("796", "15"),
        ("797", "13"), ("798", "13"), ("799", "16"), ("814", "20"), ("815", "20"), ("816", "20"),
    ];

    private static readonly Dictionary<string, string> PincodeCircles = new(StringComparer.Ordinal)
    {
        ["11"] = "07", ["12"] = "06", ["13"] = "06", ["14"] = "03", ["15"] = "03", ["16"] = "03", ["17"] = "02",
        ["18"] = "01", ["19"] = "01", ["20"] = "09", ["21"] = "09", ["22"] = "09", ["23"] = "09", ["24"] = "09",
        ["25"] = "09", ["26"] = "09", ["27"] = "09", ["28"] = "09", ["30"] = "08", ["31"] = "08", ["32"] = "08",
        ["33"] = "08", ["34"] = "08", ["36"] = "24", ["37"] = "24", ["38"] = "24", ["39"] = "24", ["40"] = "27",
        ["41"] = "27", ["42"] = "27", ["43"] = "27", ["44"] = "27", ["45"] = "23", ["46"] = "23", ["47"] = "23",
        ["48"] = "23", ["49"] = "22", ["50"] = "36", ["51"] = "37", ["52"] = "37", ["53"] = "37", ["56"] = "29",
        ["57"] = "29", ["58"] = "29", ["59"] = "29", ["60"] = "33", ["61"] = "33", ["62"] = "33", ["63"] = "33",
        ["64"] = "33", ["67"] = "32", ["68"] = "32", ["69"] = "32", ["70"] = "19", ["71"] = "19", ["72"] = "19",
        ["73"] = "19", ["74"] = "19", ["75"] = "21", ["76"] = "21", ["77"] = "21", ["78"] = "18", ["80"] = "10",
        ["81"] = "10", ["82"] = "10", ["83"] = "20", ["84"] = "10", ["85"] = "10",
    };

    /// <summary>Every state code with its name, in code order.</summary>
    public static IReadOnlyDictionary<string, string> All => Names;

    public static bool IsValidCode(string? code) => code is not null && Names.ContainsKey(code.Trim());

    /// <summary>The state's name, or null for an unknown code.</summary>
    public static string? NameOf(string? code) => code is not null && Names.TryGetValue(code.Trim(), out var name) ? name : null;

    /// <summary>The code of a state written out (e.g. "gujarat" → 24), or null.</summary>
    public static string? CodeOf(string? stateName) =>
        string.IsNullOrWhiteSpace(stateName) ? null
            : Names.FirstOrDefault(n => string.Equals(n.Value, stateName.Trim(), StringComparison.OrdinalIgnoreCase)).Key;

    /// <summary>The state of a valid GSTIN (its first two digits).</summary>
    public static string? FromGstin(string? gstin) =>
        Gstin.IsValid(gstin) && IsValidCode(gstin!.Trim()[..2]) ? gstin.Trim()[..2] : null;

    /// <summary>
    /// A best guess of a pincode's state from its postal circle, for when the customer didn't
    /// say. Circles mostly follow states; the exceptions above cover the common ones.
    /// </summary>
    public static string? GuessFromPincode(string? pincode)
    {
        if (!Pincode.IsValid(pincode))
        {
            return null;
        }

        var digits = pincode!.Trim();
        foreach (var (prefix, state) in PincodePrefixes.OrderByDescending(p => p.Prefix.Length))
        {
            if (digits.StartsWith(prefix, StringComparison.Ordinal))
            {
                return state;
            }
        }

        return PincodeCircles.GetValueOrDefault(digits[..2]);
    }
}
