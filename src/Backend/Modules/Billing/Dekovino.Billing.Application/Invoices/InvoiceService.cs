using System.Globalization;
using System.Text;
using Dekovino.Billing.Application.Invoices.Pdf;
using Dekovino.Billing.Domain;
using Dekovino.Billing.Domain.Invoices;
using Dekovino.Billing.Domain.Payments;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Storage;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Notifications.Contracts;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.Billing.Application.Invoices;

/// <summary>A tax invoice as listed. <see cref="PlaceOfSupply"/> is the GST state code; <see cref="PlaceOfSupplyName"/> its name.</summary>
public sealed record InvoiceDto(
    Guid Id,
    string Number,
    DateOnly InvoiceDate,
    InvoiceKind Kind,
    string Purpose,
    Guid RelatedId,
    string Reference,
    string PaymentCode,
    string BuyerName,
    string? BuyerCompany,
    string? BuyerGstin,
    string PlaceOfSupply,
    string PlaceOfSupplyName,
    decimal TaxableValue,
    decimal Cgst,
    decimal Sgst,
    decimal Igst,
    decimal Total,
    string Currency,
    DateTimeOffset IssuedAtUtc);

/// <summary>What the customer used last time, to fill in the invoice choices: the state, and the business of the last GST invoice.</summary>
public sealed record InvoicePreferencesDto(string? StateCode, string? CompanyName, string? Gstin, string? BillingAddress);

/// <summary>A file to download.</summary>
public sealed record InvoiceFile(byte[] Content, string ContentType, string FileName);

public sealed record SearchInvoicesQuery(string? Search, InvoiceKind? Kind, string? Month, int PageNumber, int PageSize, IReadOnlyCollection<Guid>? RelatedIds = null);

/// <summary>Moves the invoice number series of a financial year (inside the caller's transaction, so it stays gapless).</summary>
public interface IInvoiceNumbers
{
    Task<int> NextAsync(string financialYear, CancellationToken cancellationToken = default);
}

internal sealed class InvoiceForPaymentSpec : Specification<Invoice>
{
    public InvoiceForPaymentSpec(Guid paymentId) => AddCriteria(i => i.PaymentId == paymentId);
}

internal sealed class InvoiceForRelatedSpec : Specification<Invoice>
{
    public InvoiceForRelatedSpec(string purpose, Guid relatedId) => AddCriteria(i => i.Purpose == purpose && i.RelatedId == relatedId);
}

internal sealed class CustomerInvoiceSpec : Specification<Invoice>
{
    public CustomerInvoiceSpec(Guid customerUserId, Guid id)
    {
        AddCriteria(i => i.Id == id && i.CustomerUserId == customerUserId);
        ApplyNoTracking();
    }
}

internal sealed class CustomerInvoicesSpec : Specification<Invoice>
{
    public CustomerInvoicesSpec(Guid customerUserId, Guid? relatedId, int pageNumber, int pageSize)
    {
        AddCriteria(i => i.CustomerUserId == customerUserId);
        if (relatedId is { } related)
        {
            AddCriteria(i => i.RelatedId == related);
        }

        AddOrderByDescending(i => i.IssuedAtUtc);
        AddOrderBy(i => i.Id);
        ApplyNoTracking();
        ApplyPaging(pageNumber, pageSize);
    }
}

internal sealed class LastInvoiceSpec : Specification<Invoice>
{
    public LastInvoiceSpec(Guid customerUserId, InvoiceKind? kind)
    {
        AddCriteria(i => i.CustomerUserId == customerUserId);
        if (kind is { } k)
        {
            AddCriteria(i => i.Kind == k);
        }

        AddOrderByDescending(i => i.IssuedAtUtc);
        ApplyNoTracking();
    }
}

internal sealed class CustomerPaidPaymentsSpec : Specification<Payment>
{
    public CustomerPaidPaymentsSpec(Guid customerUserId, Guid relatedId) =>
        AddCriteria(p => p.CustomerUserId == customerUserId && p.RelatedId == relatedId && p.Status == PaymentStatus.Paid);
}

