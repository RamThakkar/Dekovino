using System.Reflection;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Codes;
using Dekovino.BuildingBlocks.Persistence.EFCore.Context;
using Dekovino.Catalogue.Application;
using Dekovino.Catalogue.Domain.Brands;
using Dekovino.Catalogue.Domain.Categories;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Catalogue.Infrastructure.Persistence;

/// <summary>EF Core context for categories and brands, schema "catalogue". Brands are tenant-owned.</summary>
public sealed class CatalogueDbContext : AuditableDbContext
{
    public const string Schema = "catalogue";

    public CatalogueDbContext(DbContextOptions<CatalogueDbContext> options, IClock clock, ICurrentUser currentUser)
        : base(options, clock, currentUser)
    {
    }

    public DbSet<Category> Categories => Set<Category>();

    public DbSet<Brand> Brands => Set<Brand>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);

        modelBuilder.HasDefaultSchema(Schema);
        modelBuilder.ApplyConfigurationsFromAssembly(Assembly.GetExecutingAssembly());
        modelBuilder.ApplyConfiguration(new AuditEntryConfiguration(ownsTable: false));
        modelBuilder.HasCodeSequence(CatalogueCodeKinds.Brand);

        ApplyGlobalConventions(modelBuilder);
        base.OnModelCreating(modelBuilder);
    }
}
