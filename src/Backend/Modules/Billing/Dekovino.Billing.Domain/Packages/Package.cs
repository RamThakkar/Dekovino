using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.Billing.Domain.Packages;

/// <summary>
/// A paid custom-design package customers buy (e.g. "Room visualization", ₹499 for
/// 30 days), platform-wide. Price is in the platform currency (<c>Billing:Currency</c>).
/// </summary>
public sealed class Package : Entity, IAggregateRoot, IAuditableEntity, ISoftDeletable
{
    public const int CodeMaxLength = 32;
    public const int NameMaxLength = 150;
    public const int DescriptionMaxLength = 500;

    private Package()
    {
        Code = string.Empty;
        Name = string.Empty;
    }

    public string Code { get; private set; }

    public string Name { get; private set; }

    public string? Description { get; private set; }

    public decimal Price { get; private set; }

    /// <summary>How long a purchase stays valid.</summary>
    public int ValidityDays { get; private set; }

    public bool IsActive { get; private set; }

    public DateTimeOffset CreatedAtUtc { get; set; }

    public string? CreatedBy { get; set; }

    public DateTimeOffset? ModifiedAtUtc { get; set; }

    public string? ModifiedBy { get; set; }

    public bool IsDeleted { get; set; }

    public DateTimeOffset? DeletedAtUtc { get; set; }

    public string? DeletedBy { get; set; }

    public static Package Create(string code, string name, string? description, decimal price, int validityDays, int maxValidityDays)
    {
        if (string.IsNullOrWhiteSpace(code) || code.Trim().Length > CodeMaxLength)
        {
            throw new DomainException("A package needs a code of up to 32 characters.", BillingErrors.Required);
        }

        var package = new Package { Id = Guid.CreateVersion7(), Code = code.Trim() };
        package.Update(name, description, price, validityDays, isActive: true, maxValidityDays);
        return package;
    }

    public void Update(string name, string? description, decimal price, int validityDays, bool isActive, int maxValidityDays)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new DomainException("Package name is required.", BillingErrors.Required);
        }

        if (name.Trim().Length > NameMaxLength || description?.Trim().Length > DescriptionMaxLength)
        {
            throw new DomainException("Name or description is too long.", BillingErrors.TooLong);
        }

        if (price <= 0)
        {
            throw new DomainException("The price must be more than 0.", BillingErrors.InvalidPrice);
        }

        if (validityDays < 1 || validityDays > maxValidityDays)
        {
            throw new DomainException($"Validity must be between 1 and {maxValidityDays} days.", BillingErrors.InvalidValidity);
        }

        Name = name.Trim();
        Description = string.IsNullOrWhiteSpace(description) ? null : description.Trim();
        Price = decimal.Round(price, 2);
        ValidityDays = validityDays;
        IsActive = isActive;
    }
}
