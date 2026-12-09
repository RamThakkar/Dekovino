using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.Billing.Domain.Invoices;

public enum InvoiceKind
{
    /// <summary>To a person (B2C): the customer's name and address.</summary>
    Consumer = 0,

    /// <summary>To a GST-registered business (B2B): its name, GSTIN and billing address, so it can claim the GST back.</summary>
    Business = 1,
}

/// <summary>Who issues the invoice (the platform's registered business).</summary>
public sealed record InvoiceSeller(string LegalName, string Address, string Gstin);

/// <summary>Who the invoice is made out to.</summary>
public sealed record InvoiceBuyer(string Name, string? CompanyName, string? Gstin, string? Address, string? Email, string? Mobile);

/// <summary>The one line of the invoice. <see cref="TaxRatePercent"/>: the whole GST rate (e.g. 18).</summary>
public sealed record InvoiceItem(string Description, string HsnSac, decimal Quantity, string Unit, decimal TaxRatePercent);

/// <summary>The payment the invoice is for.</summary>
public sealed record InvoicePayment(Guid PaymentId, string PaymentCode, string? Method, string Purpose, Guid RelatedId, string Reference, Guid CustomerUserId);

/// <summary>
/// A tax invoice for one paid payment, numbered in a gapless series per Indian financial year
/// (April to March), e.g. <c>DKV/26-27/000001</c>. Amounts paid include GST, so the taxable
/// value is worked back from the total; CGST + SGST within the seller's state, IGST otherwise.
/// Everything is copied in when it is issued, so later changes elsewhere don't change it.
/// </summary>
public sealed class Invoice : AuditableAggregate
{
    /// <summary>GST rule: an invoice number has at most 16 characters.</summary>
    public const int NumberMaxLength = 16;
    public const int NameMaxLength = 200;
    public const int AddressMaxLength = 500;
    public const int DescriptionMaxLength = 300;

    private Invoice()
    {
        Number = string.Empty;
        FinancialYear = string.Empty;
        PaymentCode = string.Empty;
        Purpose = string.Empty;
        Reference = string.Empty;
        SellerName = string.Empty;
        SellerAddress = string.Empty;
        SellerGstin = string.Empty;
        BuyerName = string.Empty;
        PlaceOfSupply = string.Empty;
        Description = string.Empty;
        HsnSac = string.Empty;
        Unit = string.Empty;
        Currency = string.Empty;
    }

    public string Number { get; private set; }

    /// <summary>The financial year of the series, e.g. <c>26-27</c>.</summary>
    public string FinancialYear { get; private set; }

    public int Sequence { get; private set; }

    public DateOnly InvoiceDate { get; private set; }

    public DateTimeOffset IssuedAtUtc { get; private set; }

    public InvoiceKind Kind { get; private set; }

    public Guid PaymentId { get; private set; }

    public string PaymentCode { get; private set; }

    public string? PaymentMethod { get; private set; }

    public string Purpose { get; private set; }

    public Guid RelatedId { get; private set; }

    /// <summary>What was bought, e.g. the order code.</summary>
    public string Reference { get; private set; }

    public Guid CustomerUserId { get; private set; }

    public string SellerName { get; private set; }

    public string SellerAddress { get; private set; }

    public string SellerGstin { get; private set; }

    public string BuyerName { get; private set; }

    public string? BuyerCompany { get; private set; }

    public string? BuyerGstin { get; private set; }

    public string? BuyerAddress { get; private set; }

    public string? BuyerEmail { get; private set; }

    public string? BuyerMobile { get; private set; }

    /// <summary>GST state code of the place of supply.</summary>
    public string PlaceOfSupply { get; private set; }

    public string Description { get; private set; }

    public string HsnSac { get; private set; }

    public decimal Quantity { get; private set; }

    public string Unit { get; private set; }

    public decimal TaxRatePercent { get; private set; }

    /// <summary>Discount already taken off <see cref="Total"/> (shown for information).</summary>
    public decimal Discount { get; private set; }

    public decimal TaxableValue { get; private set; }

    public decimal Cgst { get; private set; }

    public decimal Sgst { get; private set; }

    public decimal Igst { get; private set; }

    /// <summary>The amount paid, GST included.</summary>
    public decimal Total { get; private set; }

    public string Currency { get; private set; }

    public string SellerStateCode => SellerGstin[..2];

    /// <summary>Supplied to another state (IGST) rather than within the seller's (CGST + SGST).</summary>
    public bool IsInterState => !string.Equals(PlaceOfSupply, SellerStateCode, StringComparison.Ordinal);

    public decimal TaxTotal => Cgst + Sgst + Igst;

    /// <summary>The financial year (April to March) of a date, e.g. 12 Oct 2026 → <c>26-27</c>.</summary>
    public static string FinancialYearOf(DateOnly date)
    {
        var start = date.Month >= 4 ? date.Year : date.Year - 1;
        return $"{start % 100:D2}-{(start + 1) % 100:D2}";
    }

