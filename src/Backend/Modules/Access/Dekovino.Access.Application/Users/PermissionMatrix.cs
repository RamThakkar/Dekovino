namespace Dekovino.Access.Application.Users;

/// <summary>Converts between the View/Add/Edit matrix and permission names, using <c>Access:PortalModules</c>.</summary>
public static class PermissionMatrix
{
    /// <summary>An action is on when the user holds every permission it maps to.</summary>
    public static List<ModuleAccessDto> Read(AccessOptions options, IReadOnlySet<string> effective)
    {
        ArgumentNullException.ThrowIfNull(options);
        ArgumentNullException.ThrowIfNull(effective);

        bool Holds(string[] permissions) => permissions.Length > 0 && permissions.All(effective.Contains);

        return options.PortalModules
            .Select(m => new ModuleAccessDto(m.Key, m.Label, Holds(m.View), Holds(m.Add), Holds(m.Edit)))
            .Where(m => m.View || m.Add || m.Edit)
            .ToList();
    }

    /// <summary>The permissions the ticked actions grant.</summary>
    public static HashSet<string> Granted(AccessOptions options, IEnumerable<ModuleAccessInput> modules)
    {
        ArgumentNullException.ThrowIfNull(options);
        ArgumentNullException.ThrowIfNull(modules);

        var granted = new HashSet<string>(StringComparer.Ordinal);
        foreach (var input in modules)
        {
            var module = options.PortalModules.Find(m => string.Equals(m.Key, input.Key, StringComparison.OrdinalIgnoreCase));
            if (module is null)
            {
                continue; // rejected by the validator
            }

            if (input.View)
            {
                granted.UnionWith(module.View);
            }

            if (input.Add)
            {
                granted.UnionWith(module.Add);
            }

            if (input.Edit)
            {
                granted.UnionWith(module.Edit);
            }
        }

        return granted;
    }
}
