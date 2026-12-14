using Dekovino.Billing.Contracts;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Marketing.Contracts;
using Dekovino.Ordering.Application.Orders;
using Dekovino.Ordering.Domain.Carts;
using Dekovino.Ordering.Domain.Orders;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace Dekovino.Ordering.Application.Customers;

/// <summary>A cart line. <see cref="IsAvailable"/> is false once the design can no longer be bought (checkout refuses it).</summary>
public sealed record CartLineDto(
    Guid ProductId, string Name, string DesignCode, string BrandName, Uri ThumbnailUrl, IReadOnlyList<string> Finishes, string? Finish, int Quantity,
    bool IsAvailable);

/// <summary>"N designs · M items"; there is no total until the orders are quoted ("Quote pending").</summary>
public sealed record CartDto(IReadOnlyList<CartLineDto> Lines, int DesignCount, int ItemCount);

public sealed record SetCartLineRequest(int Quantity, string? Finish);

/// <summary>A delivery address typed at checkout (for the customer or someone else).</summary>
public sealed record CheckoutAddress(string RecipientName, string RecipientMobile, string Line, string? City, string? State, string Pincode);

/// <summary>Checkout: deliver to a saved address (<see cref="AddressId"/>) or the one given; the terms must be accepted.</summary>
public sealed record CheckoutRequest(Guid? AddressId, CheckoutAddress? Address, bool AcceptTerms);

/// <summary>
/// An order in "My orders". <see cref="Awaiting"/> <c>Customer</c> is "Make payment". The
/// delivery challan appears once delivered.
/// </summary>
public sealed record CustomerOrderDto(
    Guid Id,
    string Code,
    OrderStatus Status,
    AwaitingParty Awaiting,
    OrderRoute Route,
    Guid ProductId,
    string ProductName,
    string DesignCode,
    string? BrandName,
    string? Finish,
    int Quantity,
    int? ConfirmedQuantity,
    int? DeliveryDays,
    decimal? Total,
    string? PromoCode,
    decimal? DiscountAmount,
    decimal? AmountPaid,
    string Currency,
    string RecipientName,
    string? RecipientMobile,
    string DeliveryAddress,
    string DeliveryPincode,
    DateTimeOffset PlacedAtUtc,
    DateTimeOffset StatusChangedAtUtc,
    IReadOnlyList<OrderHistoryDto> History,
    Uri? ChallanUrl,
    bool NeedsReconfirmation = false,
    DateTimeOffset? ConfirmationExpiresAtUtc = null);

/// <summary>What the customer will pay: the quoted total, the promo code's discount, and the codes that apply.</summary>
public sealed record PaymentQuoteDto(
    Guid OrderId, int ConfirmedQuantity, int DeliveryDays, decimal Total, string? PromoCode, decimal Discount, decimal Payable, string Currency,
    IReadOnlyList<PromoOffer> Offers);

/// <summary>
/// Pay a confirmed order: accept the confirmed quantity and the terms, optionally with a promo
/// code; <see cref="Invoice"/>: the customer's choices for the tax invoice (state, and a business with its GSTIN).
/// </summary>
public sealed record PayOrderRequest(string? PromoCode, bool AcceptTerms, TaxInvoiceDetails? Invoice = null);

public sealed class SetCartLineRequestValidator : AbstractValidator<SetCartLineRequest>
{
    public SetCartLineRequestValidator(IOptions<OrderingOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        RuleFor(x => x.Quantity).InclusiveBetween(1, options.Value.MaxLineQuantity);
        RuleFor(x => x.Finish).MaximumLength(CartLine.FinishMaxLength);
    }
}

public sealed class CheckoutRequestValidator : AbstractValidator<CheckoutRequest>
{
    public CheckoutRequestValidator()
    {
        RuleFor(x => x.AcceptTerms).Equal(true).WithMessage("Accept the terms and conditions to place the order.");
        RuleFor(x => x).Must(x => (x.AddressId is null) != (x.Address is null))
            .OverridePropertyName("address").WithMessage("Choose a saved address or enter one.");
        When(x => x.Address is not null, () =>
        {
            RuleFor(x => x.Address!.RecipientName).NotEmpty().MaximumLength(Order.NameMaxLength);
            RuleFor(x => x.Address!.RecipientMobile).NotEmpty().Must(PhoneNumber.IsValid).WithMessage("Enter a valid mobile number.");
            RuleFor(x => x.Address!.Line).NotEmpty().MaximumLength(300);
            RuleFor(x => x.Address!.City).MaximumLength(100);
            RuleFor(x => x.Address!.State).MaximumLength(100);
            RuleFor(x => x.Address!.Pincode).NotEmpty().Must(Pincode.IsValid).WithMessage("Enter a 6-digit pincode.");
        });
    }
}

public sealed class PayOrderRequestValidator : AbstractValidator<PayOrderRequest>
{
    public PayOrderRequestValidator()
    {
        RuleFor(x => x.AcceptTerms).Equal(true).WithMessage("Accept the confirmed quantity and the terms to pay.");
        RuleFor(x => x.PromoCode).MaximumLength(150);
        When(x => x.Invoice is not null, () =>
        {
            RuleFor(x => x.Invoice!.StateCode).Must(c => string.IsNullOrWhiteSpace(c) || GstStates.IsValidCode(c))
                .WithMessage("Choose the state from the list.");
            When(x => !string.IsNullOrWhiteSpace(x.Invoice!.Gstin) || !string.IsNullOrWhiteSpace(x.Invoice!.CompanyName)
                || !string.IsNullOrWhiteSpace(x.Invoice!.BillingAddress), () =>
            {
                RuleFor(x => x.Invoice!.Gstin).Must(Gstin.IsValid).WithMessage("Enter a valid 15-character GSTIN.");
                RuleFor(x => x.Invoice!.CompanyName).NotEmpty().WithMessage("Enter the registered business name.")
                    .MaximumLength(TaxInvoiceLimits.CompanyNameMaxLength);
                RuleFor(x => x.Invoice!.BillingAddress).NotEmpty().WithMessage("Enter the billing address.")
                    .MaximumLength(TaxInvoiceLimits.BillingAddressMaxLength);
            });
        });
    }
}
