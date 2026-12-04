using System.ComponentModel.DataAnnotations;

namespace Dekovino.BuildingBlocks.Identity.Options;

/// <summary>
/// Password and lockout policy for every sign-in account, bound from
/// <c>IdentityPolicy</c>. Changing it needs a restart, not a release.
/// </summary>
public sealed class IdentityPolicyOptions
{
    public const string SectionName = "IdentityPolicy";

    [Range(8, 128)]
    public int PasswordMinLength { get; set; } = 12;

    public bool PasswordRequireSymbol { get; set; } = true;

    public bool PasswordRequireDigit { get; set; } = true;

    public bool PasswordRequireUppercase { get; set; } = true;

    public bool PasswordRequireLowercase { get; set; } = true;

    /// <summary>Failed sign-ins before the account is locked.</summary>
    [Range(1, 50)]
    public int MaxFailedSignInAttempts { get; set; } = 5;

    [Range(1, 1440)]
    public int LockoutMinutes { get; set; } = 15;
}
