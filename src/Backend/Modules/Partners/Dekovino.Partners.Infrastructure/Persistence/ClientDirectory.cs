using Dekovino.Partners.Contracts;
using Dekovino.Partners.Domain;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Partners.Infrastructure.Persistence;

/// <summary><see cref="IClientDirectory"/> over the Partners context (read-only, no tracking).</summary>
internal sealed class ClientDirectory(PartnersDbContext db) : IClientDirectory
{
    public Task<ClientRef?> FindAsync(Guid clientId, CancellationToken cancellationToken = default) =>
        db.Clients.AsNoTracking()
            .Where(c => c.Id == clientId)
            .Select(c => new ClientRef(c.Id, c.Code, c.Name, c.Email, c.SalesMobile))
            .FirstOrDefaultAsync(cancellationToken);

    public Task<ClientRef?> FindByCodeAsync(string code, CancellationToken cancellationToken = default)
    {
        var normalized = code.Trim().ToUpperInvariant();
        return db.Clients.AsNoTracking()
            .Where(c => c.Code == normalized)
            .Select(c => new ClientRef(c.Id, c.Code, c.Name, c.Email, c.SalesMobile))
            .FirstOrDefaultAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<ClientRef>> FindManyAsync(IReadOnlyCollection<Guid> clientIds, CancellationToken cancellationToken = default) =>
        clientIds.Count == 0
            ? []
            : await db.Clients.AsNoTracking()
                .Where(c => clientIds.Contains(c.Id))
                .Select(c => new ClientRef(c.Id, c.Code, c.Name, c.Email, c.SalesMobile))
                .ToListAsync(cancellationToken)
                .ConfigureAwait(false);

    public async Task<IReadOnlyList<Guid>> ActiveIdsAsync(DateOnly today, CancellationToken cancellationToken = default) =>
        await db.Clients.AsNoTracking()
            .Where(c => c.Status == PartnerStatus.Active && (c.AccessValidTill == null || c.AccessValidTill >= today))
            .Select(c => c.Id)
            .ToListAsync(cancellationToken)
            .ConfigureAwait(false);
}
