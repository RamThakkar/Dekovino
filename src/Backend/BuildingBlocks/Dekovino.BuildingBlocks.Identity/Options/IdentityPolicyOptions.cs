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

    /// <summary>
    /// Let Identity enforce one account per email. Off by default because dealers sign
    /// in by mobile and may have no email; the account services check email
    /// uniqueness themselves whenever an email is given.
    /// </summary>
    public bool RequireUniqueEmail { get; set; }

    /// <summary>Failed sign-ins before the account is locked.</summary>
    [Range(1, 50)]
    public int MaxFailedSignInAttempts { get; set; } = 5;

    [Range(1, 1440)]
    public int LockoutMinutes { get; set; } = 15;

    /// <summary>How long a "forgot password" link works (it also works only once).</summary>
    [Range(5, 1440)]
    public int PasswordResetMinutes { get; set; } = 30;
}
