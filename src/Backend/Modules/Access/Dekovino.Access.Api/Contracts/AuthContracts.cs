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

/// <summary>Ask for a reset link by email. <see cref="AppUrl"/> is the address of the app the person is on; the link is sent only if its origin is an allowed one.</summary>
public sealed record ForgotPasswordRequest(string Email, string AppUrl);

/// <summary>Choose a new password with the token from the reset link.</summary>
public sealed record ResetPasswordRequest(string Email, string Token, string NewPassword);

public sealed record CurrentUserResponse(
    Guid Id,
    string? Email,
    string? FullName,
    Guid? TenantId,
    IReadOnlyList<string> Roles,
    IReadOnlyList<string> Permissions,
    bool PasswordChangeRequired);
