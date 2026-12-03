using Dekovino.BuildingBlocks.Abstractions.Paging;

namespace Dekovino.Access.Application.Accounts;

/// <summary>A sign-in account as the Access screens need it.</summary>
public sealed record UserAccount(
    Guid Id,
    string Name,
    string? Email,
    string? WhatsApp,
    string? ReferenceId,
    string? Role,
    Guid? TenantId,
    bool IsActive,
    IReadOnlySet<string> EffectivePermissions,
    DateTimeOffset CreatedAtUtc);

/// <summary>Profile fields User Management and Designer access edit.</summary>
public sealed record UserProfile(
    string Name,
    string? Email,
    string? WhatsApp,
    string? ReferenceId,
    UserRoleOption Role,
    Guid? TenantId);

public sealed record UserAccountQuery(IReadOnlyCollection<string> Roles, string? Search, int PageNumber, int PageSize);

/// <summary>
/// Sign-in accounts (implemented over ASP.NET Core Identity). Only users the
/// caller may manage are visible; permission changes follow the access grant
/// rules (no self-edits, only permissions the caller holds) and end the user's sessions.
/// </summary>
public interface IUserAccounts
{
    Task<PagedResult<UserAccount>> SearchAsync(UserAccountQuery query, CancellationToken cancellationToken = default);

    Task<UserAccount?> FindAsync(Guid userId, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<UserAccount>> FindManyAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken = default);

    Task<bool> IsEmailTakenAsync(string email, Guid? exceptUserId, CancellationToken cancellationToken = default);

    /// <summary>True when another user of <paramref name="role"/> already has this role ID.</summary>
    Task<bool> IsReferenceTakenAsync(string role, string referenceId, Guid? exceptUserId, CancellationToken cancellationToken = default);

    /// <summary>Creates the account with the role (created and given its base permissions if missing).</summary>
    Task<Guid> CreateAsync(UserProfile profile, string? password, CancellationToken cancellationToken = default);

    /// <summary>Updates profile and role (the user's other non-system roles are replaced).</summary>
    Task UpdateAsync(Guid userId, UserProfile profile, CancellationToken cancellationToken = default);

    /// <summary>
    /// Makes the user's direct grants within <paramref name="managed"/> exactly
    /// <paramref name="granted"/>; overrides outside it are left alone.
    /// </summary>
    Task SetPermissionsAsync(
        Guid userId,
        IReadOnlySet<string> managed,
        IReadOnlySet<string> granted,
        CancellationToken cancellationToken = default);

    Task SetActiveAsync(Guid userId, bool isActive, CancellationToken cancellationToken = default);

    Task DeleteAsync(Guid userId, CancellationToken cancellationToken = default);
}
