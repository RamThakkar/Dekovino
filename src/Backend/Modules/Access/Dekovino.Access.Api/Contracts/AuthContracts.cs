namespace Dekovino.Access.Api.Contracts;

// ---- Authentication ----
/// <summary>Sign in with an email (staff, clients) or a mobile number (dealers), plus the password.</summary>
public sealed record LoginRequest(string? Email, string Password, string? Mobile = null);
public sealed record RefreshRequest(string RefreshToken);

/// <summary>
/// Tokens after sign-in. <see cref="PasswordChangeRequired"/>: the password was set by
/// someone else (a dealer's first sign-in); call <c>POST /api/auth/change-password</c> first,
/// because this access token has no permissions.
/// </summary>
public sealed record AuthResponse(
    string AccessToken,
    DateTimeOffset AccessTokenExpiresAtUtc,
    string RefreshToken,
    DateTimeOffset RefreshTokenExpiresAtUtc,
    bool PasswordChangeRequired);

/// <summary>Replace the current password (required on a dealer's first sign-in).</summary>
public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);

public sealed record CurrentUserResponse(
    Guid Id,
    string? Email,
    string? FullName,
    Guid? TenantId,
    IReadOnlyList<string> Roles,
    IReadOnlyList<string> Permissions,
    bool PasswordChangeRequired);
