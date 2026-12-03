using Dekovino.BuildingBlocks.Abstractions.Overview;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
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

/// <summary>Overview metrics: dealers and clients waiting for activation.</summary>
internal sealed class PartnersOverviewProvider(IReadRepository<Dealer> dealers, IReadRepository<Client> clients) : IOverviewProvider
{
    public async Task<OverviewContribution> GetAsync(int attentionLimit, CancellationToken cancellationToken = default)
    {
        var pendingDealers = await dealers.CountAsync(new PendingSpec<Dealer>(), cancellationToken).ConfigureAwait(false);
        var pendingClients = await clients.CountAsync(new PendingSpec<Client>(), cancellationToken).ConfigureAwait(false);
        return new OverviewContribution(
            [
                new OverviewMetric("dealers-pending-activation", "Pending Dealer activation", pendingDealers),
                new OverviewMetric("clients-pending-activation", "Pending Client activation", pendingClients),
            ],
            []);
    }
}
