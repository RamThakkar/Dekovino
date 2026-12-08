using Dekovino.Partners.Domain;
using Dekovino.Partners.Domain.Dealers;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Dekovino.Partners.Infrastructure.Persistence.Configurations;

internal sealed class DealerConfiguration : IEntityTypeConfiguration<Dealer>
{
    public void Configure(EntityTypeBuilder<Dealer> builder)
    {
        builder.MapPartner("Dealers");
        builder.Ignore(d => d.ClientId);
        builder.Property(d => d.Mobile).HasMaxLength(Partner.PhoneMaxLength).IsUnicode(false).IsRequired();
        builder.Property(d => d.ReferenceCode).HasMaxLength(Dealer.ReferenceCodeMaxLength);
        builder.Property(d => d.Address).HasMaxLength(Dealer.AddressMaxLength);

        builder.HasIndex(d => d.Mobile).IsUnique().HasFilter("\"IsDeleted\" = false").HasDatabaseName("UX_Dealers_Mobile_Active");
        builder.HasIndex(d => new { d.TenantId, d.Name }).HasDatabaseName("IX_Dealers_Tenant_Name");

        // Brands are Catalogue brands (another module): stored by id, no cross-schema foreign key.
        builder.OwnsMany(d => d.Brands, brand =>
        {
            brand.ToTable("DealerBrands");
            brand.WithOwner().HasForeignKey("DealerId");
            brand.Property(b => b.BrandId).ValueGeneratedNever(); // part of the key, set by the app (else a new brand is saved as an update)
            brand.Property(b => b.ActivatedAtUtc);
            brand.Ignore(b => b.IsActive);
            brand.HasKey("DealerId", nameof(DealerBrand.BrandId));
            brand.HasIndex(b => b.BrandId).HasDatabaseName("IX_DealerBrands_BrandId");
        });
        builder.Navigation(d => d.Brands).UsePropertyAccessMode(PropertyAccessMode.Field);

        builder.OwnsMany(d => d.ServicePincodes, pincode =>
        {
            pincode.ToTable("DealerServicePincodes");
            pincode.WithOwner().HasForeignKey("DealerId");
            pincode.Property(p => p.Code).HasMaxLength(6).IsFixedLength().IsUnicode(false);
            pincode.HasKey("DealerId", nameof(DealerPincode.Code));
            pincode.HasIndex(p => p.Code).HasDatabaseName("IX_DealerServicePincodes_Code");
        });
        builder.Navigation(d => d.ServicePincodes).UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}
