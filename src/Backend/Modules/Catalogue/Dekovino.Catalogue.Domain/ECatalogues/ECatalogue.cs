using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.Catalogue.Domain.ECatalogues;

/// <summary>
/// An uploaded catalogue PDF of one client, filed under a category and brand.
/// Products can belong to it; Brand Management lists a brand's catalogues with
/// their product counts.
/// </summary>
public sealed class ECatalogue : CatalogueEntity, ITenantOwned
{
    public const int NameMaxLength = 200;

    private ECatalogue()
    {
        Code = string.Empty;
        Name = string.Empty;
        FileKey = string.Empty;
    }

    public Guid TenantId { get; set; }

    public Guid ClientId => TenantId;

    public string Code { get; private set; }

    public string Name { get; private set; }

    public Guid CategoryId { get; private set; }

    public Guid BrandId { get; private set; }

    public string FileKey { get; private set; }

    public long SizeBytes { get; private set; }

    public static ECatalogue Upload(string code, Guid clientId, Guid categoryId, Guid brandId, string name, string fileKey, long sizeBytes)
    {
        if (clientId == Guid.Empty || categoryId == Guid.Empty || brandId == Guid.Empty)
        {
            throw new DomainException("Choose a client, category and brand.", CatalogueErrors.Required);
        }

        return new ECatalogue
        {
            Id = Guid.CreateVersion7(),
            TenantId = clientId,
            Code = Text.Required(code, CodeMaxLength, "Code"),
            Name = Text.Required(name, NameMaxLength, "Name"),
            CategoryId = categoryId,
            BrandId = brandId,
            FileKey = Text.Required(fileKey, FileKeyMaxLength, "File"),
            SizeBytes = sizeBytes > 0 ? sizeBytes : throw new DomainException("The file is empty.", CatalogueErrors.InvalidNumber),
        };
    }
}
