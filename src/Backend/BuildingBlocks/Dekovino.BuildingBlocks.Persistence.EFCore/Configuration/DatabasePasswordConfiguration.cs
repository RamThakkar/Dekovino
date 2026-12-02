using System.Data.Common;
using Microsoft.Extensions.Configuration;

namespace Dekovino.BuildingBlocks.Persistence.EFCore.Configuration;

/// <summary>
/// Keeps the database password out of connection strings in deployed environments.
/// <para>
/// Terraform passes connection strings without a password and injects the
/// RDS-managed password as the secret <c>Database__Password</c>. Calling
/// <see cref="AddDatabasePassword"/> once at host startup, before services are
/// registered, adds that password to every <c>ConnectionStrings:*</c> entry.
/// Locally the setting is absent and connection strings are used as they are.
/// </para>
/// </summary>
public static class DatabasePasswordConfiguration
{
    public const string PasswordKey = "Database:Password";

    public static IConfigurationManager AddDatabasePassword(this IConfigurationManager configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);

        var password = configuration[PasswordKey];
        if (string.IsNullOrEmpty(password))
        {
            return configuration;
        }

        var withPassword = new Dictionary<string, string?>(StringComparer.OrdinalIgnoreCase);
        foreach (var connectionString in configuration.GetSection("ConnectionStrings").GetChildren())
        {
            if (string.IsNullOrWhiteSpace(connectionString.Value))
            {
                continue;
            }

            // DbConnectionStringBuilder quotes the value correctly if it contains ';' or '='.
            var builder = new DbConnectionStringBuilder { ConnectionString = connectionString.Value };
            builder["Password"] = password;
            withPassword[$"ConnectionStrings:{connectionString.Key}"] = builder.ConnectionString;
        }

        // Added last, so these values override the password-less originals.
        configuration.AddInMemoryCollection(withPassword);
        return configuration;
    }
}
