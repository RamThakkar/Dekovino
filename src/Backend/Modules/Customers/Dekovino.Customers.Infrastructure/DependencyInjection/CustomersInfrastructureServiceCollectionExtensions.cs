using Dekovino.BuildingBlocks.Abstractions.Privacy;
using Dekovino.BuildingBlocks.Abstractions.Messaging;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Configuration;
using Dekovino.BuildingBlocks.Persistence.EFCore.DependencyInjection;
using Dekovino.BuildingBlocks.Persistence.EFCore.HealthChecks;
using Dekovino.Customers.Application;
using Dekovino.Customers.Application.Accounts;
using Dekovino.Customers.Application.Auth;
using Dekovino.Customers.Infrastructure.Accounts;
using Dekovino.Customers.Infrastructure.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;

namespace Dekovino.Customers.Infrastructure.DependencyInjection;

public static class CustomersInfrastructureServiceCollectionExtensions
{
    /// <summary>Module name for <c>ConnectionStrings:Customers</c> (falls back to <c>Default</c>).</summary>
    public const string ModuleName = "Customers";

    public static IServiceCollection AddCustomersInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        var connectionString = configuration.GetModuleConnectionString(ModuleName);

        services.AddDbContext<CustomersDbContext>((sp, options) =>
        {
            options.UsePlatformPostgres(connectionString, CustomersDbContext.Schema, configuration);
            options.AddInterceptors(sp.GetRequiredService<AuditSaveChangesInterceptor>());
        });

        services.AddModuleDbContext<CustomersDbContext>(configuration);
        services.AddScoped<IPersonalDataSource, Privacy.CustomerPersonalData>();
        services.AddScoped<ICustomersUnitOfWork, CustomersUnitOfWork>();
        services.AddScoped<ICustomerAccounts, IdentityCustomerAccounts>();
        services.AddSingleton<IOtpSender, QueuedOtpSender>();
        services.AddSingleton<IValidateOptions<CustomersOptions>, CustomersOptionsValidator>();
        services.AddHealthChecks().AddDbContextReadinessCheck<CustomersDbContext>();
        return services;
    }
}

/// <summary>Fails startup on unusable sign-in code settings, or a fixed code outside Development.</summary>
internal sealed class CustomersOptionsValidator(IHostEnvironment environment) : IValidateOptions<CustomersOptions>
{
    public ValidateOptionsResult Validate(string? name, CustomersOptions options)
    {
        ArgumentNullException.ThrowIfNull(options);
        var otp = options.Otp;
        var failures = new List<string>();
        if (otp is not { Length: >= 4 and <= 8, ExpiryMinutes: >= 1 and <= 30, MaxAttempts: >= 1 and <= 10, ResendSeconds: >= 0 and <= 600, MaxPerHour: >= 1 and <= 50 })
        {
            failures.Add("Customers:Otp needs Length 4-8, ExpiryMinutes 1-30, MaxAttempts 1-10, ResendSeconds 0-600 and MaxPerHour 1-50.");
        }

        if (otp.Channel is not (MessageChannel.Sms or MessageChannel.WhatsApp))
        {
            failures.Add("Customers:Otp:Channel must be Sms or WhatsApp.");
        }

        if (!otp.Message.Contains("{code}", StringComparison.Ordinal))
        {
            failures.Add("Customers:Otp:Message must contain {code}.");
        }

        if (!string.IsNullOrEmpty(otp.FixedCode)
            && (environment.IsProduction() || otp.FixedCode.Length != otp.Length || !otp.FixedCode.All(char.IsAsciiDigit)))
        {
            failures.Add("Customers:Otp:FixedCode is not allowed in Production and must be Length digits.");
        }

        return failures.Count == 0 ? ValidateOptionsResult.Success : ValidateOptionsResult.Fail(failures);
    }
}
