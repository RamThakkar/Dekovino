using Dekovino.BuildingBlocks.Abstractions.Persistence;

namespace Dekovino.Access.Application;

/// <summary>What a role's "Role ID" refers to (User Management labels it Client ID, Dealer ID or Employee ID).</summary>
public enum UserKind
{
    /// <summary>Client staff: the role ID is a client code; the user belongs to that client (tenant).</summary>
    Client = 0,

    /// <summary>Dealer staff: the role ID is a dealer code; the user belongs to the dealer's client.</summary>
    Dealer = 1,

    /// <summary>Platform employee: the role ID is an employee id, unique among the role's users.</summary>
    Employee = 2,

    /// <summary>Designer: like an employee; also listed on "Designer access".</summary>
    Designer = 3,

    /// <summary>Customer (end user): signs up in the customer app; never assigned in User Management.</summary>
    Customer = 4,
}

/// <summary>A role User Management can assign, bound from <c>Access:UserRoles</c>.</summary>
public sealed class UserRoleOption
{
    public string Name { get; set; } = string.Empty;

    public UserKind Kind { get; set; }

    /// <summary>Permissions every user of the role gets (kept on the role, e.g. platform scope for staff).</summary>
    public string[] Permissions { get; set; } = [];
}

/// <summary>
/// One row of the User Management permission matrix (a portal module), bound
/// from <c>Access:PortalModules</c>. Ticking an action grants its permissions.
/// </summary>
public sealed class PortalModuleOption
{
    public string Key { get; set; } = string.Empty;

    public string Label { get; set; } = string.Empty;

    public string[] View { get; set; } = [];

    public string[] Add { get; set; } = [];

    public string[] Edit { get; set; } = [];
}

/// <summary>A work area on "Designer access", bound from <c>Access:DesignerWorkAreas</c>.</summary>
public sealed class WorkAreaOption
{
    public string Key { get; set; } = string.Empty;

    public string Label { get; set; } = string.Empty;

    public string[] Permissions { get; set; } = [];
}

/// <summary>A client dashboard that can be granted, bound from <c>Access:Dashboards</c>.</summary>
public sealed class DashboardOption
{
    public string Key { get; set; } = string.Empty;

    public string Label { get; set; } = string.Empty;
}

/// <summary>
/// Access module settings, bound from <c>Access</c>. Roles, matrix rows, work
/// areas and dashboards are all configuration; startup fails if any refers to an
/// unknown permission.
/// </summary>
public sealed class AccessOptions
{
    public const string SectionName = "Access";

    public List<UserRoleOption> UserRoles { get; set; } = [];

    /// <summary>The role whose users "Designer access" lists (must be a Designer-kind role).</summary>
    public string DesignerRole { get; set; } = "Designer";

    /// <summary>
    /// The role of customer accounts (created by the customer app's sign-in). Kept apart from
    /// <see cref="UserRoles"/> so User Management never lists or assigns it.
    /// </summary>
    public UserRoleOption? CustomerRole { get; set; }

    public List<PortalModuleOption> PortalModules { get; set; } = [];

    public List<WorkAreaOption> DesignerWorkAreas { get; set; } = [];

    public List<DashboardOption> Dashboards { get; set; } = [];

    public UserRoleOption? FindRole(string? name) =>
        UserRoles.Find(r => string.Equals(r.Name, name?.Trim(), StringComparison.OrdinalIgnoreCase));

    /// <summary>Every permission the matrix controls (granted or removed by saving it).</summary>
    public IReadOnlySet<string> PortalPermissions() =>
        PortalModules.SelectMany(m => m.View.Concat(m.Add).Concat(m.Edit)).ToHashSet(StringComparer.Ordinal);

    public IReadOnlySet<string> WorkAreaPermissions() =>
        DesignerWorkAreas.SelectMany(a => a.Permissions).ToHashSet(StringComparer.Ordinal);
}

/// <summary>Commits changes to the Access module's own data (dashboard grants).</summary>
public interface IAccessUnitOfWork : IUnitOfWork;

public static class AccessCodeKinds
{
    public const string DashboardGrant = "dashboard-grant";
}