internal sealed class SearchInvoicesSpec : Specification<Invoice>
{
    public SearchInvoicesSpec(string? search, InvoiceKind? kind, DateOnly? from, DateOnly? to, int pageNumber, int pageSize, IReadOnlyCollection<Guid>? relatedIds = null)
    {
        if (relatedIds is not null)
        {
            // The invoices of these orders or purchases (the Payments table asks for its page of orders at once).
            var related = relatedIds.ToList();
            AddCriteria(i => related.Contains(i.RelatedId));
        }

        if (kind is { } k)
        {
            AddCriteria(i => i.Kind == k);
        }

        if (from is { } start && to is { } end)
        {
            AddCriteria(i => i.InvoiceDate >= start && i.InvoiceDate < end);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            // Text columns are citext, so this is case-insensitive.
            var term = search.Trim();
            AddCriteria(i => i.Number.Contains(term) || i.PaymentCode.Contains(term) || i.Reference.Contains(term) || i.BuyerName.Contains(term)
                || (i.BuyerCompany != null && i.BuyerCompany.Contains(term)) || (i.BuyerGstin != null && i.BuyerGstin.Contains(term)));
        }

        AddOrderByDescending(i => i.IssuedAtUtc);
        AddOrderBy(i => i.Id);
        ApplyNoTracking();
        ApplyPaging(pageNumber, pageSize);
    }
}

internal sealed class InvoicesInPeriodSpec : Specification<Invoice>
{
    public InvoicesInPeriodSpec(DateOnly from, DateOnly to)
    {
        AddCriteria(i => i.InvoiceDate >= from && i.InvoiceDate < to);
        AddOrderBy(i => i.FinancialYear);
        AddOrderBy(i => i.Sequence);
        ApplyNoTracking();
    }
}

/// <summary>
/// Tax invoices: one per paid payment (orders and packages), issued by the platform's
/// registered business (<c>Billing:Invoices:Seller</c>). The PDF is drawn from the stored
/// invoice whenever it is downloaded, so it always matches what was issued. The customer
/// is told by email once it is ready.
/// </summary>
public sealed partial class InvoiceService
{
    private readonly IRepository<Invoice> _invoices;
    private readonly IRepository<Payment> _payments;
    private readonly IBillingUnitOfWork _unitOfWork;
    private readonly IInvoiceNumbers _numbers;
    private readonly INotificationLog _notices;
    private readonly IClock _clock;
    private readonly IBusinessCalendar _calendar;
    private readonly ILogger<InvoiceService> _logger;
    private readonly InvoiceOptions _options;
    private readonly IFileStorageService? _storage;

    public InvoiceService(
        IRepository<Invoice> invoices,
        IRepository<Payment> payments,
        IBillingUnitOfWork unitOfWork,
        IInvoiceNumbers numbers,
        INotificationLog notices,
        IClock clock,
        IBusinessCalendar calendar,
        ILogger<InvoiceService> logger,
        IOptions<InvoiceOptions> options,
        IFileStorageService? storage = null)
    {
        ArgumentNullException.ThrowIfNull(options);
        _storage = storage;
        _invoices = invoices;
        _payments = payments;
        _unitOfWork = unitOfWork;
        _numbers = numbers;
        _notices = notices;
        _clock = clock;
        _calendar = calendar;
        _logger = logger;
        _options = options.Value;
    }

    /// <summary>
    /// Issues the invoice of a paid payment unless it has one. Never throws: the payment is
    /// already captured, so a failure is logged and tried again the next time (another
    /// verification or webhook, or the customer opening the order).
    /// </summary>
    public async Task EnsureIssuedAsync(Payment payment, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(payment);
        if (!_options.Enabled || payment.Status != PaymentStatus.Paid)
        {
            return;
        }

        Invoice? pending = null;
        Invoice invoice;
        try
        {
            // One invoice per payment, and one per order or purchase (never two for the same thing).
            if (await _invoices.AnyAsync(new InvoiceForPaymentSpec(payment.Id), cancellationToken).ConfigureAwait(false)
                || await _invoices.AnyAsync(new InvoiceForRelatedSpec(payment.Purpose, payment.RelatedId), cancellationToken).ConfigureAwait(false))
            {
                return;
            }

            var item = _options.Items.GetValueOrDefault(payment.Purpose)
                ?? throw new InvalidOperationException($"{InvoiceOptions.SectionName}:Items has no entry for '{payment.Purpose}'.");
            var date = _calendar.Today;
            var year = Invoice.FinancialYearOf(date);
            invoice = await _unitOfWork.ExecuteInTransactionAsync(async ct =>
            {
                if (pending is not null)
                {
                    _invoices.Remove(pending); // a retried attempt starts again
                }

                var sequence = await _numbers.NextAsync(year, ct).ConfigureAwait(false);
                var created = Build(payment, item, sequence, date);
                pending = created;
                await _invoices.AddAsync(created, ct).ConfigureAwait(false);
                return created;
            }, cancellationToken).ConfigureAwait(false);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            if (pending is not null)
            {
                _invoices.Remove(pending); // not saved: don't let a later save try it again
            }

            LogIssueFailed(_logger, ex, payment.Code);
            return;
        }

        LogIssued(_logger, invoice.Number, payment.Code, invoice.Total);
        try
        {
            await _notices.LogAsync(
                new NoticeEntry(_options.IssuedKind, invoice.Number, invoice.BuyerName, invoice.Purpose, invoice.RelatedId, null,
                    $"{invoice.Currency} {invoice.Total.ToString("0.00", CultureInfo.InvariantCulture)} for {invoice.Reference}.",
                    new NoticeContact(invoice.BuyerEmail, invoice.BuyerMobile, invoice.CustomerUserId),
                    await StoreEmailCopyAsync(invoice, cancellationToken).ConfigureAwait(false)),
                cancellationToken).ConfigureAwait(false);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LogNoticeFailed(_logger, ex, invoice.Number);
        }
    }

