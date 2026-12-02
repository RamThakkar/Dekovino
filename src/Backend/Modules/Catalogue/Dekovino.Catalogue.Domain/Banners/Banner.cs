using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.Catalogue.Domain.Banners;

/// <summary>Editable details of a storefront banner.</summary>
public sealed record BannerDetails(
    string Name,
    string? Description,
    string ActionLabel,
    string? Link,
    int Sequence,
    DateOnly? ExpiresOn,
    PublicationStatus Status);

/// <summary>What the portals show: <see cref="Expired"/> is derived from the expiry date.</summary>
public enum BannerState
{
    Draft = 0,
    Published = 1,
    Expired = 2,
}

/// <summary>
/// A banner on the customer storefront (platform-wide, not per client). Shown in
/// <see cref="Sequence"/> order while Published and not past <see cref="ExpiresOn"/>.
/// The link is an internal storefront route; its allowed format is configuration.
/// </summary>
public sealed class Banner : CatalogueEntity
{
    public const int NameMaxLength = 150;
    public const int DescriptionMaxLength = 500;
    public const int ActionLabelMaxLength = 50;
    public const int LinkMaxLength = 300;

    private Banner()
    {
        Code = string.Empty;
        Name = string.Empty;
        ActionLabel = string.Empty;
        ImageKey = string.Empty;
    }

    public string Code { get; private set; }

    public string Name { get; private set; }

    public string? Description { get; private set; }

    public string ActionLabel { get; private set; }

    public string? Link { get; private set; }

    public int Sequence { get; private set; }

    public DateOnly? ExpiresOn { get; private set; }

    public PublicationStatus Status { get; private set; }

    public string ImageKey { get; private set; }

    public static Banner Create(string code, BannerDetails details, string imageKey, DateOnly today)
    {
        var banner = new Banner { Id = Guid.CreateVersion7(), Code = Text.Required(code, CodeMaxLength, "Code") };
        banner.Update(details, today);
        banner.ReplaceImage(imageKey);
        return banner;
    }

    public void Update(BannerDetails details, DateOnly today)
    {
        ArgumentNullException.ThrowIfNull(details);
        if (details.Sequence < 1)
        {
            throw new DomainException("The display order starts at 1.", CatalogueErrors.InvalidNumber);
        }

        if (details.ExpiresOn is { } expires && expires < today && expires != ExpiresOn)
        {
            throw new DomainException("The expiry date cannot be in the past.", CatalogueErrors.BannerExpiryInPast);
        }

        Name = Text.Required(details.Name, NameMaxLength, "Banner name");
        Description = Text.Optional(details.Description, DescriptionMaxLength, "Description");
        ActionLabel = Text.Required(details.ActionLabel, ActionLabelMaxLength, "Action label");
        Link = Text.Optional(details.Link, LinkMaxLength, "Link");
        Sequence = details.Sequence;
        ExpiresOn = details.ExpiresOn;
        Status = details.Status;
    }

    public BannerState State(DateOnly today) =>
        ExpiresOn is { } expires && expires < today ? BannerState.Expired
        : Status == PublicationStatus.Published ? BannerState.Published
        : BannerState.Draft;

    /// <summary>Replaces the image; returns the previous key when it changed.</summary>
    public string? ReplaceImage(string imageKey)
    {
        var previous = ImageKey;
        ImageKey = Text.Required(imageKey, FileKeyMaxLength, "Image");
        return string.IsNullOrEmpty(previous) || previous == ImageKey ? null : previous;
    }
}
