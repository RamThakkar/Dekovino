namespace Dekovino.Serviceability.Application.Pincodes.Contracts;

/// <summary>Read model for a serviceable pincode (projected directly in SQL).</summary>
public sealed record ServiceablePincodeDto(
    Guid Id,
    string Code,
    string Region,
    bool IsServiceable,
    DateTimeOffset CreatedAtUtc);

/// <summary>Request to register a new serviceable pincode.</summary>
public sealed record RegisterPincodeRequest(string Code, string Region, bool IsServiceable);

/// <summary>Query parameters for listing/searching serviceable pincodes.</summary>
public sealed record SearchPincodesQuery(
    string? Region,
    bool? IsServiceableOnly,
    string? Search,
    int PageNumber = 1,
    int PageSize = 20);