    /// <summary>
    /// The PDF the invoice email carries: made now, kept in private storage until the email is sent. Never throws: without
    /// a copy the email still goes (with its Download button).
    /// </summary>
    private async Task<NoticeAttachment?> StoreEmailCopyAsync(Invoice invoice, CancellationToken cancellationToken)
    {
        if (_storage is null || string.IsNullOrWhiteSpace(invoice.BuyerEmail))
        {
            return null;
        }

        try
        {
            var name = $"{invoice.Number.Replace('/', '-')}.pdf";
            using var pdf = new MemoryStream(InvoicePdf.Render(ToSheet(invoice)));
            var stored = await _storage.UploadAsync(InvoiceEmailPurpose, pdf, name, "application/pdf", cancellationToken).ConfigureAwait(false);
            return new NoticeAttachment(stored.Key, name);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LogAttachmentFailed(_logger, ex, invoice.Number);
            return null;
        }
    }

    /// <summary>The storage purpose (upload policy) for the invoice copies kept for emails.</summary>
    public const string InvoiceEmailPurpose = "invoice-email";

    /// <summary>
    /// The customer's invoices, newest first; <paramref name="relatedId"/>: just those of one
    /// order or package purchase (issued now if its payment is paid but the invoice is missing).
    /// </summary>
    public async Task<PagedResult<InvoiceDto>> MineAsync(Guid customerUserId, Guid? relatedId, int pageNumber, int pageSize, CancellationToken cancellationToken = default)
    {
        if (relatedId is { } related && !await _invoices.AnyAsync(new CustomerInvoicesSpec(customerUserId, related, 1, 1), cancellationToken).ConfigureAwait(false))
        {
            foreach (var payment in await _payments.ListAsync(new CustomerPaidPaymentsSpec(customerUserId, related), cancellationToken).ConfigureAwait(false))
            {
                await EnsureIssuedAsync(payment, cancellationToken).ConfigureAwait(false);
            }
        }

        var page = await _invoices.PageAsync(new CustomerInvoicesSpec(customerUserId, relatedId, pageNumber, pageSize), pageNumber, pageSize, cancellationToken)
            .ConfigureAwait(false);
        return new PagedResult<InvoiceDto>(page.Items.Select(ToDto).ToList(), page.TotalCount, page.PageNumber, page.PageSize);
    }

    public async Task<InvoicePreferencesDto> PreferencesAsync(Guid customerUserId, CancellationToken cancellationToken = default)
    {
        var last = await _invoices.FirstOrDefaultAsync(new LastInvoiceSpec(customerUserId, null), cancellationToken).ConfigureAwait(false);
        var business = await _invoices.FirstOrDefaultAsync(new LastInvoiceSpec(customerUserId, InvoiceKind.Business), cancellationToken).ConfigureAwait(false);
        return new InvoicePreferencesDto(last?.PlaceOfSupply, business?.BuyerCompany, business?.BuyerGstin, business?.BuyerAddress);
    }

    /// <summary>"Invoices" on Payments &amp; subscriptions (Super Admin): search, type and month (<c>yyyy-MM</c>).</summary>
    public async Task<PagedResult<InvoiceDto>> SearchAsync(SearchInvoicesQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        DateOnly? from = null, to = null;
        if (!string.IsNullOrWhiteSpace(query.Month))
        {
            (from, to) = MonthRange(query.Month);
        }

        var page = await _invoices.PageAsync(
            new SearchInvoicesSpec(query.Search, query.Kind, from, to, query.PageNumber, query.PageSize, query.RelatedIds), query.PageNumber, query.PageSize, cancellationToken)
            .ConfigureAwait(false);
        return new PagedResult<InvoiceDto>(page.Items.Select(ToDto).ToList(), page.TotalCount, page.PageNumber, page.PageSize);
    }

