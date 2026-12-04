using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.Access.Domain.Dashboards;

/// <summary>Derived from <see cref="DashboardGrant.ValidTill"/>; never stored.</summary>
public enum DashboardGrantState
{
    Active = 0,
    Expired = 1,
}

/// <summary>
/// "Dashboard access": a client user may open one client dashboard (a key from
/// <c>Access:Dashboards</c>, e.g. <c>sales-overview</c>) until a date. Owned by the
/// user's client (tenant).
/// </summary>
public sealed class DashboardGrant : Entity, IAggregateRoot, IAuditableEntity, ISoftDeletable, ITenantOwned
{
    public const int CodeMaxLength = 32;
    public const int DashboardKeyMaxLength = 64;

    private DashboardGrant()
    {
        Code = string.Empty;
        DashboardKey = string.Empty;
    }

    public Guid TenantId { get; set; }

    public Guid ClientId => TenantId;

    public string Code { get; private set; }

    public Guid UserId { get; private set; }

    public string DashboardKey { get; private set; }

    public DateOnly ValidTill { get; private set; }

    public DateTimeOffset CreatedAtUtc { get; set; }

    public string? CreatedBy { get; set; }

    public DateTimeOffset? ModifiedAtUtc { get; set; }

    public string? ModifiedBy { get; set; }

    public bool IsDeleted { get; set; }

    public DateTimeOffset? DeletedAtUtc { get; set; }

    public string? DeletedBy { get; set; }

    public static DashboardGrant Create(string code, Guid clientId, Guid userId, string dashboardKey, DateOnly validTill, DateOnly today)
    {
        if (clientId == Guid.Empty || userId == Guid.Empty || string.IsNullOrWhiteSpace(code))
        {
            throw new DomainException("A grant needs a code, a client and a user.", AccessErrors.Required);
        }

        var grant = new DashboardGrant { Id = Guid.CreateVersion7(), Code = code.Trim(), TenantId = clientId, UserId = userId };
        grant.Change(dashboardKey, validTill, today);
        return grant;
    }

    /// <summary>Changes the dashboard and end date. A changed end date must be today or later.</summary>
    public void Change(string dashboardKey, DateOnly validTill, DateOnly today)
    {
        if (string.IsNullOrWhiteSpace(dashboardKey) || dashboardKey.Length > DashboardKeyMaxLength)
        {
            throw new DomainException("Choose a dashboard.", AccessErrors.Required);
        }

        if (validTill < today && validTill != ValidTill)
        {
            throw new DomainException("The access end date must be today or later.", AccessErrors.ValidTillInPast);
        }

        DashboardKey = dashboardKey.Trim();
        ValidTill = validTill;
    }

    public DashboardGrantState State(DateOnly today) => ValidTill < today ? DashboardGrantState.Expired : DashboardGrantState.Active;
}
