using System.Text.RegularExpressions;
using Dekovino.Catalogue.Domain.Banners;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace Dekovino.Catalogue.Application.Banners;

public sealed class SaveBannerRequestValidator : AbstractValidator<SaveBannerRequest>
{
    public SaveBannerRequestValidator(IOptions<CatalogueOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        var link = new Regex(options.Value.BannerLinkPattern, RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(100));

        RuleFor(x => x.Name).NotEmpty().MaximumLength(Banner.NameMaxLength);
        RuleFor(x => x.Description).MaximumLength(Banner.DescriptionMaxLength);
        RuleFor(x => x.ActionLabel).MaximumLength(Banner.ActionLabelMaxLength);
        RuleFor(x => x.Link).MaximumLength(Banner.LinkMaxLength)
            .Must(l => l is null || link.IsMatch(l)).When(x => !string.IsNullOrWhiteSpace(x.Link))
            .WithMessage("Use an internal storefront link such as #catalogue.");
        RuleFor(x => x.Sequence).GreaterThanOrEqualTo(1);
        RuleFor(x => x.Status).IsInEnum();
        RuleFor(x => x.ImageUploadKey).MaximumLength(Banner.FileKeyMaxLength);
    }
}
