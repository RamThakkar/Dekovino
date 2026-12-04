using Dekovino.Access.Application;
using Dekovino.Access.Contracts;
using Dekovino.BuildingBlocks.Identity.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Dekovino.Access.Infrastructure.Accounts;

/// <summary><see cref="IDesignerDirectory"/> over Identity: users holding <c>Access:DesignerRole</c>.</summary>
internal sealed class DesignerDirectory(PlatformIdentityDbContext db, IOptions<AccessOptions> options) : IDesignerDirectory
{
    private readonly string _role = options.Value.DesignerRole;

    public Task<DesignerRef?> FindActiveAsync(Guid userId, CancellationToken cancellationToken = default) =>
        Designers().Where(u => u.Id == userId && u.IsActive)
            .Select(u => new DesignerRef(u.Id, u.FullName ?? u.UserName ?? string.Empty, u.ReferenceId, u.Email, u.WhatsAppNumber))
            .FirstOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyList<DesignerRef>> FindManyAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken = default) =>
        userIds.Count == 0
            ? []
            : await Designers().Where(u => userIds.Contains(u.Id))
                .Select(u => new DesignerRef(u.Id, u.FullName ?? u.UserName ?? string.Empty, u.ReferenceId, u.Email, u.WhatsAppNumber))
                .ToListAsync(cancellationToken).ConfigureAwait(false);

    private IQueryable<Dekovino.BuildingBlocks.Identity.Entities.ApplicationUser> Designers() =>
        db.Users.AsNoTracking().Where(u => db.UserRoles.Any(ur => ur.UserId == u.Id && db.Roles.Any(r => r.Id == ur.RoleId && r.Name == _role)));
}
