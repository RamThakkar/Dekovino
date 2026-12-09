using Dekovino.Billing.Contracts;
using Dekovino.Billing.Domain;
using Dekovino.Billing.Domain.Packages;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Customers.Contracts;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace Dekovino.Billing.Application.Packages;

/// <summary>A package the customer bought. <see cref="IsUsable"/>: not used yet and still valid.</summary>
public sealed record PackagePurchaseDto(
    Guid Id, Guid PackageId, string PackageName, decimal Price, string Currency, DateTimeOffset PurchasedAtUtc, DateOnly ValidUntil,
    DateTimeOffset? UsedAtUtc, bool IsUsable);

/// <summary>Buy a package; <see cref="Invoice"/>: the customer's choices for the tax invoice (optional).</summary>
public sealed record PurchasePackageRequest(TaxInvoiceDetails? Invoice = null);

/// <summary>The tax invoice choices: a listed state; with any business detail, a valid GSTIN, the name and the billing address.</summary>
public sealed class TaxInvoiceDetailsValidator : AbstractValidator<TaxInvoiceDetails>
{
    public TaxInvoiceDetailsValidator()
    {
        RuleFor(x => x.StateCode).Must(c => string.IsNullOrWhiteSpace(c) || GstStates.IsValidCode(c)).WithMessage("Choose the state from the list.");
        When(x => !string.IsNullOrWhiteSpace(x.Gstin) || !string.IsNullOrWhiteSpace(x.CompanyName) || !string.IsNullOrWhiteSpace(x.BillingAddress), () =>
        {
            RuleFor(x => x.Gstin).Must(Gstin.IsValid).WithMessage("Enter a valid 15-character GSTIN.");
            RuleFor(x => x.CompanyName).NotEmpty().WithMessage("Enter the registered business name.").MaximumLength(TaxInvoiceLimits.CompanyNameMaxLength);
            RuleFor(x => x.BillingAddress).NotEmpty().WithMessage("Enter the billing address.").MaximumLength(TaxInvoiceLimits.BillingAddressMaxLength);
        });
    }
}

public sealed class PurchasePackageRequestValidator : AbstractValidator<PurchasePackageRequest>
{
    public PurchasePackageRequestValidator() =>
        When(x => x.Invoice is not null, () => RuleFor(x => x.Invoice!).SetValidator(new TaxInvoiceDetailsValidator()));
}

internal sealed class CustomerPurchasesSpec : Specification<PackagePurchase>
{
    public CustomerPurchasesSpec(Guid customerUserId)
    {
        AddCriteria(p => p.CustomerUserId == customerUserId);
        AddOrderByDescending(p => p.PurchasedAtUtc);
        ApplyNoTracking();
    }
}

/// <summary>The oldest usable purchase of a package (used first).</summary>
internal sealed class UsablePurchaseSpec : Specification<PackagePurchase>
{
    public UsablePurchaseSpec(Guid customerUserId, Guid packageId, DateOnly today)
    {
        AddCriteria(p => p.CustomerUserId == customerUserId && p.PackageId == packageId && p.UsedAtUtc == null && p.ValidUntil >= today);
        AddOrderBy(p => p.PurchasedAtUtc);
    }
}

internal sealed class PackagesByIdSpec : Specification<Package>
{
    public PackagesByIdSpec(IReadOnlyCollection<Guid> ids)
    {
        AddCriteria(p => ids.Contains(p.Id));
        ApplyIgnoreQueryFilters(); // removed packages still name earlier purchases
        ApplyNoTracking();
    }
}

/// <summary>
/// "Buy a package" (custom design, room upload): the customer pays the package price online;
/// once paid, the purchase can be used once within the package's validity.
/// </summary>
public sealed class PackagePurchaseService : IPackageEntitlements
{
    /// <summary>Key of the package id in the payment's details.</summary>
    internal const string PackageIdDetail = "packageId";

    private readonly IRepository<Package> _packages;
    private readonly IRepository<PackagePurchase> _purchases;
    private readonly IBillingUnitOfWork _unitOfWork;
    private readonly IPayments _payments;
    private readonly ICustomerDirectory _customers;
    private readonly IClock _clock;
    private readonly IBusinessCalendar _calendar;
    private readonly BillingOptions _options;

    public PackagePurchaseService(
        IRepository<Package> packages,
        IRepository<PackagePurchase> purchases,
        IBillingUnitOfWork unitOfWork,
        IPayments payments,
        ICustomerDirectory customers,
        IClock clock,
        IBusinessCalendar calendar,
        IOptions<BillingOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _packages = packages;
        _purchases = purchases;
        _unitOfWork = unitOfWork;
        _payments = payments;
        _customers = customers;
        _clock = clock;
        _calendar = calendar;
        _options = options.Value;
    }

