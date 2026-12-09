using System.Text.RegularExpressions;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Microsoft.Extensions.Options;

namespace Dekovino.Billing.Application.Invoices;

/// <summary>Tax invoices, bound from <c>Billing:Invoices</c>: who issues them, the number series, and what each purchase is.</summary>
public sealed class InvoiceOptions
{
    public const string SectionName = "Billing:Invoices";

    /// <summary>Issue an invoice for every paid payment.</summary>
    public bool Enabled { get; set; } = true;

    /// <summary>Start of every invoice number (up to 3 letters or digits), e.g. DKV → DKV/26-27/000001.</summary>
    public string NumberPrefix { get; set; } = "DKV";

    public InvoiceSellerOptions Seller { get; set; } = new();

    /// <summary>What each payment purpose is on the invoice (e.g. <c>order</c>, <c>package</c>).</summary>
    public Dictionary<string, InvoiceItemOptions> Items { get; set; } = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>Printed under the totals.</summary>
    public List<string> Notes { get; set; } = [];

    /// <summary>Notice kind that tells the customer the invoice is ready.</summary>
    public string IssuedKind { get; set; } = "invoice-issued";
}

/// <summary>The registered business that issues the invoices.</summary>
public sealed class InvoiceSellerOptions
{
    public string LegalName { get; set; } = string.Empty;

    /// <summary>The brand customers know (printed as "Trading as …").</summary>
    public string? TradeName { get; set; }

    public string Address { get; set; } = string.Empty;

    /// <summary>Its GSTIN; the first two digits are its state.</summary>
    public string Gstin { get; set; } = string.Empty;

    /// <summary>An email or phone printed under the address.</summary>
    public string? Contact { get; set; }
}

/// <summary>One kind of purchase on an invoice.</summary>
public sealed class InvoiceItemOptions
{
    /// <summary>Used when the purchase doesn't describe itself.</summary>
    public string Description { get; set; } = string.Empty;

    /// <summary>HSN code (goods) or SAC (services), 4 to 8 digits.</summary>
    public string HsnSac { get; set; } = string.Empty;

    public string Unit { get; set; } = "Nos";

    /// <summary>The whole GST rate in percent (e.g. 18); prices include it.</summary>
    public decimal TaxRatePercent { get; set; } = 18;
}

internal sealed partial class InvoiceOptionsValidator : IValidateOptions<InvoiceOptions>
{
    private static readonly decimal[] Rates = [0, 0.25m, 1.5m, 3, 5, 12, 18, 28, 40];

    public ValidateOptionsResult Validate(string? name, InvoiceOptions options)
    {
        ArgumentNullException.ThrowIfNull(options);
        if (!options.Enabled)
        {
            return ValidateOptionsResult.Success;
        }

        var problems = new List<string>();
        if (!Prefix().IsMatch(options.NumberPrefix ?? string.Empty))
        {
            problems.Add($"{InvoiceOptions.SectionName}:NumberPrefix must be 1 to 3 capital letters or digits (invoice numbers have at most 16 characters).");
        }

        if (string.IsNullOrWhiteSpace(options.Seller.LegalName) || string.IsNullOrWhiteSpace(options.Seller.Address))
        {
            problems.Add($"{InvoiceOptions.SectionName}:Seller needs LegalName and Address.");
        }

        if (GstStates.FromGstin(options.Seller.Gstin) is null)
        {
            problems.Add($"{InvoiceOptions.SectionName}:Seller:Gstin is not a valid GSTIN.");
        }

        if (options.Items.Count == 0)
        {
            problems.Add($"{InvoiceOptions.SectionName}:Items must describe each payment purpose (e.g. order, package).");
        }

        foreach (var (purpose, item) in options.Items)
        {
            if (string.IsNullOrWhiteSpace(item.Description) || item.Description.Length > 300 || !HsnSac().IsMatch(item.HsnSac ?? string.Empty)
                || string.IsNullOrWhiteSpace(item.Unit) || item.Unit.Length > 16 || !Rates.Contains(item.TaxRatePercent))
            {
                problems.Add($"{InvoiceOptions.SectionName}:Items:{purpose} needs a Description, a 4-8 digit HsnSac, a Unit and a GST rate ({string.Join(", ", Rates)}).");
            }
        }

        return problems.Count == 0 ? ValidateOptionsResult.Success : ValidateOptionsResult.Fail(problems);
    }

    [GeneratedRegex("^[A-Z0-9]{1,3}$", RegexOptions.CultureInvariant)]
    private static partial Regex Prefix();

    [GeneratedRegex("^[0-9]{4,8}$", RegexOptions.CultureInvariant)]
    private static partial Regex HsnSac();
}
