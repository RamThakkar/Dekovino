using Dekovino.Partners.Domain;

namespace Dekovino.Partners.Application.Clients;

/// <summary>A row of the "Manage clients" list.</summary>
public sealed record ClientSummaryDto(
    Guid Id,
    string Code,
    string Name,
    string? Email,
    PartnerStatus Status,
    DateOnly OnboardedOn,
    DateOnly? AccessValidTill,
    bool IsAccessExpired,
    int DealerCount);

/// <summary>A client's detail page.</summary>
public sealed record ClientDetailDto(
    Guid Id,
    string Code,
    string Name,
    string? Email,
    string? Gst,
    string? EnquiryMobile,
    string? SalesMobile,
    PartnerStatus Status,
    DateOnly OnboardedOn,
    DateOnly? AccessValidTill,
    bool IsAccessExpired,
    int DealerCount,
    bool HasSignIn,
    Uri? IdProofUrl,
    DateTimeOffset CreatedAtUtc);

public sealed record SearchClientsQuery(string? Search, PartnerStatus? Status, int PageNumber, int PageSize);

/// <summary>
/// "Onboard client". Without <see cref="AccessValidTill"/> the client starts as
/// Pending activation. <see cref="Password"/> creates a sign-in for <see cref="Email"/>;
/// <see cref="IdProofUploadKey"/> is the key from <c>POST /api/files/uploads</c>.
/// </summary>
public sealed record OnboardClientRequest(
    string Name,
    string Email,
    string? Gst,
    string? EnquiryMobile,
    string? SalesMobile,
    DateOnly OnboardedOn,
    DateOnly? AccessValidTill,
    string? Password,
    string? IdProofUploadKey);

/// <summary>"Edit details". Status changes go through renew/revoke/restore.</summary>
public sealed record UpdateClientRequest(
    string Name,
    string Email,
    string? Gst,
    string? EnquiryMobile,
    string? SalesMobile,
    DateOnly OnboardedOn,
    DateOnly? AccessValidTill,
    string? IdProofUploadKey,
    bool RemoveIdProof = false);

/// <summary>One CSV row (the portal parses the file). A missing onboarding date means today.</summary>
public sealed record ClientImportRow(
    string Name,
    string Email,
    string? Gst,
    string? EnquiryMobile,
    string? SalesMobile,
    DateOnly? OnboardedOn,
    DateOnly? AccessValidTill);

public sealed record ImportClientsRequest(IReadOnlyList<ClientImportRow> Rows);
