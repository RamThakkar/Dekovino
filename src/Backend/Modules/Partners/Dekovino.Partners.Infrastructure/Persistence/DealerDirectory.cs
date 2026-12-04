using System.Linq.Expressions;
using Dekovino.Partners.Contracts;
using Dekovino.Partners.Domain;
using Dekovino.Partners.Domain.Dealers;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Partners.Infrastructure.Persistence;

/// <summary><see cref="IDealerDirectory"/> over the Partners context (read-only).</summary>
internal sealed class DealerDirectory(PartnersDbContext db) : IDealerDirectory
{
    private static readonly Expression<Func<Dealer, DealerRef>> ToRef = d => new DealerRef(
        d.Id, d.Code, d.Name, d.TenantId, d.Mobile, d.Email, d.UserId,
        d.Brands.Where(b => b.ActivatedAtUtc != null).Select(b => b.BrandId).ToList());

    public Task<DealerRef?> FindByCodeAsync(string code, CancellationToken cancellationToken = default)
    {
        var normalized = code.Trim().ToUpperInvariant();
        return db.Dealers.AsNoTracking().Where(d => d.Code == normalized).Select(ToRef).FirstOrDefaultAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<DealerRef>> FindManyAsync(IReadOnlyCollection<Guid> dealerIds, CancellationToken cancellationToken = default) =>
        dealerIds.Count == 0
            ? []
            : await db.Dealers.AsNoTracking().Where(d => dealerIds.Contains(d.Id)).Select(ToRef).ToListAsync(cancellationToken).ConfigureAwait(false);

    public Task<DealerRef?> FindByUserIdAsync(Guid userId, CancellationToken cancellationToken = default) =>
        db.Dealers.AsNoTracking().Where(d => d.UserId == userId).Select(ToRef).FirstOrDefaultAsync(cancellationToken);

    // Routing runs for callers without a tenant (customer checkout), so the client is named explicitly.
    public Task<DealerRef?> FindServingAsync(Guid clientId, Guid brandId, string pincode, DateOnly today, CancellationToken cancellationToken = default) =>
        db.Dealers.AsNoTracking().IgnoreQueryFilters()
            .Where(d => !d.IsDeleted && d.TenantId == clientId && d.Status == PartnerStatus.Active
                && (d.AccessValidTill == null || d.AccessValidTill >= today)
                && d.Brands.Any(b => b.BrandId == brandId && b.ActivatedAtUtc != null)
                && d.ServicePincodes.Any(p => p.Code == pincode))
            .OrderBy(d => d.Code)
            .Select(ToRef)
            .FirstOrDefaultAsync(cancellationToken);
}
