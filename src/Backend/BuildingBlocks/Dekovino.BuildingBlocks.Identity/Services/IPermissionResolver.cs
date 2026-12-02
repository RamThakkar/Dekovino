namespace Dekovino.BuildingBlocks.Identity.Services;

/// <summary>
/// Computes a user's EFFECTIVE permissions:
///   (role permissions ∪ per-user grants) \ per-user denies.
/// This is the single source of truth for what a user can do; the token service
/// stamps the result into the JWT, and the Access Management screen reads/writes
/// the underlying grants.
/// </summary>
public interface IPermissionResolver
{
    Task<IReadOnlyCollection<string>> GetEffectivePermissionsAsync(
        Guid userId, CancellationToken cancellationToken = default);
}
