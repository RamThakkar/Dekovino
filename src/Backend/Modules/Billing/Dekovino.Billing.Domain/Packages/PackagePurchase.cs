using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.Billing.Domain.Packages;

/// <summary>
/// A package a customer paid for (e.g. "Professional custom design"): usable once, until
/// <see cref="ValidUntil"/> (purchase date plus the package's validity days).
/// </summary>
public sealed class PackagePurchase : Entity, IAggregateRoot, IAuditableEntity
{
    public const int UsedForMaxLength = 32;

    private PackagePurchase()
    {
    }

    public Guid PackageId { get; private set; }

    public Guid CustomerUserId { get; private set; }

    public Guid PaymentId { get; private set; }

    public decimal Price { get; private set; }

    public DateTimeOffset PurchasedAtUtc { get; private set; }

    public DateOnly ValidUntil { get; private set; }

    public DateTimeOffset? UsedAtUtc { get; private set; }

    /// <summary>What it was used for (e.g. <c>design-request</c>) and its id.</summary>
    public string? UsedFor { get; private set; }

    public Guid? UsedForId { get; private set; }

    public DateTimeOffset CreatedAtUtc { get; set; }

    public string? CreatedBy { get; set; }

    public DateTimeOffset? ModifiedAtUtc { get; set; }

    public string? ModifiedBy { get; set; }

    /// <summary>Records the purchase under the id it was paid for (so recording it twice is noticed).</summary>
    public static PackagePurchase Record(
        Guid id, Guid packageId, Guid customerUserId, Guid paymentId, decimal price, int validityDays, DateTimeOffset now, DateOnly today) =>
        new()
        {
            Id = id,
            PackageId = packageId,
            CustomerUserId = customerUserId,
            PaymentId = paymentId,
            Price = decimal.Round(price, 2),
            PurchasedAtUtc = now,
            ValidUntil = today.AddDays(Math.Max(validityDays, 1)),
        };

    public bool IsUsable(DateOnly today) => UsedAtUtc is null && ValidUntil >= today;

    public void Use(string usedFor, Guid usedForId, DateTimeOffset now, DateOnly today)
    {
        if (!IsUsable(today))
        {
            throw new DomainException("This package was already used or has expired.", BillingErrors.InvalidValidity);
        }

        UsedFor = string.IsNullOrWhiteSpace(usedFor) || usedFor.Length > UsedForMaxLength
            ? throw new DomainException("Say what the package is used for.", BillingErrors.Required)
            : usedFor;
        UsedForId = usedForId;
        UsedAtUtc = now;
    }

    public void Release()
    {
        UsedAtUtc = null;
        UsedFor = null;
        UsedForId = null;
    }
}
