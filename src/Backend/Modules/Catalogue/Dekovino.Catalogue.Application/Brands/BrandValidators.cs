using Dekovino.Catalogue.Domain.Brands;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace Dekovino.Catalogue.Application.Brands;

public sealed class RegisterBrandRequestValidator : AbstractValidator<RegisterBrandRequest>
{
    public RegisterBrandRequestValidator(IOptions<CatalogueOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        var max = options.Value.MaxCategoriesPerBrand;

        RuleFor(x => x.Name).NotEmpty().MaximumLength(Brand.NameMaxLength);
        RuleFor(x => x.CategoryIds).NotEmpty().WithMessage("Choose at least one product category.")
            .Must(c => c is null || c.Count <= max).WithMessage($"Choose at most {max} categories.");
        RuleFor(x => x.OnboardedOn).NotEmpty();
        RuleFor(x => x.AccessValidTill).NotEmpty()
            .GreaterThanOrEqualTo(x => x.OnboardedOn).WithMessage("The access validity date cannot be before the onboarding date.");
        RuleFor(x => x.ThumbnailUploadKey).MaximumLength(Brand.FileKeyMaxLength);
    }
}

public sealed class ActivateBrandRequestValidator : AbstractValidator<ActivateBrandRequest>
{
    public ActivateBrandRequestValidator()
    {
        RuleFor(x => x.AccessValidTill).NotEmpty();
    }
}
