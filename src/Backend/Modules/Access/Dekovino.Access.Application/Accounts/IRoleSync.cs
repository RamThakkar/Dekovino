namespace Dekovino.Access.Application.Accounts;

/// <summary>Brings the roles of <c>Access:UserRoles</c> and their permissions in line with configuration (idempotent).</summary>
public interface IRoleSync
{
    Task SyncAsync(CancellationToken cancellationToken = default);
}
