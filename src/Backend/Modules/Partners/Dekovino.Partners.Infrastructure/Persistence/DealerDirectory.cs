using Dekovino.Partners.Contracts;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Partners.Infrastructure.Persistence;

/// <summary><see cref="IDealerDirectory"/> over the Partners context (read-only).</summary>
internal sealed class DealerDirectory(PartnersDbContext db) : IDealerDirectory
{
    public Task<DealerRef?> FindByCodeAsync(string code, CancellationToken cancellationToken = default)
    {
        var normalized = code.Trim().ToUpperInvariant();
        return db.Dealers.AsNoTracking()
            .Where(d => d.Code == normalized)
            .Select(d => new DealerRef(d.Id, d.Code, d.Name, d.TenantId))
            .FirstOrDefaultAsync(cancellationToken);
    }
}