    /// <summary>The invoice as a PDF; for a customer (<paramref name="customerUserId"/>) only their own.</summary>
    public async Task<InvoiceFile> PdfAsync(Guid id, Guid? customerUserId, CancellationToken cancellationToken = default)
    {
        var invoice = customerUserId is { } customer
            ? await _invoices.FirstOrDefaultAsync(new CustomerInvoiceSpec(customer, id), cancellationToken).ConfigureAwait(false)
            : await _invoices.GetByIdAsync(id, cancellationToken).ConfigureAwait(false);
        if (invoice is null)
        {
            throw new NotFoundException($"Invoice {id} was not found.", BillingErrors.InvoiceNotFound);
        }

        return new InvoiceFile(InvoicePdf.Render(ToSheet(invoice)), "application/pdf", $"{invoice.Number.Replace('/', '-')}.pdf");
    }

    /// <summary>One month's invoices (<c>yyyy-MM</c>, default this month) as CSV for the accountant (GSTR-1).</summary>
    public async Task<InvoiceFile> ExportAsync(string? month, CancellationToken cancellationToken = default)
    {
        var chosen = string.IsNullOrWhiteSpace(month) ? _calendar.Today.ToString("yyyy-MM", CultureInfo.InvariantCulture) : month.Trim();
        var (from, to) = MonthRange(chosen);
        var invoices = await _invoices.ListAsync(new InvoicesInPeriodSpec(from, to), cancellationToken).ConfigureAwait(false);
        var csv = new StringBuilder();
        csv.Append("Invoice number,Invoice date,Type,Buyer,Buyer GSTIN,Place of supply,HSN/SAC,Description,Quantity,Unit,Taxable value,GST rate %,CGST,SGST,IGST,Invoice total,Payment,Reference\r\n");
        foreach (var i in invoices)
        {
            string[] cells =
            [
                Cell(i.Number), i.InvoiceDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), i.Kind == InvoiceKind.Business ? "B2B" : "B2C",
                Cell(i.BuyerCompany ?? i.BuyerName), Cell(i.BuyerGstin), Cell($"{i.PlaceOfSupply}-{GstStates.NameOf(i.PlaceOfSupply)}"), Cell(i.HsnSac),
                Cell(i.Description), Amount(i.Quantity, "0.###"), Cell(i.Unit), Amount(i.TaxableValue), Amount(i.TaxRatePercent, "0.##"), Amount(i.Cgst),
                Amount(i.Sgst), Amount(i.Igst), Amount(i.Total), Cell(i.PaymentCode), Cell(i.Reference),
            ];
            csv.Append(string.Join(',', cells)).Append("\r\n");
        }

