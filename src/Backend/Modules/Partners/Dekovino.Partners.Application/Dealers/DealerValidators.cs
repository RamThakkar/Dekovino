using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Partners.Application.Common;
using Dekovino.Partners.Domain.Dealers;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace Dekovino.Partners.Application.Dealers;

internal static class DealerRules
{
    public const int MaxBrands = 50;
    public const int MaxPincodes = 500;

    public static void Pincodes<T>(this IRuleBuilderInitial<T, IReadOnlyList<string>> rule) =>
        rule.NotEmpty().WithMessage("Add at least one service pincode.")
            .Must(p => p is null || p.Count <= MaxPincodes).WithMessage($"At most {MaxPincodes} pincodes.")
            .Must(p => p is null || p.All(Pincode.IsValid)).WithMessage("Every pincode must be 6 digits and not start with 0.");
}

public sealed class OnboardDealerRequestValidator : AbstractValidator<OnboardDealerRequest>
{
    public OnboardDealerRequestValidator()
    {
        RuleFor(x => x.Name).PartnerName();
        RuleFor(x => x.Mobile).NotEmpty().Phone();
        RuleFor(x => x.Email).PartnerEmail().When(x => !string.IsNullOrWhiteSpace(x.Email));
        RuleFor(x => x.ReferenceCode).MaximumLength(Dealer.ReferenceCodeMaxLength);
        RuleFor(x => x.Address).MaximumLength(Dealer.AddressMaxLength);
        RuleFor(x => x.Gst).Gst();
        RuleFor(x => x.BrandIds).NotEmpty().WithMessage("Select at least one brand.")
            .Must(b => b is null || b.Count <= DealerRules.MaxBrands);
        RuleFor(x => x.ServicePincodes).Pincodes();
        RuleFor(x => x.OnboardedOn).NotEmpty();
        RuleFor(x => x.AccessValidTill).NotBefore(x => x.OnboardedOn);
        RuleFor(x => x.Password).MaximumLength(128);
        RuleFor(x => x.IdProofUploadKey).MaximumLength(512);
    }
}

public sealed class UpdateDealerRequestValidator : AbstractValidator<UpdateDealerRequest>
{
    public UpdateDealerRequestValidator()
    {
        RuleFor(x => x.Name).PartnerName();
        RuleFor(x => x.Mobile).NotEmpty().Phone();
        RuleFor(x => x.Email).PartnerEmail().When(x => !string.IsNullOrWhiteSpace(x.Email));
        RuleFor(x => x.ReferenceCode).MaximumLength(Dealer.ReferenceCodeMaxLength);
        RuleFor(x => x.Address).MaximumLength(Dealer.AddressMaxLength);
        RuleFor(x => x.Gst).Gst();
        RuleFor(x => x.BrandIds).NotEmpty().WithMessage("Select at least one brand.")
            .Must(b => b is null || b.Count <= DealerRules.MaxBrands);
        RuleFor(x => x.ServicePincodes).Pincodes();
        RuleFor(x => x.OnboardedOn).NotEmpty();
        RuleFor(x => x.AccessValidTill).NotBefore(x => x.OnboardedOn);
        RuleFor(x => x.IdProofUploadKey).MaximumLength(512);
    }
}

public sealed class ImportDealersRequestValidator : AbstractValidator<ImportDealersRequest>
{
    public ImportDealersRequestValidator(IOptions<PartnersOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        var max = options.Value.ImportMaxRows;

        RuleFor(x => x.Rows).NotNull()
            .Must(rows => rows is { Count: > 0 } && rows.Count <= max)
            .WithMessage($"Import between 1 and {max} rows.");

        RuleForEach(x => x.Rows).ChildRules(row =>
        {
            row.RuleFor(r => r.Name).PartnerName();
            row.RuleFor(r => r.Brands).NotEmpty().WithMessage("Give at least one brand.")
                .Must(b => b is null || b.Count <= DealerRules.MaxBrands).WithMessage($"Give at most {DealerRules.MaxBrands} brands.");
            row.RuleForEach(r => r.Brands).NotEmpty().MaximumLength(100);
            row.RuleFor(r => r.Mobile).NotEmpty().Phone();
            row.RuleFor(r => r.Email).PartnerEmail().When(r => !string.IsNullOrWhiteSpace(r.Email));
            row.RuleFor(r => r.ReferenceCode).MaximumLength(Dealer.ReferenceCodeMaxLength);
            row.RuleFor(r => r.Address).MaximumLength(Dealer.AddressMaxLength);
            row.RuleFor(r => r.Gst).Gst();
            row.RuleFor(r => r.ServicePincodes).Pincodes();
            row.RuleFor(r => r.AccessValidTill).NotBefore(r => r.OnboardedOn);
        });

        RuleFor(x => x.Rows)
            .Must(rows => rows is null || rows
                .Where(r => PhoneNumber.IsValid(r.Mobile))
                .GroupBy(r => PhoneNumber.Normalize(r.Mobile), StringComparer.Ordinal)
                .All(g => g.Count() == 1))
            .WithMessage("Each mobile number may appear only once in the file.");
    }
}
