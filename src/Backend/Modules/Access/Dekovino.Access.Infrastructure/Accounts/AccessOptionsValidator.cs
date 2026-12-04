using System.Text.RegularExpressions;
using Dekovino.Access.Application;
using Dekovino.BuildingBlocks.Identity.Services;
using Microsoft.Extensions.Options;

namespace Dekovino.Access.Infrastructure.Accounts;

/// <summary>
/// Fails startup when <c>Access</c> settings are inconsistent: duplicate or badly
/// formed keys, a designer role that isn't a configured Designer-kind role, or a
/// permission that is not in the permission catalogue (a typo would otherwise
/// silently grant nothing).
/// </summary>
internal sealed partial class AccessOptionsValidator : IValidateOptions<AccessOptions>
{
    public ValidateOptionsResult Validate(string? name, AccessOptions options)
    {
        ArgumentNullException.ThrowIfNull(options);

        var known = PermissionCatalogue.GetAll().Select(p => p.Name).ToHashSet(StringComparer.Ordinal);
        var failures = new List<string>();

        void Permissions(string at, IEnumerable<string> permissions) =>
            failures.AddRange(permissions.Where(p => !known.Contains(p)).Select(p => $"{at}: unknown permission '{p}'."));

        void Keys(string at, IEnumerable<string> keys)
        {
            var list = keys.ToList();
            failures.AddRange(list.Where(k => !Slug().IsMatch(k)).Select(k => $"{at}: key '{k}' must be lower-case letters, digits and dashes."));
            failures.AddRange(list.GroupBy(k => k, StringComparer.OrdinalIgnoreCase).Where(g => g.Count() > 1).Select(g => $"{at}: duplicate key '{g.Key}'."));
        }

        if (options.UserRoles.Count == 0)
        {
            failures.Add("Access:UserRoles must list at least one role.");
        }

        failures.AddRange(options.UserRoles.Where(r => string.IsNullOrWhiteSpace(r.Name)).Select(_ => "Access:UserRoles: every role needs a name."));
        failures.AddRange(options.UserRoles.GroupBy(r => r.Name, StringComparer.OrdinalIgnoreCase).Where(g => g.Count() > 1)
            .Select(g => $"Access:UserRoles: duplicate role '{g.Key}'."));
        foreach (var role in options.UserRoles)
        {
            Permissions($"Access:UserRoles:{role.Name}", role.Permissions);
        }

        failures.AddRange(options.UserRoles.Where(r => r.Kind == UserKind.Customer)
            .Select(r => $"Access:UserRoles:{r.Name}: the Customer kind belongs in Access:CustomerRole only."));
        if (options.CustomerRole is { } customer)
        {
            if (string.IsNullOrWhiteSpace(customer.Name) || customer.Kind != UserKind.Customer || options.FindRole(customer.Name) is not null)
            {
                failures.Add("Access:CustomerRole needs a name not used in Access:UserRoles and Kind Customer.");
            }

            Permissions("Access:CustomerRole", customer.Permissions);
        }

        if (options.FindRole(options.DesignerRole) is not { Kind: UserKind.Designer })
        {
            failures.Add($"Access:DesignerRole '{options.DesignerRole}' must be a role in Access:UserRoles with Kind Designer.");
        }

        Keys("Access:PortalModules", options.PortalModules.Select(m => m.Key));
        foreach (var module in options.PortalModules)
        {
            if (module.View.Length == 0)
            {
                failures.Add($"Access:PortalModules:{module.Key}: View needs at least one permission.");
            }

            Permissions($"Access:PortalModules:{module.Key}", module.View.Concat(module.Add).Concat(module.Edit));
        }

        Keys("Access:DesignerWorkAreas", options.DesignerWorkAreas.Select(a => a.Key));
        foreach (var area in options.DesignerWorkAreas)
        {
            if (area.Permissions.Length == 0)
            {
                failures.Add($"Access:DesignerWorkAreas:{area.Key}: needs at least one permission.");
            }

            Permissions($"Access:DesignerWorkAreas:{area.Key}", area.Permissions);
        }

        Keys("Access:Dashboards", options.Dashboards.Select(d => d.Key));

        return failures.Count == 0 ? ValidateOptionsResult.Success : ValidateOptionsResult.Fail(failures);
    }

    [GeneratedRegex("^[a-z0-9]+(-[a-z0-9]+)*$")]
    private static partial Regex Slug();
}
