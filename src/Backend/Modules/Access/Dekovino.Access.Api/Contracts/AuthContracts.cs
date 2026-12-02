namespace Dekovino.Access.Api.Contracts;

// ---- Authentication ----
/// <summary>Sign in with an email (staff, clients) or a mobile number (dealers), plus the password.</summary>
public sealed record LoginRequest(string? Email, string Password, string? Mobile = null);
public sealed record RefreshRequest(string RefreshToken);

public sealed record AuthResponse(
    string AccessToken,
    DateTimeOffset AccessTokenExpiresAtUtc,
    string RefreshToken,
    DateTimeOffset RefreshTokenExpiresAtUtc);

public sealed record CurrentUserResponse(
    Guid Id,
    string? Email,
    string? FullName,
    Guid? TenantId,
    IReadOnlyList<string> Roles,
    IReadOnlyList<string> Permissions);

// ---- Access management ----

public sealed record UserSummary(
    Guid Id,
    string? Email,
    string? FullName,
    Guid? TenantId,
    bool IsActive,
    IReadOnlyList<string> Roles);

/// <summary>A permission, annotated with how the selected user currently gets it.</summary>
public sealed record PermissionGrantView(
    string Name,
    string ModuleArea,
    bool GrantedByRole,
    bool? UserOverride); // true=granted override, false=deny override, null=no override

/// <summary>The full permission matrix for a user, grouped by module.</summary>
public sealed record UserAccessView(
    Guid UserId,
    IReadOnlyList<string> Roles,
    IReadOnlyList<PermissionGrantView> Permissions);

/// <summary>Save request from the Access Management screen: role set + per-permission overrides.</summary>
public sealed record UpdateUserAccessRequest(
    IReadOnlyList<Guid> RoleIds,
    IReadOnlyList<PermissionOverrideInput> Overrides);

public sealed record PermissionOverrideInput(string PermissionName, bool IsGranted);

public sealed record RoleSummary(Guid Id, string Name, string? ModuleArea, bool IsSystemRole);
