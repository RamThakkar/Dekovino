using Dekovino.Access.Application.Accounts;

namespace Dekovino.Access.Application.Users;

/// <summary>One row of the permission matrix: what the user may do in a portal module.</summary>
public sealed record ModuleAccessDto(string Key, string Label, bool View, bool Add, bool Edit);

/// <summary>A ticked matrix row in a save request. Add or Edit without View is rejected.</summary>
public sealed record ModuleAccessInput(string Key, bool View, bool Add, bool Edit);

/// <summary>A user as User Management shows it. <see cref="Modules"/> lists modules with at least View.</summary>
public sealed record UserDto(
    Guid Id,
    string Name,
    string? Role,
    UserKind? RoleKind,
    string? ReferenceId,
    string? Email,
    string? WhatsApp,
    bool IsActive,
    Guid? ClientId,
    IReadOnlyList<ModuleAccessDto> Modules,
    DateTimeOffset CreatedAtUtc,
    string UserCode = "");

public sealed record RoleChoiceDto(string Name, UserKind Kind);

/// <summary>A portal module and whether it has Add and Edit rights (some modules are view only).</summary>
public sealed record ModuleChoiceDto(string Key, string Label, bool CanAdd, bool CanEdit);

/// <summary>The form's choices: assignable roles and the portal modules of the matrix.</summary>
public sealed record UserFormOptionsDto(IReadOnlyList<RoleChoiceDto> Roles, IReadOnlyList<ModuleChoiceDto> Modules);

public sealed record SearchUsersQuery(string? Role, string? Search, int PageNumber, int PageSize);

/// <summary>"Create User". Only the Custom permission type exists, so the matrix is the user's access.</summary>
public sealed record CreateUserRequest(
    string Name,
    string Role,
    string ReferenceId,
    string Email,
    string WhatsApp,
    string Password,
    IReadOnlyList<ModuleAccessInput> Modules);

/// <summary>Edit a user. Passwords are not changed here (use the reset flow).</summary>
public sealed record UpdateUserRequest(
    string Name,
    string Role,
    string ReferenceId,
    string Email,
    string WhatsApp,
    IReadOnlyList<ModuleAccessInput> Modules);
