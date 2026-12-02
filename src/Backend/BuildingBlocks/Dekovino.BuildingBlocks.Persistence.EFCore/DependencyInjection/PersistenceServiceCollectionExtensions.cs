using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Persistence.EFCore.Repositories;
using Dekovino.BuildingBlocks.Persistence.EFCore.UnitOfWork;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.BuildingBlocks.Persistence.EFCore.DependencyInjection;

/// <summary>
/// Registration helpers that wire a module's DbContext so that the generic
/// repository and unit of work all resolve the SAME scoped context instance.
/// </summary>
public static class PersistenceServiceCollectionExtensions
{
    /// <summary>
    /// Registers the base <see cref="DbContext"/> resolution and the unit of work
    /// for <typeparamref name="TContext"/>. Call AddDbContext for TContext
    /// separately (so the module controls the provider/options), then call this.
    /// </summary>
    public static IServiceCollection AddUnitOfWork<TContext>(this IServiceCollection services)
        where TContext : DbContext
    {
        // Expose the concrete module context as the base DbContext for the
        // generic Repository<T>, bound to the same scoped instance.
        services.AddScoped<DbContext>(sp => sp.GetRequiredService<TContext>());
        services.AddScoped<IUnitOfWork, EfUnitOfWork<TContext>>();
        return services;
    }

    /// <summary>
    /// Registers the open generic repositories so any aggregate gets a repository
    /// without a bespoke registration. Modules may still register specialized
    /// repositories that override the generic ones.
    /// </summary>
    public static IServiceCollection AddGenericRepositories(this IServiceCollection services)
    {
        services.AddScoped(typeof(IRepository<,>), typeof(Repository<,>));
        services.AddScoped(typeof(IReadRepository<,>), typeof(Repository<,>));
        services.AddScoped(typeof(IRepository<>), typeof(Repository<>));
        services.AddScoped(typeof(IReadRepository<>), typeof(Repository<>));
        return services;
    }
}
