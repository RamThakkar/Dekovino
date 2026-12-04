using Dekovino.BuildingBlocks.Abstractions.Overview;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.Partners.Domain;
using Dekovino.Partners.Domain.Clients;
using Dekovino.Partners.Domain.Dealers;

namespace Dekovino.Partners.Application;

internal sealed class PendingSpec<T> : Specification<T>
    where T : Partner
{
    public PendingSpec() => AddCriteria(p => p.Status == PartnerStatus.PendingActivation);
}

/// <summary>
/// Overview metrics: dealers waiting for activation (a client caller counts only its
/// own) and, for platform staff only, clients waiting for activation.
/// </summary>
internal sealed class PartnersOverviewProvider(IReadRepository<Dealer> dealers, IReadRepository<Client> clients, ICurrentUser currentUser)
    : IOverviewProvider
{
    public async Task<OverviewContribution> GetAsync(int attentionLimit, CancellationToken cancellationToken = default)
    {
        var metrics = new List<OverviewMetric>
        {
            new("dealers-pending-activation", "Pending Dealer activation",
                await dealers.CountAsync(new PendingSpec<Dealer>(), cancellationToken).ConfigureAwait(false)),
        };

        // Clients are not tenant-owned rows, so only platform staff may count them.
        if (currentUser.IsPlatformScope)
        {
            metrics.Add(new("clients-pending-activation", "Pending Client activation",
                await clients.CountAsync(new PendingSpec<Client>(), cancellationToken).ConfigureAwait(false)));
        }

        return new OverviewContribution(metrics, []);
    }
}
