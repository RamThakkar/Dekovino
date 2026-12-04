using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Identity.Entities;
using Dekovino.BuildingBlocks.Identity.Persistence;
using Dekovino.Partners.Application;
using Dekovino.Partners.Application.Accounts;
using FluentValidation;
using FluentValidation.Results;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Dekovino.Partners.Infrastructure.Accounts;

/// <summary>
/// Partner sign-in accounts on ASP.NET Core Identity. Clients' user name is their
/// email, dealers' their normalised mobile. The account is tenant-scoped to the
/// client, carries the access end date, and gets the configured client or dealer
/// role (created on first use). Deactivating or resetting a password ends sessions.
/// </summary>
internal sealed class IdentityPartnerAccounts : IPartnerAccounts
{
    private readonly UserManager<ApplicationUser> _users;
    private readonly RoleManager<ApplicationRole> _roles;
    private readonly PlatformIdentityDbContext _db;
    private readonly IClock _clock;
    private readonly PartnersOptions _options;

    public IdentityPartnerAccounts(
        UserManager<ApplicationUser> users,
        RoleManager<ApplicationRole> roles,
        PlatformIdentityDbContext db,
        IClock clock,
        IOptions<PartnersOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _users = users;
        _roles = roles;
        _db = db;
        _clock = clock;
        _options = options.Value;
    }

    public async Task<bool> IsEmailTakenAsync(string email, Guid? exceptUserId, CancellationToken cancellationToken = default)
    {
        var normalized = _users.NormalizeEmail(email);
        return await _db.Users.AnyAsync(u => u.NormalizedEmail == normalized && u.Id != exceptUserId, cancellationToken)
            .ConfigureAwait(false);
    }

    public async Task<bool> IsMobileTakenAsync(string mobile, Guid? exceptUserId, CancellationToken cancellationToken = default)
    {
        var normalized = _users.NormalizeName(mobile);
        return await _db.Users.AnyAsync(
                u => (u.NormalizedUserName == normalized || u.PhoneNumber == mobile) && u.Id != exceptUserId,
                cancellationToken)
            .ConfigureAwait(false);
    }

    public async Task<Guid> CreateAsync(PartnerAccount account, string? password, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(account);

        var user = new ApplicationUser { Id = Guid.CreateVersion7(), CreatedAtUtc = _clock.UtcNow };
        Apply(user, account);
        user.MustChangePassword = !string.IsNullOrEmpty(password) && account.Kind == PartnerKind.Dealer && _options.DealerMustChangePassword;

        var result = string.IsNullOrEmpty(password)
            ? await _users.CreateAsync(user).ConfigureAwait(false)
            : await _users.CreateAsync(user, password).ConfigureAwait(false);
        ThrowIfFailed(result);

        var role = await EnsureRoleAsync(account.Kind).ConfigureAwait(false);
        var added = await _users.AddToRoleAsync(user, role).ConfigureAwait(false);
        if (!added.Succeeded)
        {
            await _users.DeleteAsync(user).ConfigureAwait(false);
            ThrowIfFailed(added);
        }

        return user.Id;
    }

    public async Task UpdateAsync(Guid userId, PartnerAccount account, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(account);
        var user = await FindAsync(userId).ConfigureAwait(false);
        var wasActive = user.IsActive;

        Apply(user, account);
        ThrowIfFailed(await _users.UpdateAsync(user).ConfigureAwait(false));

        if (wasActive && !user.IsActive)
        {
            await RevokeSessionsAsync(userId, RefreshTokenRevocation.UserInactive, cancellationToken).ConfigureAwait(false);
        }
    }

    public async Task SetPasswordAsync(Guid userId, string password, CancellationToken cancellationToken = default)
    {
        var user = await FindAsync(userId).ConfigureAwait(false);

        // Check the policy before removing the old password, so a weak password changes nothing.
        foreach (var validator in _users.PasswordValidators)
        {
            ThrowIfFailed(await validator.ValidateAsync(_users, user, password).ConfigureAwait(false));
        }

        if (await _users.HasPasswordAsync(user).ConfigureAwait(false))
        {
            ThrowIfFailed(await _users.RemovePasswordAsync(user).ConfigureAwait(false));
        }

        ThrowIfFailed(await _users.AddPasswordAsync(user, password).ConfigureAwait(false));

        // A password Admin sets for a dealer is temporary: the dealer replaces it at next sign-in.
        if (_options.DealerMustChangePassword && await _users.IsInRoleAsync(user, _options.DealerRole).ConfigureAwait(false))
        {
            user.MustChangePassword = true;
            ThrowIfFailed(await _users.UpdateAsync(user).ConfigureAwait(false));
        }

        await RevokeSessionsAsync(userId, RefreshTokenRevocation.AccessChanged, cancellationToken).ConfigureAwait(false);
    }

    public async Task DeleteAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var user = await _users.FindByIdAsync(userId.ToString()).ConfigureAwait(false);
        if (user is not null)
        {
            await _users.DeleteAsync(user).ConfigureAwait(false);
        }
    }

    private static void Apply(ApplicationUser user, PartnerAccount account)
    {
        user.FullName = account.FullName;
        user.TenantId = account.TenantId;
        user.Email = account.Email;
        user.EmailConfirmed = account.Email is not null;
        user.PhoneNumber = account.Mobile;
        user.UserName = account.Kind == PartnerKind.Dealer ? account.Mobile : account.Email;
        user.AccessExpiresOn = account.AccessExpiresOn;
        user.IsActive = account.IsActive;
    }

    private async Task<string> EnsureRoleAsync(PartnerKind kind)
    {
        var name = kind == PartnerKind.Dealer ? _options.DealerRole : _options.ClientRole;
        if (!await _roles.RoleExistsAsync(name).ConfigureAwait(false))
        {
            ThrowIfFailed(await _roles.CreateAsync(new ApplicationRole
            {
                Name = name,
                ModuleArea = kind.ToString(),
                Description = $"Sign-in role for {kind.ToString().ToLowerInvariant()} accounts. Grant its permissions in Access Management.",
            }).ConfigureAwait(false));
        }

        return name;
    }

    private async Task<ApplicationUser> FindAsync(Guid userId) =>
        await _users.FindByIdAsync(userId.ToString()).ConfigureAwait(false)
        ?? throw new InvalidOperationException($"Sign-in account {userId} no longer exists.");

    private Task<int> RevokeSessionsAsync(Guid userId, string reason, CancellationToken cancellationToken)
    {
        var now = _clock.UtcNow;
        return _db.RefreshTokens
            .Where(t => t.UserId == userId && t.RevokedAtUtc == null)
            .ExecuteUpdateAsync(
                s => s.SetProperty(t => t.RevokedAtUtc, now).SetProperty(t => t.RevokedReason, reason),
                cancellationToken);
    }

    /// <summary>Identity errors (weak password, invalid name) become a 400 with field errors.</summary>
    private static void ThrowIfFailed(IdentityResult result)
    {
        if (result.Succeeded)
        {
            return;
        }

        throw new ValidationException(result.Errors.Select(e => new ValidationFailure(
            e.Code.Contains("Password", StringComparison.Ordinal) ? "Password" : "Account",
            e.Description) { ErrorCode = e.Code }));
    }
}
