using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Partners.Domain;
using FluentValidation;

namespace Dekovino.Partners.Application.Common;

/// <summary>Field rules shared by client and dealer requests (and their import rows).</summary>
public static class PartnerValidation
{
    public static IRuleBuilderOptions<T, string?> PartnerName<T>(this IRuleBuilder<T, string?> rule) =>
        rule.NotEmpty().MaximumLength(Partner.NameMaxLength);

    public static IRuleBuilderOptions<T, string?> PartnerEmail<T>(this IRuleBuilder<T, string?> rule) =>
        rule.MaximumLength(Partner.EmailMaxLength).EmailAddress();

    public static IRuleBuilderOptions<T, string?> Phone<T>(this IRuleBuilder<T, string?> rule) =>
        rule.Must(v => string.IsNullOrWhiteSpace(v) || PhoneNumber.IsValid(v))
            .WithMessage("Enter a phone number with 10 digits.");

    public static IRuleBuilderOptions<T, string?> Gst<T>(this IRuleBuilder<T, string?> rule) =>
        rule.Must(v => string.IsNullOrWhiteSpace(v) || Gstin.IsValid(v))
            .WithMessage("Enter a valid 15-character GSTIN.");

    /// <summary>A client's GST number is required and must be a valid GSTIN (dealers may leave it empty).</summary>
    public static IRuleBuilderOptions<T, string?> RequiredGst<T>(this IRuleBuilder<T, string?> rule) =>
        rule.NotEmpty().WithMessage("Enter the GST number.").Gst();

    /// <summary>The end date, when given, is on or after the onboarding date.</summary>
    public static IRuleBuilderOptions<T, DateOnly?> NotBefore<T>(this IRuleBuilder<T, DateOnly?> rule, Func<T, DateOnly?> start) =>
        rule.Must((model, end) => end is null || start(model) is not { } from || end >= from)
            .WithMessage("The access end date cannot be before the onboarding date.");
}

public sealed class RenewAccessRequestValidator : AbstractValidator<RenewAccessRequest>
{
    public RenewAccessRequestValidator()
    {
        RuleFor(x => x.AccessValidTill).NotEmpty();
    }
}

public sealed class SetPasswordRequestValidator : AbstractValidator<SetPasswordRequest>
{
    public SetPasswordRequestValidator()
    {
        // Strength rules are the Identity password policy (IdentityPolicy), checked when the password is set.
        RuleFor(x => x.Password).NotEmpty().MaximumLength(128);
    }
}
