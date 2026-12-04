namespace Dekovino.Partners.Contracts;

/// <summary>A dealer as other modules see it. <see cref="ActiveBrandIds"/>: the assigned brands the dealer has activated.</summary>
public sealed record DealerRef(
    Guid Id, string Code, string Name, Guid ClientId, string Mobile = "", string? Email = null, Guid? UserId = null,
    IReadOnlyList<Guid>? ActiveBrandIds = null);

/// <summary>Read access to dealers for other modules (e.g. Access links a user to a dealer).</summary>
public interface IDealerDirectory
{
    /// <summary>The dealer with this code (e.g. DLR-0001), case-insensitive.</summary>
    Task<DealerRef?> FindByCodeAsync(string code, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<DealerRef>> FindManyAsync(IReadOnlyCollection<Guid> dealerIds, CancellationToken cancellationToken = default);

    /// <summary>The dealer whose sign-in account is <paramref name="userId"/>, or null (the dealer app's "me").</summary>
    Task<DealerRef?> FindByUserIdAsync(Guid userId, CancellationToken cancellationToken = default);
}
