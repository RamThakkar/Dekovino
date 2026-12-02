using Dekovino.BuildingBlocks.Identity.Entities;
using Dekovino.BuildingBlocks.Identity.Options;
using Dekovino.BuildingBlocks.Identity.Persistence;
using Dekovino.BuildingBlocks.Identity.Services;
using Dekovino.BuildingBlocks.Persistence.EFCore.Configuration;
using Dekovino.BuildingBlocks.Persistence.EFCore.HealthChecks;
using Microsoft.AspNetCore.Identity;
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
            options.UsePlatformSqlServer(connectionString, PlatformIdentityDbContext.Schema, configuration));
        services.AddHealthChecks().AddDbContextReadinessCheck<PlatformIdentityDbContext>();

        services.AddOptions<IdentityTokenOptions>()
            .Bind(configuration.GetSection(IdentityTokenOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.AddOptions<IdentityPolicyOptions>()
            .Bind(configuration.GetSection(IdentityPolicyOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();
        var policy = configuration.GetSection(IdentityPolicyOptions.SectionName).Get<IdentityPolicyOptions>()
            ?? new IdentityPolicyOptions();

        services.AddIdentityCore<ApplicationUser>(options =>
            {
                options.Password.RequiredLength = policy.PasswordMinLength;
                options.Password.RequireNonAlphanumeric = policy.PasswordRequireSymbol;
                options.Password.RequireDigit = policy.PasswordRequireDigit;
                options.Password.RequireUppercase = policy.PasswordRequireUppercase;
                options.Password.RequireLowercase = policy.PasswordRequireLowercase;
                options.User.RequireUniqueEmail = true;
                options.Lockout.AllowedForNewUsers = true;
                options.Lockout.MaxFailedAccessAttempts = policy.MaxFailedSignInAttempts;
                options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(policy.LockoutMinutes);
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
