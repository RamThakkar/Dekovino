using Dekovino.BuildingBlocks.Abstractions.Privacy;
using Dekovino.Billing.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Billing.Infrastructure.Privacy;

/// <summary>"Download my data": payments and invoices of a customer (DPDP).</summary>
internal sealed class BillingPersonalData(BillingDbContext db) : IPersonalDataSource
{
    public string Section => "payments and invoices";

    public async Task<object> ExportAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var payments = await db.Payments.AsNoTracking().IgnoreQueryFilters().Where(p => p.CustomerUserId == userId).OrderByDescending(p => p.CreatedAtUtc)
            .ToListAsync(cancellationToken).ConfigureAwait(false);
        var invoices = await db.Invoices.AsNoTracking().IgnoreQueryFilters().Where(i => i.CustomerUserId == userId).OrderByDescending(i => i.IssuedAtUtc)
            .ToListAsync(cancellationToken).ConfigureAwait(false);
        return new
        {
            Payments = payments.Select(p => new { p.Code, p.Purpose, p.Reference, p.Amount, p.Currency, p.Method, p.Status, p.PaidAtUtc }),
            Invoices = invoices.Select(i => new { i.Number, i.InvoiceDate, i.Description, i.Quantity, i.TaxableValue, i.Cgst, i.Sgst, i.Igst, i.Total, i.Currency, i.BuyerName, i.BuyerCompany, i.BuyerGstin, i.BuyerAddress, i.BuyerEmail, i.BuyerMobile }),
        };
    }
}
