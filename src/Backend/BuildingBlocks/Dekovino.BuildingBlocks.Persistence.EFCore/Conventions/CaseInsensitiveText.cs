using Microsoft.EntityFrameworkCore;

namespace Dekovino.BuildingBlocks.Persistence.EFCore.Conventions;

/// <summary>
/// Case-insensitive text for every string column (PostgreSQL's <c>citext</c> extension), so
/// searches, lookups and unique indexes ignore letter case, as users expect: "Oak" finds
/// "oak", a promo code matches in any case, an email can't be registered twice in two cases.
/// Secrets, hashes, tokens and JSON documents keep case-sensitive <c>text</c>.
/// </summary>
public static class CaseInsensitiveText
{
    public const string ColumnType = "citext";

    private static readonly string[] CaseSensitiveSuffixes = ["Hash", "Stamp", "Json", "Token", "Secret"];

    /// <summary>Call at the end of OnModelCreating, after the entity configuration.</summary>
    public static ModelBuilder UseCaseInsensitiveText(this ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);
        modelBuilder.HasPostgresExtension(ColumnType);
        foreach (var entityType in modelBuilder.Model.GetEntityTypes())
        {
            foreach (var property in entityType.GetDeclaredProperties().Where(p => p.ClrType == typeof(string)).ToList())
            {
                if (property.GetColumnType() is null
                    && !CaseSensitiveSuffixes.Any(suffix => property.Name.EndsWith(suffix, StringComparison.Ordinal)))
                {
                    property.SetColumnType(ColumnType);
                }
            }
        }

        return modelBuilder;
    }
}
