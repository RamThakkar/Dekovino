using Dekovino.Partners.Domain;
using Dekovino.Partners.Domain.Clients;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Dekovino.Partners.Infrastructure.Persistence.Configurations;

internal sealed class ClientConfiguration : IEntityTypeConfiguration<Client>
{
    public void Configure(EntityTypeBuilder<Client> builder)
    {
        builder.MapPartner("Clients");
        builder.Property(c => c.Email).IsRequired();
        builder.Property(c => c.EnquiryMobile).HasMaxLength(Partner.PhoneMaxLength).IsUnicode(false);
        builder.Property(c => c.SalesMobile).HasMaxLength(Partner.PhoneMaxLength).IsUnicode(false);

        builder.HasMany(c => c.Dealers).WithOne().HasForeignKey(d => d.TenantId).OnDelete(DeleteBehavior.Restrict);
        builder.Navigation(c => c.Dealers).UsePropertyAccessMode(PropertyAccessMode.Field);

        builder.HasIndex(c => c.Email).IsUnique().HasFilter("\"IsDeleted\" = false").HasDatabaseName("UX_Clients_Email_Active");
        builder.HasIndex(c => c.Name).HasDatabaseName("IX_Clients_Name");
    }
}
