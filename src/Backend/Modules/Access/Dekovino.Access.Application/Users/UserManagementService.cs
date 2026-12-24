using Dekovino.Access.Application.Accounts;
using Dekovino.Access.Domain;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;

namespace Dekovino.Access.Application.Users;

/// <summary>
/// "User Management": internal and partner users with a role, role ID and a
/// View/Add/Edit matrix over the portal modules. The matrix is stored as the
/// user's own permission grants, so every API endpoint enforces it.
/// </summary>
public sealed class UserManagementService
{
    private readonly IUserAccounts _accounts;
    private readonly AccountRules _rules;

    public UserManagementService(IUserAccounts accounts, AccountRules rules)
    {
        _accounts = accounts;
        _rules = rules;
    }

    private AccessOptions Options => _rules.Options;

    public UserFormOptionsDto FormOptions() => new(
        Options.UserRoles.Select(r => new RoleChoiceDto(r.Name, r.Kind)).ToList(),
        Options.PortalModules.Select(m => new ModuleChoiceDto(m.Key, m.Label, m.Add.Length > 0, m.Edit.Length > 0)).ToList());

    public async Task<PagedResult<UserDto>> SearchAsync(SearchUsersQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        List<string> roles = string.IsNullOrWhiteSpace(query.Role)
            ? Options.UserRoles.Select(r => r.Name).ToList()
            : [Options.FindRole(query.Role)?.Name ?? throw AccountRules.Invalid("Role", "Unknown role.", AccessErrors.UnknownRole)];

        var page = await _accounts.SearchAsync(new UserAccountQuery(roles, query.Search, query.PageNumber, query.PageSize), cancellationToken)
            .ConfigureAwait(false);
        return new PagedResult<UserDto>(page.Items.Select(ToDto).ToList(), page.TotalCount, page.PageNumber, page.PageSize);
    }

    public async Task<UserDto> GetAsync(Guid id, CancellationToken cancellationToken = default) =>
        ToDto(await LoadAsync(id, cancellationToken).ConfigureAwait(false));

    public async Task<UserDto> CreateAsync(CreateUserRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var profile = await _rules.ProfileAsync(request.Name, request.Role, request.ReferenceId, request.Email, request.WhatsApp, null, cancellationToken)
            .ConfigureAwait(false);

        var userId = await _accounts.CreateAsync(profile, request.Password, cancellationToken).ConfigureAwait(false);
        try
        {
            await SetMatrixAsync(userId, request.Modules, cancellationToken).ConfigureAwait(false);
        }
        catch
        {
            await _accounts.DeleteAsync(userId, CancellationToken.None).ConfigureAwait(false);
            throw;
        }

        return await GetAsync(userId, cancellationToken).ConfigureAwait(false);
    }

    public async Task<UserDto> UpdateAsync(Guid id, UpdateUserRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        var profile = await _rules.ProfileAsync(request.Name, request.Role, request.ReferenceId, request.Email, request.WhatsApp, id, cancellationToken)
            .ConfigureAwait(false);

        // Permissions first: the access rules (e.g. no self-edits) are checked before anything changes.
        await SetMatrixAsync(id, request.Modules, cancellationToken).ConfigureAwait(false);
        await _accounts.UpdateAsync(id, profile, cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>Stops the user signing in (and signs them out everywhere); their history stays and they can be reactivated.</summary>
    public async Task<UserDto> DeactivateAsync(Guid id, CancellationToken cancellationToken = default)
    {
        await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        await _accounts.SetActiveAsync(id, false, cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    public async Task<UserDto> ReactivateAsync(Guid id, CancellationToken cancellationToken = default)
    {
        await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        await _accounts.SetActiveAsync(id, true, cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>Deletes the account for good. Two steps by design: only a deactivated user can be deleted.</summary>
    public async Task RemoveAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var user = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        if (user.IsActive)
        {
            throw new DomainException("Deactivate the user first; only a deactivated user can be deleted.", AccessErrors.UserStillActive);
        }

        await _accounts.DeleteAsync(id, cancellationToken).ConfigureAwait(false);
    }

    private Task SetMatrixAsync(Guid userId, IReadOnlyList<ModuleAccessInput> modules, CancellationToken cancellationToken) =>
        _accounts.SetPermissionsAsync(userId, Options.PortalPermissions(), PermissionMatrix.Granted(Options, modules), cancellationToken);

    private UserDto ToDto(UserAccount a) => new(
        a.Id, a.Name, a.Role, Options.FindRole(a.Role)?.Kind, a.ReferenceId, a.Email, a.WhatsApp, a.IsActive, a.TenantId,
        PermissionMatrix.Read(Options, a.EffectivePermissions), a.CreatedAtUtc,
        // The end of a time-ordered id is its random part; the start is the same for everyone created close together.
        "USR-" + a.Id.ToString("N")[^6..].ToUpperInvariant());

    private async Task<UserAccount> LoadAsync(Guid id, CancellationToken cancellationToken) =>
        await _accounts.FindAsync(id, cancellationToken).ConfigureAwait(false)
        ?? throw new NotFoundException($"User {id} was not found.", AccessErrors.UserNotFound);
}
