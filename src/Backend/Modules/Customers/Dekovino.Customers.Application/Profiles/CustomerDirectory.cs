using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.Customers.Contracts;
using Dekovino.Customers.Domain.Customers;

namespace Dekovino.Customers.Application.Profiles;

/// <summary><see cref="ICustomerDirectory"/> over the Customers module.</summary>
internal sealed class CustomerDirectory(IReadRepository<Customer> customers) : ICustomerDirectory
{
    public async Task<CustomerRef?> FindAsync(Guid userId, CancellationToken cancellationToken = default) =>
        await customers.FirstOrDefaultAsync(new CustomerOfUserSpec(userId), cancellationToken).ConfigureAwait(false) is { } c
            ? new CustomerRef(
                c.UserId, c.Mobile, c.Name, c.Email,
                c.Addresses.Select(a => new CustomerAddressRef(a.Id, a.RecipientName, a.RecipientMobile, a.Line, a.City, a.State, a.Pincode, a.IsDefault)).ToList())
            : null;
}
