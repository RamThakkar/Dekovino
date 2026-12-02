using Dekovino.BuildingBlocks.Identity.Entities;
using Dekovino.BuildingBlocks.Identity.Options;
using Dekovino.BuildingBlocks.Identity.Persistence;
using Dekovino.BuildingBlocks.Identity.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.BuildingBlocks.Identity.DependencyInjection;

/// <summary>
/// Registers the Identity store, ASP.NET Core Identity (password login), the token
/// service, permission resolver and seeder. Pair with AddPlatformSecurity (which
/// configures JWT validation) — this block ISSUES the tokens that block validates.
/// </summary>
public static class IdentityServiceCollectionExtensions
{
    public const string ConnectionStringName = "IdentityDb";

    public static IServiceCollection AddPlatformIdentity(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);

        var connectionString = configuration.GetConnectionString(ConnectionStringName)
            ?? configuration.GetConnectionString("SuperAdminDb") // identity can share the DB (own schema)
            ?? throw new InvalidOperationException("No connection string for Identity ('IdentityDb' or 'SuperAdminDb').");

        services.AddDbContext<PlatformIdentityDbContext>(options =>
            options.UseSqlServer(connectionString, sql =>
            {
                sql.MigrationsHistoryTable("__EFMigrationsHistory", PlatformIdentityDbContext.Schema);
                sql.EnableRetryOnFailure(5, TimeSpan.FromSeconds(10), null);
            }));

        services.AddOptions<IdentityTokenOptions>()
            .Bind(configuration.GetSection(IdentityTokenOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.AddIdentityCore<ApplicationUser>(options =>
            {
                options.Password.RequiredLength = 12;
                options.Password.RequireNonAlphanumeric = true;
                options.User.RequireUniqueEmail = true;
                options.Lockout.MaxFailedAccessAttempts = 5;
                options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
            })
            .AddRoles<ApplicationRole>()
            .AddEntityFrameworkStores<PlatformIdentityDbContext>()
            .AddDefaultTokenProviders();

        services.AddScoped<IPermissionResolver, PermissionResolver>();
        services.AddScoped<ITokenService, TokenService>();
        services.AddScoped<IdentitySeeder>();

        return services;
    }
}
