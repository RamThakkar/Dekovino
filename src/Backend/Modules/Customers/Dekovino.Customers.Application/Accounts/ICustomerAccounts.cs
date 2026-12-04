namespace Dekovino.Customers.Application.Accounts;

/// <summary>Tokens of a signed-in customer (the same shape as <c>POST /api/auth/login</c>; refresh with <c>/api/auth/refresh</c>).</summary>
public sealed record CustomerTokens(
    string AccessToken, DateTimeOffset AccessTokenExpiresAtUtc, string RefreshToken, DateTimeOffset RefreshTokenExpiresAtUtc);

/// <summary>The customer's sign-in account (implemented on ASP.NET Core Identity).</summary>
public interface ICustomerAccounts
{
    /// <summary>
    /// The sign-in account of a mobile number, created with the customer role when missing
    /// (no password: customers sign in with a one-time code). <c>Created</c> is false when an
    /// account from an interrupted sign-up was found.
    /// </summary>
    Task<(Guid UserId, bool Created)> EnsureAsync(string mobile, CancellationToken cancellationToken = default);

    /// <summary>Removes an account created by <see cref="EnsureAsync"/> when the sign-up could not be saved.</summary>
    Task DeleteAsync(Guid userId, CancellationToken cancellationToken = default);

    /// <summary>Shows the customer's name on the sign-in account (tokens, audit trail) from the next sign-in or refresh.</summary>
    Task SetNameAsync(Guid userId, string name, CancellationToken cancellationToken = default);

    /// <summary>Issues tokens; throws <see cref="UnauthorizedAccessException"/> when the account is disabled or locked.</summary>
    Task<CustomerTokens> SignInAsync(Guid userId, CancellationToken cancellationToken = default);
}
