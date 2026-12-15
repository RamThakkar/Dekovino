using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.Catalogue.Domain.Brands;

public enum BrandStatus
{
    /// <summary>Added but not yet activated by Super Admin.</summary>
    PendingActivation = 0,

    Active = 1,

    /// <summary>Access withdrawn by Super Admin; "Activate / Renew" with a new date restores it.</summary>
    Revoked = 2,
}

/// <summary>What the portals show: <see cref="Expired"/> is derived from the end date, never stored.</summary>
public enum BrandAccessState
{
    PendingActivation = 0,
    Active = 1,
    Expired = 2,
    Revoked = 3,
}

/// <summary>A product category the brand covers.</summary>
public sealed record BrandCategory(Guid CategoryId);

/// <summary>
/// A brand of one client (its tenant), in one or more categories, with its own
/// access validity. New brands start as Pending activation; "Activate / Renew"
/// sets an end date of today or later.
/// </summary>
public sealed class Brand : CatalogueEntity, ITenantOwned
{
    public const int NameMaxLength = 100;

    private readonly List<BrandCategory> _categories = [];

    private Brand()
    {
        Code = string.Empty;
        Name = string.Empty;
    }

    /// <summary>The owning client.</summary>
    public Guid TenantId { get; set; }

    public Guid ClientId => TenantId;

    public string Code { get; private set; }

    public string Name { get; private set; }

    public DateOnly OnboardedOn { get; private set; }

    public DateOnly AccessValidTill { get; private set; }

    public BrandStatus Status { get; private set; }

    /// <summary>Storage key of the public thumbnail image.</summary>
    public string? ThumbnailKey { get; private set; }

    public IReadOnlyCollection<BrandCategory> Categories => _categories;

    public static Brand Register(
        string code,
        Guid clientId,
        string name,
        IEnumerable<Guid> categoryIds,
        DateOnly onboardedOn,
        DateOnly accessValidTill)
    {
        if (clientId == Guid.Empty)
        {
            throw new DomainException("A brand must belong to a client.", CatalogueErrors.Required);
        }

        if (accessValidTill < onboardedOn)
        {
            throw new DomainException("The access validity date cannot be before the onboarding date.", CatalogueErrors.InvalidAccessPeriod);
        }

        var brand = new Brand
        {
            Id = Guid.CreateVersion7(),
            TenantId = clientId,
            Code = Text.Required(code, CodeMaxLength, "Code"),
            Name = Text.Required(name, NameMaxLength, "Brand name"),
            OnboardedOn = onboardedOn,
            AccessValidTill = accessValidTill,
            Status = BrandStatus.PendingActivation,
        };
        brand.SetCategories(categoryIds);
        return brand;
    }

    public BrandAccessState AccessState(DateOnly today) =>
        Status == BrandStatus.Revoked ? BrandAccessState.Revoked
        : Status == BrandStatus.PendingActivation ? BrandAccessState.PendingActivation
        : AccessValidTill < today ? BrandAccessState.Expired
        : BrandAccessState.Active;

    /// <summary>"Activate / Renew": a new end date of today or later makes the brand Active.</summary>
    public void Activate(DateOnly accessValidTill, DateOnly today)
    {
        if (accessValidTill < today)
        {
            throw new DomainException("The new access validity date must be today or later.", CatalogueErrors.ActivationInPast);
        }

        if (accessValidTill < OnboardedOn)
        {
            throw new DomainException("The access validity date cannot be before the onboarding date.", CatalogueErrors.InvalidAccessPeriod);
        }

        AccessValidTill = accessValidTill;
        Status = BrandStatus.Active;
    }

    /// <summary>"Revoke access": the brand leaves the storefront at once; a new Activate / Renew restores it.</summary>
    public void Revoke()
    {
        if (Status == BrandStatus.Revoked)
        {
            throw new DomainException("This brand's access is already revoked.", CatalogueErrors.BrandAlreadyRevoked);
        }

        Status = BrandStatus.Revoked;
    }

    public void SetCategories(IEnumerable<Guid> categoryIds)
    {
        ArgumentNullException.ThrowIfNull(categoryIds);
        var target = categoryIds.Where(id => id != Guid.Empty).ToHashSet();
        if (target.Count == 0)
        {
            throw new DomainException("Choose at least one product category.", CatalogueErrors.BrandNeedsCategory);
        }

        _categories.RemoveAll(c => !target.Contains(c.CategoryId));
        foreach (var id in target.Where(id => _categories.TrueForAll(c => c.CategoryId != id)))
        {
            _categories.Add(new BrandCategory(id));
        }
    }

    /// <summary>Replaces the thumbnail; returns the previous key so the caller can delete that file.</summary>
    public string? ReplaceThumbnail(string? key)
    {
        var previous = ThumbnailKey;
        ThumbnailKey = key is null ? null : Text.Required(key, FileKeyMaxLength, "Thumbnail");
        return previous;
    }
}