    /// <summary>The invoice number: prefix, financial year and the 6-digit sequence, e.g. <c>DKV/26-27/000001</c>.</summary>
    public static string NumberFor(string prefix, string financialYear, int sequence) =>
        $"{prefix}/{financialYear}/{sequence:D6}";

    public static Invoice Issue(
        string prefix,
        int sequence,
        DateOnly invoiceDate,
        DateTimeOffset issuedAtUtc,
        InvoiceSeller seller,
        InvoiceBuyer buyer,
        string placeOfSupply,
        InvoiceItem item,
        decimal total,
        decimal discount,
        string currency,
        InvoicePayment payment)
    {
        ArgumentNullException.ThrowIfNull(seller);
        ArgumentNullException.ThrowIfNull(buyer);
        ArgumentNullException.ThrowIfNull(item);
        ArgumentNullException.ThrowIfNull(payment);
        if (sequence < 1)
        {
            throw new DomainException("The invoice sequence starts at 1.", BillingErrors.Required);
        }

        if (total <= 0)
        {
            throw new DomainException("An invoice needs an amount more than 0.", BillingErrors.InvalidPrice);
        }

        if (item.TaxRatePercent is < 0 or > 100 || item.Quantity <= 0)
        {
            throw new DomainException("The tax rate or quantity is not valid.", BillingErrors.InvalidPrice);
        }

        var year = FinancialYearOf(invoiceDate);
        var number = NumberFor(Text(prefix, 3), year, sequence);
        if (number.Length > NumberMaxLength)
        {
            throw new DomainException($"An invoice number has at most {NumberMaxLength} characters.", BillingErrors.TooLong);
        }

        var invoice = new Invoice
        {
            Id = Guid.CreateVersion7(),
            Number = number,
            FinancialYear = year,
            Sequence = sequence,
            InvoiceDate = invoiceDate,
            IssuedAtUtc = issuedAtUtc,
            Kind = string.IsNullOrWhiteSpace(buyer.Gstin) ? InvoiceKind.Consumer : InvoiceKind.Business,
            PaymentId = payment.PaymentId,
            PaymentCode = Text(payment.PaymentCode, 32),
            PaymentMethod = Optional(payment.Method, 32),
            Purpose = Text(payment.Purpose, 32),
            RelatedId = payment.RelatedId,
            Reference = Text(payment.Reference, 64),
            CustomerUserId = payment.CustomerUserId,
            SellerName = Text(seller.LegalName, NameMaxLength),
            SellerAddress = Text(seller.Address, AddressMaxLength),
            SellerGstin = Text(seller.Gstin, 15),
            BuyerName = Text(buyer.Name, NameMaxLength),
            BuyerCompany = Optional(buyer.CompanyName, NameMaxLength),
            BuyerGstin = Optional(buyer.Gstin, 15),
            BuyerAddress = Optional(buyer.Address, AddressMaxLength),
            BuyerEmail = Optional(buyer.Email, 256),
            BuyerMobile = Optional(buyer.Mobile, 32),
            PlaceOfSupply = Text(placeOfSupply, 2),
            Description = Text(item.Description, DescriptionMaxLength),
            HsnSac = Text(item.HsnSac, 8),
            Quantity = decimal.Round(item.Quantity, 3),
            Unit = Text(item.Unit, 16),
            TaxRatePercent = decimal.Round(item.TaxRatePercent, 2),
            Discount = decimal.Round(Math.Max(discount, 0), 2),
            Total = decimal.Round(total, 2),
            Currency = Text(currency, 3),
        };
        invoice.SplitTax();
        return invoice;
    }

    /// <summary>The total includes GST: taxable = total ÷ (1 + rate); within the state the tax is halved into CGST and SGST.</summary>
    private void SplitTax()
    {
        TaxableValue = decimal.Round(Total * 100m / (100m + TaxRatePercent), 2, MidpointRounding.AwayFromZero);
        var tax = Total - TaxableValue;
        if (IsInterState)
        {
            Igst = tax;
            return;
        }

        Cgst = decimal.Round(tax / 2, 2, MidpointRounding.AwayFromZero);
        Sgst = tax - Cgst;
    }

    private static string Text(string? value, int maxLength) =>
        !string.IsNullOrWhiteSpace(value) && value.Trim().Length <= maxLength
            ? value.Trim()
            : throw new DomainException($"An invoice value is missing or longer than {maxLength} characters.", BillingErrors.Required);

    private static string? Optional(string? value, int maxLength) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim().Length <= maxLength ? value.Trim()
            : throw new DomainException($"An invoice value is longer than {maxLength} characters.", BillingErrors.TooLong);
}

/// <summary>The last invoice number used in a financial year (the series is gapless; it is only moved inside the issuing transaction).</summary>
public sealed class InvoiceCounter
{
    private InvoiceCounter()
    {
        FinancialYear = string.Empty;
    }

    public string FinancialYear { get; private set; }

    public int LastNumber { get; private set; }
}
