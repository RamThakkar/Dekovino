using Dekovino.BuildingBlocks.Abstractions.Privacy;
using Dekovino.Customers.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Customers.Infrastructure.Privacy;

/// <summary>"Download my data": profile of a customer (DPDP).</summary>
internal sealed class CustomerPersonalData(CustomersDbContext db) : IPersonalDataSource
{
    public string Section => "profile";

    public async Task<object> ExportAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var customer = await db.Customers.AsNoTracking().IgnoreQueryFilters().FirstOrDefaultAsync(c => c.UserId == userId, cancellationToken).ConfigureAwait(false);
        return customer is null ? new { } : new
        {
            customer.Mobile, customer.Name, customer.Email, customer.TermsVersion, customer.TermsAcceptedAtUtc,
            Addresses = customer.Addresses.Select(a => new { a.Label, a.RecipientName, a.RecipientMobile, a.Line, a.City, a.State, a.Pincode, a.IsDefault }),
            SavedDesigns = customer.Wishlist.Select(w => new { w.ProductId, w.AddedAtUtc }),
        };
    }
}
