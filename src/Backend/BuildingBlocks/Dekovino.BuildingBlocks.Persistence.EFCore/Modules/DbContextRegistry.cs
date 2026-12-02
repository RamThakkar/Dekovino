using System.Collections.Concurrent;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.BuildingBlocks.Persistence.EFCore.Modules;

/// <summary>
/// The module DbContexts registered in this host (one per module, each with its
/// own schema). The generic repository asks it which context maps an entity, so
/// <c>IRepository&lt;Dealer&gt;</c> uses the Partners context and
/// <c>IRepository&lt;Brand&gt;</c> the Catalogue context in the same request.
/// </summary>
public sealed class DbContextRegistry
{
    private readonly List<Type> _contextTypes = [];
    private readonly ConcurrentDictionary<Type, Type> _contextByEntity = new();

    public IReadOnlyCollection<Type> ContextTypes => _contextTypes;

    internal void Add(Type contextType)
    {
        if (!_contextTypes.Contains(contextType))
        {
            _contextTypes.Add(contextType);
        }
    }

    /// <summary>The context that maps <paramref name="entityType"/>; resolved once, then cached.</summary>
    internal DbContext Resolve(IServiceProvider scope, Type entityType)
    {
        if (_contextByEntity.TryGetValue(entityType, out var known))
        {
            return (DbContext)scope.GetRequiredService(known);
        }

        var owners = _contextTypes
            .Select(type => (Type: type, Context: (DbContext)scope.GetRequiredService(type)))
            .Where(c => c.Context.Model.FindEntityType(entityType) is not null)
            .ToList();

        if (owners.Count != 1)
        {
            throw new InvalidOperationException(owners.Count == 0
                ? $"No registered module DbContext maps {entityType.Name}. Register it with AddModuleDbContext."
                : $"{entityType.Name} is mapped by more than one module DbContext ({string.Join(", ", owners.Select(o => o.Type.Name))}).");
        }

        _contextByEntity[entityType] = owners[0].Type;
        return owners[0].Context;
    }
}

/// <summary>Per-request access to the context that owns an entity.</summary>
public interface IDbContextResolver
{
    DbContext ContextFor<TEntity>()
        where TEntity : class;
}

internal sealed class DbContextResolver : IDbContextResolver
{
    private readonly DbContextRegistry _registry;
    private readonly IServiceProvider _scope;

    public DbContextResolver(DbContextRegistry registry, IServiceProvider scope)
    {
        _registry = registry;
        _scope = scope;
    }

    public DbContext ContextFor<TEntity>()
        where TEntity : class =>
        _registry.Resolve(_scope, typeof(TEntity));
}
