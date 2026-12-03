using Dekovino.Catalogue.Contracts;

namespace Dekovino.Catalogue.Application.Common;

/// <summary><see cref="ICataloguePlacements"/> for other modules, over <see cref="CatalogueLookup"/>.</summary>
internal sealed class CataloguePlacements(CatalogueLookup lookup) : ICataloguePlacements
{
    public Task<ProductRef?> FindProductAsync(Guid productId, CancellationToken cancellationToken = default) =>
        lookup.FindProductAsync(productId, cancellationToken);

    public Task<IReadOnlyList<PlacementProblem>> CheckAsync(CataloguePlacement placement, CancellationToken cancellationToken = default) =>
        lookup.PlacementProblemsAsync(placement, cancellationToken);

    public Task<IReadOnlyDictionary<Guid, string>> NamesAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken = default) =>
        lookup.NamesAsync(ids, cancellationToken);
}
