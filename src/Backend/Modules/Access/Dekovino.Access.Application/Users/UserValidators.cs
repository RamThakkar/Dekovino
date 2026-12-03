using Dekovino.BuildingBlocks.Abstractions.Values;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace Dekovino.Access.Application.Users;

internal static class UserRules
{
    public static void Matrix<T>(this IRuleBuilderInitial<T, IReadOnlyList<ModuleAccessInput>> rule, AccessOptions options)
    {
        var keys = options.PortalModules.Select(m => m.Key).ToHashSet(StringComparer.OrdinalIgnoreCase);
        rule.NotNull()
            .Must(m => m is null || m.Any(x => x.View || x.Add || x.Edit)).WithMessage("Select at least one module.")
            .Must(m => m is null || m.All(x => keys.Contains(x.Key))).WithMessage("One or more modules are unknown.")
            .Must(m => m is null || m.All(x => x.View || !(x.Add || x.Edit))).WithMessage("Edit and Add need View.")
            .Must(m => m is null || m.GroupBy(x => x.Key, StringComparer.OrdinalIgnoreCase).All(g => g.Count() == 1))
            .WithMessage("Each module may appear once.");
    }

    public static void WhatsApp<T>(this IRuleBuilderInitial<T, string> rule) =>
        rule.NotEmpty().Must(PhoneNumber.IsValid).WithMessage("Enter a WhatsApp number with 10 to 15 digits.");
}

public sealed class CreateUserRequestValidator : AbstractValidator<CreateUserRequest>
{
    public CreateUserRequestValidator(IOptions<AccessOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        RuleFor(x => x.Name).NotEmpty().MinimumLength(2).MaximumLength(200);
        RuleFor(x => x.Role).NotEmpty();
        RuleFor(x => x.ReferenceId).NotEmpty().MaximumLength(64);
        RuleFor(x => x.Email).NotEmpty().MaximumLength(256).EmailAddress();
        RuleFor(x => x.WhatsApp).WhatsApp();
        // Strength rules are the Identity password policy (IdentityPolicy), checked on create.
        RuleFor(x => x.Password).NotEmpty().MaximumLength(128);
        RuleFor(x => x.Modules).Matrix(options.Value);
    }
}

public sealed class UpdateUserRequestValidator : AbstractValidator<UpdateUserRequest>
{
    public UpdateUserRequestValidator(IOptions<AccessOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        RuleFor(x => x.Name).NotEmpty().MinimumLength(2).MaximumLength(200);
        RuleFor(x => x.Role).NotEmpty();
        RuleFor(x => x.ReferenceId).NotEmpty().MaximumLength(64);
        RuleFor(x => x.Email).NotEmpty().MaximumLength(256).EmailAddress();
        RuleFor(x => x.WhatsApp).WhatsApp();
        RuleFor(x => x.Modules).Matrix(options.Value);
    }
}
