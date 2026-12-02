using Dekovino.Serviceability.Application.Pincodes.Contracts;
using FluentValidation;

namespace Dekovino.Serviceability.Application.Pincodes.Validation;

/// <summary>
/// Input validation for pincode registration. This is request-shape validation
/// only; domain invariants are additionally enforced by the aggregate.
/// </summary>
public sealed class RegisterPincodeRequestValidator : AbstractValidator<RegisterPincodeRequest>
{
    public RegisterPincodeRequestValidator()
    {
        RuleFor(x => x.Code)
            .NotEmpty().WithMessage("Pincode is required.")
            .Matches("^[1-9][0-9]{5}$")
            .WithMessage("Pincode must be a 6-digit code not starting with 0.");

        RuleFor(x => x.Region)
            .NotEmpty().WithMessage("Region is required.")
            .MaximumLength(100).WithMessage("Region must be 100 characters or fewer.");
    }
}
