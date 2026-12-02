using System.Reflection;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Codes;
using Dekovino.BuildingBlocks.Persistence.EFCore.Context;
using Dekovino.Catalogue.Application;
using Dekovino.Catalogue.Domain.Brands;
using Dekovino.Catalogue.Domain.Banners;
using Dekovino.Catalogue.Domain.Categories;
using Dekovino.Catalogue.Domain.ECatalogues;
using Dekovino.Catalogue.Domain.Products;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Catalogue.Infrastructure.Persistence;

/// <summary>
/// EF Core context for categories, brands, products, banners and e-catalogues, schema
/// "catalogue". Brands, products and e-catalogues are tenant-owned (per client); banners are platform-wide.
/// </summary>
public sealed class CatalogueDbContext : AuditableDbContext
{
    public const string Schema = "catalogue";

    public CatalogueDbContext(DbContextOptions<CatalogueDbContext> options, IClock clock, ICurrentUser currentUser)
        : base(options, clock, currentUser)
    {
    }

    public DbSet<Category> Categories => Set<Category>();

    public DbSet<Brand> Brands => Set<Brand>();

    public DbSet<Product> Products => Set<Product>();

    public DbSet<Banner> Banners => Set<Banner>();

    public DbSet<ECatalogue> ECatalogues => Set<ECatalogue>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);

        modelBuilder.HasDefaultSchema(Schema);
        modelBuilder.ApplyConfigurationsFromAssembly(Assembly.GetExecutingAssembly());
        modelBuilder.ApplyConfiguration(new AuditEntryConfiguration(ownsTable: false));
        modelBuilder.HasCodeSequence(CatalogueCodeKinds.Brand);
        modelBuilder.HasCodeSequence(CatalogueCodeKinds.Product);
        modelBuilder.HasCodeSequence(CatalogueCodeKinds.Banner);
        modelBuilder.HasCodeSequence(CatalogueCodeKinds.ECatalogue);

        ApplyGlobalConventions(modelBuilder);
        base.OnModelCreating(modelBuilder);
    }
}
