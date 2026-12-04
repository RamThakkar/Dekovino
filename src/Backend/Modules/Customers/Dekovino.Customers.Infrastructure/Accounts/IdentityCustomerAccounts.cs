using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Identity.Entities;
using Dekovino.BuildingBlocks.Identity.Services;
using Dekovino.Customers.Application;
using Dekovino.Customers.Application.Accounts;
using FluentValidation;
using FluentValidation.Results;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;

namespace Dekovino.Customers.Infrastructure.Accounts;

/// <summary>
/// Customer sign-in accounts on ASP.NET Core Identity: no tenant (customers buy from every
/// client), no password (a one-time code proves the number), the configured customer role.
/// The user name is the mobile number with a prefix, so a dealer's number (a dealer's user
/// name) can be a customer too, and customer accounts can't sign in with a password.
/// </summary>
internal sealed class IdentityCustomerAccounts : ICustomerAccounts
{
    /// <summary>Prefix of customer user names (allowed by Identity's default user-name characters).</summary>
    internal const string UserNamePrefix = "customer.";

    private readonly UserManager<ApplicationUser> _users;
    private readonly RoleManager<ApplicationRole> _roles;
    private readonly ITokenService _tokens;
    private readonly IClock _clock;
    private readonly IBusinessCalendar _calendar;
    private readonly CustomersOptions _options;

    public IdentityCustomerAccounts(
        UserManager<ApplicationUser> users,
        RoleManager<ApplicationRole> roles,
        ITokenService tokens,
        IClock clock,
        IBusinessCalendar calendar,
        IOptions<CustomersOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _users = users;
        _roles = roles;
        _tokens = tokens;
        _clock = clock;
        _calendar = calendar;
        _options = options.Value;
    }

    public async Task<(Guid UserId, bool Created)> EnsureAsync(string mobile, CancellationToken cancellationToken = default)
    {
        var userName = UserNamePrefix + mobile;
        if (await _users.FindByNameAsync(userName).ConfigureAwait(false) is { } existing)
        {
            return (existing.Id, false);
        }

        var user = new ApplicationUser
        {
            Id = Guid.CreateVersion7(),
            CreatedAtUtc = _clock.UtcNow,
            UserName = userName,
            PhoneNumber = mobile,
            PhoneNumberConfirmed = true,
            IsActive = true,
        };
        ThrowIfFailed(await _users.CreateAsync(user).ConfigureAwait(false));

        var added = await _users.AddToRoleAsync(user, await EnsureRoleAsync().ConfigureAwait(false)).ConfigureAwait(false);
        if (!added.Succeeded)
        {
            await _users.DeleteAsync(user).ConfigureAwait(false);
            ThrowIfFailed(added);
        }

        return (user.Id, true);
    }

    public async Task DeleteAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        if (await _users.FindByIdAsync(userId.ToString()).ConfigureAwait(false) is { } user)
        {
            await _users.DeleteAsync(user).ConfigureAwait(false);
        }
    }

    public async Task SetNameAsync(Guid userId, string name, CancellationToken cancellationToken = default)
    {
        if (await _users.FindByIdAsync(userId.ToString()).ConfigureAwait(false) is { } user && user.FullName != name)
        {
            user.FullName = name;
            ThrowIfFailed(await _users.UpdateAsync(user).ConfigureAwait(false));
        }
    }

    public async Task<CustomerTokens> SignInAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var user = await _users.FindByIdAsync(userId.ToString()).ConfigureAwait(false);
        if (user is null || !user.CanSignIn(_calendar.Today) || await _users.IsLockedOutAsync(user).ConfigureAwait(false))
        {
            throw new UnauthorizedAccessException("This account can't sign in. Contact support.");
        }

        user.LastLoginAtUtc = _clock.UtcNow;
        ThrowIfFailed(await _users.UpdateAsync(user).ConfigureAwait(false));
        var pair = await _tokens.IssueAsync(user, cancellationToken).ConfigureAwait(false);
        return new CustomerTokens(pair.AccessToken, pair.AccessTokenExpiresAtUtc, pair.RefreshToken, pair.RefreshTokenExpiresAtUtc);
    }

    private async Task<string> EnsureRoleAsync()
    {
        var name = _options.Role;
        if (!await _roles.RoleExistsAsync(name).ConfigureAwait(false))
        {
            ThrowIfFailed(await _roles.CreateAsync(new ApplicationRole
            {
                Name = name,
                ModuleArea = "Customer",
                Description = "Customer accounts (created by the customer app's sign-in). Permissions: Access:CustomerRole.",
            }).ConfigureAwait(false));
        }

        return name;
    }

    private static void ThrowIfFailed(IdentityResult result)
    {
        if (result.Succeeded)
        {
            return;
        }

        throw new ValidationException(result.Errors.Select(e => new ValidationFailure("Account", e.Description) { ErrorCode = e.Code }));
    }
}
