using System.ComponentModel.DataAnnotations;

namespace Dekovino.BuildingBlocks.Identity.Options;

/// <summary>Token lifetimes + the initial Super Admin seed. Bound from "IdentityTokens".</summary>
public sealed class IdentityTokenOptions
{
    public const string SectionName = "IdentityTokens";

    [Range(1, 1440)]
    public int AccessTokenMinutes { get; set; } = 15;

    [Range(1, 365)]
    public int RefreshTokenDays { get; set; } = 7;

    /// <summary>Seed Super Admin email (created on first run if no users exist).</summary>
    public string SeedAdminEmail { get; set; } = "admin@dekovino.local";

    /// <summary>Seed Super Admin password. MUST be supplied via a secret in non-dev.</summary>
    public string? SeedAdminPassword { get; set; }
}
