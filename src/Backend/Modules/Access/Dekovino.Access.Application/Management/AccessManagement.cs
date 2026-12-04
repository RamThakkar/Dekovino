using Dekovino.BuildingBlocks.Abstractions.Paging;
using FluentValidation;

namespace Dekovino.Access.Application.Management;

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

public sealed class UpdateUserAccessRequestValidator : AbstractValidator<UpdateUserAccessRequest>
{
    public UpdateUserAccessRequestValidator()
    {
        RuleFor(x => x.RoleIds).NotNull().Must(ids => ids is null || ids.Count <= 50)
            .WithMessage("At most 50 roles can be assigned.");
        RuleForEach(x => x.RoleIds).NotEmpty();

        RuleFor(x => x.Overrides).NotNull().Must(o => o is null || o.Count <= 500)
            .WithMessage("At most 500 permission overrides can be saved.");
        RuleForEach(x => x.Overrides).ChildRules(o =>
            o.RuleFor(x => x.PermissionName).NotEmpty().MaximumLength(128));
    }
}

/// <summary>
/// "Access Management": users and roles, a user's permission matrix, and saving a user's roles
/// and per-permission overrides. Only users the caller may manage are visible (own tenant unless
/// platform scope; never customer accounts); nobody changes their own access; system roles and
/// permissions the caller doesn't hold can't be granted.
/// </summary>
public interface IAccessManagement
{
    Task<PagedResult<UserSummary>> ListUsersAsync(string? search, int pageNumber, int pageSize, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<RoleSummary>> ListRolesAsync(CancellationToken cancellationToken = default);

    /// <exception cref="Dekovino.BuildingBlocks.Abstractions.Errors.NotFoundException">The user is not one the caller may manage.</exception>
    Task<UserAccessView> GetUserAccessAsync(Guid userId, CancellationToken cancellationToken = default);

    /// <summary>Replaces the user's roles and overrides and ends the user's sessions.</summary>
    /// <exception cref="Dekovino.BuildingBlocks.Abstractions.Errors.NotFoundException">The user is not one the caller may manage.</exception>
    /// <exception cref="UnauthorizedAccessException">The caller tries to change their own access.</exception>
    /// <exception cref="ValidationException">Unknown roles or permissions, or a grant the caller may not make.</exception>
    Task UpdateUserAccessAsync(Guid userId, UpdateUserAccessRequest request, CancellationToken cancellationToken = default);
}
