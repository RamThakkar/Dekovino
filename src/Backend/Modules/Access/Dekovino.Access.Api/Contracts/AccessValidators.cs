using FluentValidation;

namespace Dekovino.Access.Api.Contracts;

/// <summary>
/// Request-shape validation for the Access endpoints (run by WithValidation).
/// Upper bounds keep oversized input away from password hashing and the database.
/// </summary>
public sealed class LoginRequestValidator : AbstractValidator<LoginRequest>
{
    public LoginRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().MaximumLength(256).EmailAddress();
        RuleFor(x => x.Password).NotEmpty().MaximumLength(128);
    }
}

public sealed class RefreshRequestValidator : AbstractValidator<RefreshRequest>
{
    public RefreshRequestValidator()
    {
        RuleFor(x => x.RefreshToken).NotEmpty().MaximumLength(512);
    }
}

public sealed class UpdateUserAccessRequestValidator : AbstractValidator<UpdateUserAccessRequest>
{
    public UpdateUserAccessRequestValidator()
    {
        RuleFor(x => x.RoleIds).NotNull().Must(ids => ids is null || ids.Count <= 50)
            .WithMessage("At most 50 roles can be assigned.");
        RuleForEach(x => x.RoleIds).NotEmpty();

        RuleFor(x => x.Overrides).NotNull().Must(o => o is null || o.Count <= 500)
            .WithMessage("At most 500 permission overrides can be saved.");
        RuleForEach(x => x.Overrides).ChildRules(o =>
            o.RuleFor(x => x.PermissionName).NotEmpty().MaximumLength(128));
    }
}
