using Dekovino.Catalogue.Domain;
using Dekovino.Catalogue.Domain.Banners;

namespace Dekovino.Catalogue.Application.Banners;

public sealed record BannerDto(
    Guid Id,
    string Code,
    string Name,
    string? Description,
    string ActionLabel,
    string? Link,
    int Sequence,
    DateOnly? ExpiresOn,
    BannerState Status,
    Uri ImageUrl,
    DateTimeOffset UpdatedAtUtc);

public sealed record SearchBannersQuery(string? Search, BannerState? Status, int PageNumber, int PageSize);

/// <summary>
/// Create or edit a banner. <see cref="ImageUploadKey"/> (purpose <c>banner-image</c>)
/// is required on create. An empty <see cref="ActionLabel"/> uses <c>Catalogue:DefaultBannerAction</c>.
/// </summary>
public sealed record SaveBannerRequest(
    string Name,
    string? Description,
    string? ActionLabel,
    string? Link,
    int Sequence,
    DateOnly? ExpiresOn,
    PublicationStatus Status,
    string? ImageUploadKey);
