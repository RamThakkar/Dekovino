using Dekovino.Partners.Application.Common;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace Dekovino.Partners.Application.Clients;

public sealed class OnboardClientRequestValidator : AbstractValidator<OnboardClientRequest>
{
    public OnboardClientRequestValidator()
    {
        RuleFor(x => x.Name).PartnerName();
        RuleFor(x => x.Email).NotEmpty().PartnerEmail();
        RuleFor(x => x.Gst).RequiredGst();
        RuleFor(x => x.EnquiryMobile).Phone();
        RuleFor(x => x.SalesMobile).Phone();
        RuleFor(x => x.OnboardedOn).NotEmpty();
        RuleFor(x => x.AccessValidTill).NotBefore(x => x.OnboardedOn);
        RuleFor(x => x.Password).MaximumLength(128);
        RuleFor(x => x.IdProofUploadKey).MaximumLength(512);
    }
}

public sealed class UpdateClientRequestValidator : AbstractValidator<UpdateClientRequest>
{
    public UpdateClientRequestValidator()
    {
        RuleFor(x => x.Name).PartnerName();
        RuleFor(x => x.Email).NotEmpty().PartnerEmail();
        RuleFor(x => x.Gst).RequiredGst();
        RuleFor(x => x.EnquiryMobile).Phone();
        RuleFor(x => x.SalesMobile).Phone();
        RuleFor(x => x.OnboardedOn).NotEmpty();
        RuleFor(x => x.AccessValidTill).NotBefore(x => x.OnboardedOn);
        RuleFor(x => x.IdProofUploadKey).MaximumLength(512);
    }
}

public sealed class ImportClientsRequestValidator : AbstractValidator<ImportClientsRequest>
{
    public ImportClientsRequestValidator(IOptions<PartnersOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        var max = options.Value.ImportMaxRows;

        RuleFor(x => x.Rows).NotNull()
            .Must(rows => rows is { Count: > 0 } && rows.Count <= max)
            .WithMessage($"Import between 1 and {max} rows.");

        RuleForEach(x => x.Rows).ChildRules(row =>
        {
            row.RuleFor(r => r.Name).PartnerName();
            row.RuleFor(r => r.Email).NotEmpty().PartnerEmail();
            row.RuleFor(r => r.Gst).RequiredGst();
            row.RuleFor(r => r.EnquiryMobile).Phone();
            row.RuleFor(r => r.SalesMobile).Phone();
            row.RuleFor(r => r.AccessValidTill).NotBefore(r => r.OnboardedOn);
        });

        RuleFor(x => x.Rows)
            .Must(rows => rows is null || rows
                .Where(r => !string.IsNullOrWhiteSpace(r.Email))
                .GroupBy(r => r.Email.Trim(), StringComparer.OrdinalIgnoreCase)
                .All(g => g.Count() == 1))
            .WithMessage("Each email may appear only once in the file.");
    }
}