    /// <summary>Opens the payment for a package (an active one, at its current price).</summary>
    public async Task<PaymentSessionDto> PurchaseAsync(
        Guid customerUserId, Guid packageId, TaxInvoiceDetails? invoice = null, CancellationToken cancellationToken = default)
    {
        var package = await _packages.GetByIdAsync(packageId, cancellationToken).ConfigureAwait(false)
            ?? throw new NotFoundException($"Package {packageId} was not found.", BillingErrors.PackageNotFound);
        if (!package.IsActive)
        {
            throw new ConflictException("This package is not on sale.", BillingErrors.PackageInactive);
        }

        var customer = await _customers.FindAsync(customerUserId, cancellationToken).ConfigureAwait(false)
            ?? throw new UnauthorizedAccessException("This is only available to customer accounts.");

        // The invoice goes to the customer's default address (a design is a service: no delivery).
        var address = customer.Addresses.FirstOrDefault(a => a.IsDefault) ?? customer.Addresses.FirstOrDefault();
        var addressText = address is null ? null : string.Join(", ", new[] { address.Line, address.City, address.State, address.Pincode }.Where(v => !string.IsNullOrWhiteSpace(v)));
        invoice ??= new TaxInvoiceDetails();
        if (string.IsNullOrWhiteSpace(invoice.StateCode) && GstStates.CodeOf(address?.State) is { } state)
        {
            invoice = invoice with { StateCode = state };
        }

        // Each purchase is paid on its own: the payment is for a new purchase id.
        return await _payments.StartAsync(
            new PaymentRequest(
                _options.PackagePaymentPurpose, Guid.CreateVersion7(), $"{package.Code} {package.Name}", package.Price, customerUserId,
                customer.Name, customer.Mobile, customer.Email, new Dictionary<string, string> { [PackageIdDetail] = package.Id.ToString() },
                invoice, new InvoiceLine(package.Name, 1), addressText, address?.Pincode),
            cancellationToken).ConfigureAwait(false);
    }

    public async Task<IReadOnlyList<PackagePurchaseDto>> MineAsync(Guid customerUserId, CancellationToken cancellationToken = default)
    {
        var purchases = await _purchases.ListAsync(new CustomerPurchasesSpec(customerUserId), cancellationToken).ConfigureAwait(false);
        var names = (await _packages.ListAsync(new PackagesByIdSpec(purchases.Select(p => p.PackageId).Distinct().ToList()), cancellationToken)
            .ConfigureAwait(false)).ToDictionary(p => p.Id, p => p.Name);
        var today = _calendar.Today;
        return purchases
            .Select(p => new PackagePurchaseDto(
                p.Id, p.PackageId, names.GetValueOrDefault(p.PackageId, string.Empty), p.Price, _options.Currency, p.PurchasedAtUtc, p.ValidUntil,
                p.UsedAtUtc, p.IsUsable(today)))
            .ToList();
    }

    public async Task<Guid?> UseAsync(Guid customerUserId, Guid packageId, string usedFor, Guid relatedId, CancellationToken cancellationToken = default)
    {
        var today = _calendar.Today;
        var purchase = await _purchases.FirstOrDefaultAsync(new UsablePurchaseSpec(customerUserId, packageId, today), cancellationToken).ConfigureAwait(false);
        if (purchase is null)
        {
            return null;
        }

        purchase.Use(usedFor, relatedId, _clock.UtcNow, today);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return purchase.Id;
    }

    public async Task ReleaseAsync(Guid purchaseId, CancellationToken cancellationToken = default)
    {
        if (await _purchases.GetByIdAsync(purchaseId, cancellationToken).ConfigureAwait(false) is { } purchase)
        {
            purchase.Release();
            await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }
    }
}

/// <summary>Records a package purchase once its payment is captured (idempotent).</summary>
internal sealed class PackagePaymentTarget(
    IRepository<Package> packages,
    IRepository<PackagePurchase> purchases,
    IBillingUnitOfWork unitOfWork,
    IClock clock,
    IBusinessCalendar calendar,
    IOptions<BillingOptions> options) : IPaymentTarget
{
    public string Purpose => options.Value.PackagePaymentPurpose;

    public async Task OnPaidAsync(PaidPayment payment, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(payment);
        if (await purchases.ExistsAsync(payment.RelatedId, cancellationToken).ConfigureAwait(false))
        {
            return;
        }

        var packageId = Guid.Parse(payment.Details[PackagePurchaseService.PackageIdDetail]);
        var package = (await packages.ListAsync(new PackagesByIdSpec([packageId]), cancellationToken).ConfigureAwait(false)).FirstOrDefault()
            ?? throw new InvalidOperationException($"Package {packageId} of payment {payment.Code} no longer exists.");
        await purchases.AddAsync(
            PackagePurchase.Record(payment.RelatedId, package.Id, payment.CustomerUserId, payment.PaymentId, payment.Amount, package.ValidityDays,
                clock.UtcNow, calendar.Today),
            cancellationToken).ConfigureAwait(false);
        await unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
    }
}
