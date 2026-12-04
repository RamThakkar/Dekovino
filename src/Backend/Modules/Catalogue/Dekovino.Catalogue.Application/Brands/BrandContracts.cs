using Dekovino.Catalogue.Application.Categories;
using Dekovino.Catalogue.Domain.Brands;

namespace Dekovino.Catalogue.Application.Brands;

/// <summary>A brand in "Brand Management" (a client's brand list).</summary>
public sealed record BrandDto(
    Guid Id,
    string Code,
    Guid ClientId,
    string Name,
    IReadOnlyList<CategoryDto> Categories,
    DateOnly OnboardedOn,
    DateOnly AccessValidTill,
    BrandAccessState Status,
    Uri? ThumbnailUrl,
    int ProductCount);

public sealed record SearchBrandsQuery(Guid ClientId, string? Search, int PageNumber, int PageSize);

/// <summary>"Add new brand". <see cref="ThumbnailUploadKey"/> comes from <c>POST /api/files/uploads</c>.</summary>
public sealed record RegisterBrandRequest(
    string Name,
    IReadOnlyList<Guid> CategoryIds,
    DateOnly OnboardedOn,
    DateOnly AccessValidTill,
    string? ThumbnailUploadKey);

/// <summary>"Activate / Renew": the new last day of access (today or later).</summary>
public sealed record ActivateBrandRequest(DateOnly AccessValidTill);
