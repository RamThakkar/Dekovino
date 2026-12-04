namespace Dekovino.Customers.Contracts;

/// <summary>A saved delivery address of a customer.</summary>
public sealed record CustomerAddressRef(
    Guid Id, string RecipientName, string RecipientMobile, string Line, string? City, string? State, string Pincode, bool IsDefault);

/// <summary>
/// A customer as other modules see it. <see cref="Name"/> is null until the profile is complete.
/// </summary>
public sealed record CustomerRef(Guid UserId, string Mobile, string? Name, string? Email, IReadOnlyList<CustomerAddressRef> Addresses);

/// <summary>Read access to customers for other modules (checkout, enquiries, custom designs).</summary>
public interface ICustomerDirectory
{
    /// <summary>The customer whose sign-in account is <paramref name="userId"/>, or null.</summary>
    Task<CustomerRef?> FindAsync(Guid userId, CancellationToken cancellationToken = default);
}
