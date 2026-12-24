using Dekovino.Catalogue.Application.Categories;
using Dekovino.Catalogue.Contracts;

namespace Dekovino.Catalogue.Application.ECatalogues;

/// <summary>
/// An uploaded catalogue PDF. <see cref="DownloadUrl"/> saves the file under its name.
/// <see cref="ProductCount"/> is the "Designs" column of Brand Management's catalog table.
/// </summary>
public sealed record ECatalogueDto(
    Guid Id,
    string Code,
    Guid ClientId,
    string Name,
    CategoryDto? Category,
    BrandRef? Brand,
    long SizeBytes,
    int ProductCount,
    Uri DownloadUrl,
    DateTimeOffset UploadedAtUtc);

public sealed record SearchECataloguesQuery(Guid ClientId, Guid? CategoryId, Guid? BrandId, string? Search, int PageNumber, int PageSize);

/// <summary>"Upload e-catalogue" lists every uploaded catalogue, optionally for one client (the design shows them all below the form).</summary>
public sealed record SearchAllECataloguesQuery(Guid? ClientId, string? Search, int PageNumber, int PageSize);

/// <summary>"Upload e-catalogue": the PDF's upload key (purpose <c>e-catalogue</c>); the name defaults to the file name.</summary>
public sealed record UploadECatalogueRequest(Guid CategoryId, Guid BrandId, string UploadKey, string? Name);
