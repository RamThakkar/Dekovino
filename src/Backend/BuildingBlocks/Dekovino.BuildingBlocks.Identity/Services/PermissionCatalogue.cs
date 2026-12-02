using System.Reflection;
using Dekovino.BuildingBlocks.Security.Permissions;

namespace Dekovino.BuildingBlocks.Identity.Services;

/// <summary>A catalogue entry derived from the Security Permissions constants.</summary>
public sealed record PermissionDefinition(string Name, string ModuleArea);

/// <summary>
/// Reflects over the Security <see cref="Permissions"/> class to enumerate every
/// permission constant, grouping by the nested class name as the module area.
/// This keeps the DB catalogue in lock-step with the code — no hand-maintained list.
/// </summary>
public static class PermissionCatalogue
{
    public static IReadOnlyList<PermissionDefinition> GetAll()
    {
        var result = new List<PermissionDefinition>();

        foreach (var module in typeof(Permissions).GetNestedTypes(BindingFlags.Public | BindingFlags.Static))
        {
            var area = module.Name; // SuperAdmin, Client, Dealer, Designer, EndUser
            foreach (var field in module.GetFields(BindingFlags.Public | BindingFlags.Static | BindingFlags.FlattenHierarchy))
            {
                if (field is { IsLiteral: true, IsInitOnly: false } && field.FieldType == typeof(string))
                {
                    var value = (string?)field.GetRawConstantValue();
                    if (!string.IsNullOrWhiteSpace(value))
                    {
                        result.Add(new PermissionDefinition(value, area));
                    }
                }
            }
        }

        return result;
    }
}
