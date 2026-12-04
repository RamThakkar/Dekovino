namespace Dekovino.Partners.Application.Accounts;

public enum PartnerKind
{
    Client,
    Dealer,
}

/// <summary>
/// What the sign-in account of a client or dealer should look like. Clients sign
/// in with <see cref="Email"/>, dealers with <see cref="Mobile"/>.
/// </summary>
public sealed record PartnerAccount(
    PartnerKind Kind,
    Guid TenantId,
    string FullName,
    string? Email,
    string? Mobile,
    DateOnly? AccessExpiresOn,
    bool IsActive);

/// <summary>
/// Sign-in accounts for partners (implemented over ASP.NET Core Identity).
/// Deactivating an account also ends its sessions.
/// </summary>
public interface IPartnerAccounts
{
    Task<bool> IsEmailTakenAsync(string email, Guid? exceptUserId, CancellationToken cancellationToken = default);

    Task<bool> IsMobileTakenAsync(string mobile, Guid? exceptUserId, CancellationToken cancellationToken = default);

    /// <summary>Creates the account; without a password it can't sign in until one is set.</summary>
    Task<Guid> CreateAsync(PartnerAccount account, string? password, CancellationToken cancellationToken = default);

    Task UpdateAsync(Guid userId, PartnerAccount account, CancellationToken cancellationToken = default);

    /// <summary>Sets a new password (password policy applies) and ends existing sessions.</summary>
    Task SetPasswordAsync(Guid userId, string password, CancellationToken cancellationToken = default);

    /// <summary>Deletes an account created for a partner that was then not saved.</summary>
    Task DeleteAsync(Guid userId, CancellationToken cancellationToken = default);
}
