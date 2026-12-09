using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Ordering.Domain.Orders;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace Dekovino.Ordering.Application.Orders;

public sealed class PlaceOrderRequestValidator : AbstractValidator<PlaceOrderRequest>
{
    internal const string MoneyMessage = "Enter an amount up to ₹10 crore with at most 2 decimals.";

    public PlaceOrderRequestValidator()
    {
        RuleFor(x => x.ClientId).NotEmpty();
        RuleFor(x => x.Route).IsInEnum();
        RuleFor(x => x.DealerId).NotEmpty().When(x => x.Route == OrderRoute.Dealer).WithMessage("Choose the dealer.");
        RuleFor(x => x.DealerId).Null().When(x => x.Route == OrderRoute.Direct).WithMessage("Direct orders have no dealer.");
        RuleFor(x => x.ProductId).NotEmpty();
        RuleFor(x => x.Quantity).InclusiveBetween(1, 1_000_000);
        RuleFor(x => x.CustomerName).NotEmpty().MaximumLength(Order.NameMaxLength);
        RuleFor(x => x.CustomerMobile).Must(PhoneNumber.IsValid).When(x => !string.IsNullOrWhiteSpace(x.CustomerMobile))
            .WithMessage("Enter a phone number with 10 to 15 digits.");
        RuleFor(x => x.DeliveryAddress).NotEmpty().MaximumLength(Order.AddressMaxLength);
        RuleFor(x => x.DeliveryPincode).Must(Pincode.IsValid).WithMessage("Enter a 6-digit pincode not starting with 0.");
        RuleFor(x => x.Total).GreaterThan(0).Must(t => Money.HasValidScale(t!.Value)).WithMessage(MoneyMessage).When(x => x.Total is not null);
        RuleFor(x => x.Finish).MaximumLength(100);
        RuleFor(x => x.CustomerUserId).Null().WithMessage("Only the customer app links an order to a customer account.");
    }
}

public sealed class SetQuoteRequestValidator : AbstractValidator<SetQuoteRequest>
{
    public SetQuoteRequestValidator() => RuleFor(x => x.Total).GreaterThan(0).Must(Money.HasValidScale).WithMessage(PlaceOrderRequestValidator.MoneyMessage);
}

public sealed class ConfirmOrderRequestValidator : AbstractValidator<ConfirmOrderRequest>
{
    public ConfirmOrderRequestValidator(IOptions<OrderingOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        RuleFor(x => x.Quantity).InclusiveBetween(1, 1_000_000);
        RuleFor(x => x.DeliveryDays).InclusiveBetween(1, options.Value.MaxDeliveryDays);
        RuleFor(x => x.Total).GreaterThan(0).Must(t => Money.HasValidScale(t!.Value)).WithMessage(PlaceOrderRequestValidator.MoneyMessage).When(x => x.Total is not null);
    }
}

public sealed class UploadChallanRequestValidator : AbstractValidator<UploadChallanRequest>
{
    public UploadChallanRequestValidator() => RuleFor(x => x.UploadKey).NotEmpty().MaximumLength(512);
}

public sealed class ChangeOrderStatusRequestValidator : AbstractValidator<ChangeOrderStatusRequest>
{
    public ChangeOrderStatusRequestValidator()
    {
        RuleFor(x => x.Status).IsInEnum();
        RuleFor(x => x.Note).MaximumLength(Order.NoteMaxLength);
    }
}