        // With a byte order mark, so Excel reads it as UTF-8.
        var content = Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(csv.ToString())).ToArray();
        return new InvoiceFile(content, "text/csv", $"invoices-{chosen}.csv");
    }

    private Invoice Build(Payment payment, InvoiceItemOptions item, int sequence, DateOnly date)
    {
        var input = payment.Invoice;
        var seller = _options.Seller;
        var sellerGstin = Gstin.Normalize(seller.Gstin);
        var gstin = Gstin.IsValid(input?.Gstin) ? Gstin.Normalize(input!.Gstin!) : null;
        var person = Cut(input?.BuyerName, Invoice.NameMaxLength) ?? "Customer";
        var buyer = gstin is null
            ? new InvoiceBuyer(person, null, null, Cut(input?.BuyerAddress, Invoice.AddressMaxLength), input?.BuyerEmail, input?.BuyerMobile)
            : new InvoiceBuyer(person, Cut(input!.CompanyName, Invoice.NameMaxLength) ?? person, gstin,
                Cut(input.BillingAddress ?? input.BuyerAddress, Invoice.AddressMaxLength), input.BuyerEmail, input.BuyerMobile);

        // Place of supply: the state the customer chose, else the business's state, else a guess from the
        // pincode, else (nothing known) the seller's state, as the GST rules say for an unknown address.
        var place = GstStates.IsValidCode(input?.StateCode) ? input!.StateCode!.Trim()
            : GstStates.FromGstin(gstin) ?? GstStates.GuessFromPincode(input?.BuyerPincode) ?? sellerGstin[..2];
        var quantity = input is { Quantity: > 0 } ? input.Quantity : 1;
        var description = Cut(input?.Description, Invoice.DescriptionMaxLength) ?? item.Description;
        return Invoice.Issue(
            _options.NumberPrefix, sequence, date, _clock.UtcNow, new InvoiceSeller(seller.LegalName, seller.Address, sellerGstin), buyer, place,
            new InvoiceItem(description, item.HsnSac, quantity, item.Unit, item.TaxRatePercent), payment.Amount, input?.Discount ?? 0, payment.Currency,
            new InvoicePayment(payment.Id, payment.Code, payment.Method, payment.Purpose, payment.RelatedId, payment.Reference, payment.CustomerUserId));
    }

    private InvoiceSheet ToSheet(Invoice i) => new(
        i.Number, i.InvoiceDate, i.Kind == InvoiceKind.Business, i.SellerName, _options.Seller.TradeName, i.SellerAddress, i.SellerGstin,
        State(i.SellerStateCode), _options.Seller.Contact, i.BuyerName, i.BuyerCompany, i.BuyerGstin, i.BuyerAddress,
        string.Join(" - ", new[] { i.BuyerEmail, i.BuyerMobile }.Where(v => !string.IsNullOrWhiteSpace(v))), State(i.PlaceOfSupply), i.Reference,
        i.PaymentCode, i.PaymentMethod, i.Description, i.HsnSac, i.Quantity, i.Unit, i.TaxRatePercent, i.Discount, i.TaxableValue, i.Cgst, i.Sgst,
        i.Igst, i.Total, i.IsInterState, i.Currency, _options.Notes);

    private static InvoiceDto ToDto(Invoice i) => new(
        i.Id, i.Number, i.InvoiceDate, i.Kind, i.Purpose, i.RelatedId, i.Reference, i.PaymentCode, i.BuyerName, i.BuyerCompany, i.BuyerGstin,
        i.PlaceOfSupply, GstStates.NameOf(i.PlaceOfSupply) ?? i.PlaceOfSupply, i.TaxableValue, i.Cgst, i.Sgst, i.Igst, i.Total, i.Currency, i.IssuedAtUtc);

    private static string State(string code) => $"{GstStates.NameOf(code) ?? "State"} ({code})";

    private static (DateOnly From, DateOnly To) MonthRange(string month)
    {
        if (!DateOnly.TryParseExact(month.Trim() + "-01", "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var first))
        {
            throw new BadRequestException("Choose the month as yyyy-MM, e.g. 2026-10.", BillingErrors.InvalidMonth);
        }

        return (first, first.AddMonths(1));
    }

    private static string? Cut(string? value, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        var trimmed = value.Trim();
        return trimmed.Length <= maxLength ? trimmed : trimmed[..maxLength].TrimEnd();
    }

    /// <summary>A quoted CSV text cell; a leading = + - @ is neutralised so spreadsheets don't run it as a formula.</summary>
    private static string Cell(string? value)
    {
        var text = value ?? string.Empty;
        if (text.Length > 0 && text[0] is '=' or '+' or '-' or '@')
        {
            text = "'" + text;
        }

        return "\"" + text.Replace("\"", "\"\"", StringComparison.Ordinal) + "\"";
    }

    private static string Amount(decimal value, string format = "0.00") => value.ToString(format, CultureInfo.InvariantCulture);

    [LoggerMessage(EventId = 4020, Level = LogLevel.Information, Message = "Invoice {Number} issued for payment {PaymentCode}: {Total}.")]
    private static partial void LogIssued(ILogger logger, string number, string paymentCode, decimal total);

    [LoggerMessage(EventId = 4021, Level = LogLevel.Error, Message = "The invoice for payment {PaymentCode} could not be issued; it will be tried again.")]
    private static partial void LogIssueFailed(ILogger logger, Exception exception, string paymentCode);

    [LoggerMessage(EventId = 4022, Level = LogLevel.Warning, Message = "Invoice {Number} was issued but the customer could not be told.")]
    private static partial void LogNoticeFailed(ILogger logger, Exception exception, string number);

    [LoggerMessage(EventId = 4023, Level = LogLevel.Warning, Message = "Invoice {Number}: its PDF copy for the email could not be stored; the email goes without it.")]
    private static partial void LogAttachmentFailed(ILogger logger, Exception exception, string number);
}
