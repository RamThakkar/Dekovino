using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Marketing.Domain.Promotions;
using FluentValidation;

namespace Dekovino.Marketing.Application.Promotions;

public sealed class SavePromotionRequestValidator : AbstractValidator<SavePromotionRequest>
{
    public SavePromotionRequestValidator()
    {
        RuleFor(x => x.ClientId).NotEmpty();
        RuleFor(x => x.Name).NotEmpty().MaximumLength(Promotion.NameMaxLength);
        RuleFor(x => x.DiscountType).IsInEnum();
        RuleFor(x => x.DiscountValue).Must((x, v) => Discount.IsValid(x.DiscountType, v))
            .WithMessage(Discount.InvalidMessage);
        RuleFor(x => x.DiscountValue).GreaterThan(0)
            .WithMessage("A promo code or discounted range needs a discount of more than 0.");
        RuleFor(x => x.ValidTill).NotEmpty();
        RuleFor(x => x.Condition).MaximumLength(Promotion.ConditionMaxLength);
        RuleFor(x => x.CategoryId).NotEmpty();
        RuleFor(x => x.BrandId).NotEmpty();
        RuleFor(x => x.ProductId).NotEmpty();
    }
}
