using Dekovino.Catalogue.Contracts;
using Dekovino.Partners.Domain;

namespace Dekovino.Partners.Application.Dealers;

/// <summary>A row of a client's dealer list.</summary>
public sealed record DealerSummaryDto(
    Guid Id,
    string Code,
    Guid ClientId,
    string Name,
    string Mobile,
    string? Email,
    string? ReferenceCode,
    IReadOnlyList<BrandRef> Brands,
    IReadOnlyList<string> ServicePincodes,
    PartnerStatus Status,
    DateOnly OnboardedOn,
    DateOnly? AccessValidTill,
    bool IsAccessExpired,
    DateTimeOffset? LastReminderAtUtc);

/// <summary>A dealer's detail page. <see cref="LastReminderAtUtc"/>: the last activation reminder.</summary>
public sealed record DealerDetailDto(
    Guid Id,
    string Code,
    Guid ClientId,
    string Name,
    string Mobile,
    string? Email,
    string? ReferenceCode,
    string? Address,
    string? Gst,
    IReadOnlyList<BrandRef> Brands,
    IReadOnlyList<string> ServicePincodes,
    PartnerStatus Status,
    DateOnly OnboardedOn,
    DateOnly? AccessValidTill,
    bool IsAccessExpired,
    bool HasSignIn,
    Uri? IdProofUrl,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset? LastReminderAtUtc,
    IReadOnlyList<Guid> ActiveBrandIds);

/// <summary>The dealer turns one of its assigned brands on or off ("Access &amp; brands").</summary>
public sealed record SetBrandActivationRequest(bool Active);

/// <summary>A client's dealers; <see cref="BrandId"/> keeps those assigned to one of the client's brands.</summary>
public sealed record SearchDealersQuery(Guid ClientId, string? Search, PartnerStatus? Status, int PageNumber, int PageSize, Guid? BrandId = null);

/// <summary>
/// Onboard a dealer for a client. <see cref="BrandIds"/> are the client's Catalogue
/// brands; <see cref="Password"/> (optional) creates a sign-in for <see cref="Mobile"/>.
/// </summary>
public sealed record OnboardDealerRequest(
    string Name,
    string Mobile,
    string? Email,
    string? ReferenceCode,
    string? Address,
    string? Gst,
    IReadOnlyList<Guid> BrandIds,
    IReadOnlyList<string> ServicePincodes,
    DateOnly OnboardedOn,
    DateOnly? AccessValidTill,
    string? Password,
    string? IdProofUploadKey);

public sealed record UpdateDealerRequest(
    string Name,
    string Mobile,
    string? Email,
    string? ReferenceCode,
    string? Address,
    string? Gst,
    IReadOnlyList<Guid> BrandIds,
    IReadOnlyList<string> ServicePincodes,
    DateOnly OnboardedOn,
    DateOnly? AccessValidTill,
    string? IdProofUploadKey,
    bool RemoveIdProof = false);

/// <summary>One CSV row; brands are given by name (the client's brands).</summary>
public sealed record DealerImportRow(
    string Name,
    IReadOnlyList<string> Brands,
    string Mobile,
    string? Email,
    string? ReferenceCode,
    string? Address,
    string? Gst,
    IReadOnlyList<string> ServicePincodes,
    DateOnly? OnboardedOn,
    DateOnly? AccessValidTill);

public sealed record ImportDealersRequest(IReadOnlyList<DealerImportRow> Rows);
