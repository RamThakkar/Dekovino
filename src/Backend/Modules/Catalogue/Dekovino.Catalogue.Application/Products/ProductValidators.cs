using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Catalogue.Domain.Products;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace Dekovino.Catalogue.Application.Products;

public sealed class SaveProductRequestValidator : AbstractValidator<SaveProductRequest>
{
    public SaveProductRequestValidator(IOptions<CatalogueOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        var maxFinishes = options.Value.MaxFinishesPerProduct;

        RuleFor(x => x.CategoryId).NotEmpty();
        RuleFor(x => x.BrandId).NotEmpty();
        RuleFor(x => x.Name).NotEmpty().MaximumLength(Product.NameMaxLength);
        RuleFor(x => x.DesignCode).NotEmpty().MaximumLength(Product.DesignCodeMaxLength);
        RuleFor(x => x.Group).MaximumLength(Product.GroupMaxLength);
        RuleFor(x => x.Description).MaximumLength(Product.DescriptionMaxLength);
        RuleFor(x => x.Dimensions).MaximumLength(Product.DimensionsMaxLength);
        RuleFor(x => x.Finishes).Must(f => f is null || f.Count <= maxFinishes).WithMessage($"At most {maxFinishes} finishes.");
        RuleForEach(x => x.Finishes).MaximumLength(Product.FinishMaxLength);
        RuleFor(x => x.Quantity).GreaterThanOrEqualTo(0).When(x => x.Quantity is not null);
        RuleFor(x => x.Status).IsInEnum();

        RuleFor(x => x.DiscountValue).NotNull().When(x => x.DiscountType is not null)
            .WithMessage("Enter the discount value.");
        RuleFor(x => x.DiscountType).NotNull().When(x => x.DiscountValue is not null)
            .WithMessage("Choose percentage or amount.");
        RuleFor(x => x.DiscountValue)
            .Must((x, value) => Discount.IsValid(x.DiscountType!.Value, value!.Value))
            .When(x => x.DiscountType is not null && x.DiscountValue is not null)
            .WithMessage("A discount is 0 or more, and a percentage is at most 100.");

        RuleFor(x => x.ImageUploadKey).MaximumLength(Product.FileKeyMaxLength);
        RuleFor(x => x.ThumbnailUploadKey).MaximumLength(Product.FileKeyMaxLength);
    }
}
