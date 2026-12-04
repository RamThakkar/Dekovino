using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Persistence.EFCore.Codes;
using Dekovino.BuildingBlocks.Persistence.EFCore.Modules;
using Dekovino.BuildingBlocks.Persistence.EFCore.Repositories;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Dekovino.BuildingBlocks.Persistence.EFCore.DependencyInjection;

/// <summary>
/// Wires a module's DbContext into the shared persistence building blocks.
/// Call <c>AddDbContext&lt;TContext&gt;</c> first (the module picks provider and
/// interceptors), then <see cref="AddModuleDbContext{TContext}"/>, then register the
/// module's unit of work (<c>services.AddScoped&lt;IPartnersUnitOfWork, PartnersUnitOfWork&gt;()</c>).
/// </summary>
public static class PersistenceServiceCollectionExtensions
{
    /// <summary>
    /// Registers <typeparamref name="TContext"/> with the repository registry and adds
    /// the open generic repositories and the code generator (once per host).
    /// </summary>
    public static IServiceCollection AddModuleDbContext<TContext>(this IServiceCollection services, IConfiguration configuration)
        where TContext : DbContext
    {
        ArgumentNullException.ThrowIfNull(services);
        ArgumentNullException.ThrowIfNull(configuration);

        Registry(services).Add(typeof(TContext));

        services.TryAddScoped<IDbContextResolver, DbContextResolver>();
        services.TryAddScoped(typeof(IRepository<,>), typeof(Repository<,>));
        services.TryAddScoped(typeof(IReadRepository<,>), typeof(Repository<,>));
        services.TryAddScoped(typeof(IRepository<>), typeof(Repository<>));
        services.TryAddScoped(typeof(IReadRepository<>), typeof(Repository<>));

        services.AddCodeGenerator(configuration);
        return services;
    }

    private static DbContextRegistry Registry(IServiceCollection services)
    {
        var existing = services.FirstOrDefault(d => d.ServiceType == typeof(DbContextRegistry))?.ImplementationInstance;
        if (existing is DbContextRegistry registry)
        {
            return registry;
        }

        registry = new DbContextRegistry();
        services.AddSingleton(registry);
        return registry;
    }
}
