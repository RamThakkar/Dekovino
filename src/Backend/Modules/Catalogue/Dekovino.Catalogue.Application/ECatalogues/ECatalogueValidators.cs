using Dekovino.Catalogue.Domain.ECatalogues;
using FluentValidation;

namespace Dekovino.Catalogue.Application.ECatalogues;

public sealed class UploadECatalogueRequestValidator : AbstractValidator<UploadECatalogueRequest>
{
    public UploadECatalogueRequestValidator()
    {
        RuleFor(x => x.CategoryId).NotEmpty();
        RuleFor(x => x.BrandId).NotEmpty();
        RuleFor(x => x.UploadKey).NotEmpty().MaximumLength(ECatalogue.FileKeyMaxLength);
        RuleFor(x => x.Name).MaximumLength(ECatalogue.NameMaxLength);
    }
}
