using Dekovino.Access.Domain;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Partners.Contracts;
using FluentValidation;
using FluentValidation.Results;
using Microsoft.Extensions.Options;

namespace Dekovino.Access.Application.Accounts;

/// <summary>
/// Profile rules shared by User Management and Designer access: the role must be
/// configured, the role ID resolves to a client or dealer (which sets the user's
/// tenant) or is unique among the role's users, and the email is unique.
/// </summary>
public sealed class AccountRules
{
    private readonly IUserAccounts _accounts;
    private readonly IClientDirectory _clients;
    private readonly IDealerDirectory _dealers;
    private readonly ICurrentUser _caller;
    private readonly AccessOptions _options;

    public AccountRules(
        IUserAccounts accounts, IClientDirectory clients, IDealerDirectory dealers, ICurrentUser caller, IOptions<AccessOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _accounts = accounts;
        _clients = clients;
        _dealers = dealers;
        _caller = caller;
        _options = options.Value;
    }

    public AccessOptions Options => _options;

    /// <summary>Builds a checked profile: role, tenant from the role ID, normalised WhatsApp.</summary>
    public async Task<UserProfile> ProfileAsync(
        string name, string roleName, string? referenceId, string? email, string? whatsApp, Guid? userId, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(name);
        var role = _options.FindRole(roleName)
            ?? throw Invalid("Role", $"'{roleName}' is not a role User Management can assign.", AccessErrors.UnknownRole);

        var reference = string.IsNullOrWhiteSpace(referenceId) ? null : referenceId.Trim();
        Guid? tenantId = null;

        switch (role.Kind)
        {
            case UserKind.Client:
                var client = reference is null ? null : await _clients.FindByCodeAsync(reference, cancellationToken).ConfigureAwait(false);
                if (client is null)
                {
                    throw Invalid("ReferenceId", "Enter the code of an existing client (e.g. CLI-0001).", AccessErrors.ReferenceNotFound);
                }

                tenantId = client.Id;
                reference = client.Code;
                break;

            case UserKind.Dealer:
                var dealer = reference is null ? null : await _dealers.FindByCodeAsync(reference, cancellationToken).ConfigureAwait(false);
                if (dealer is null)
                {
                    throw Invalid("ReferenceId", "Enter the code of an existing dealer (e.g. DLR-0001).", AccessErrors.ReferenceNotFound);
                }

                tenantId = dealer.ClientId;
                reference = dealer.Code;
                break;

            default:
                if (reference is null)
                {
                    throw Invalid("ReferenceId", "Enter the employee ID.", AccessErrors.Required);
                }

                if (await _accounts.IsReferenceTakenAsync(role.Name, reference, userId, cancellationToken).ConfigureAwait(false))
                {
                    throw new ConflictException($"Employee ID {reference} is already used by another {role.Name}.", AccessErrors.ReferenceTaken);
                }

                break;
        }

        // Only platform staff place users outside their own tenant (or create platform staff).
        if (!_caller.IsPlatformScope && (tenantId is null || tenantId != _caller.TenantId))
        {
            throw new UnauthorizedAccessException("You can only manage users of your own client.");
        }

        var normalizedEmail = string.IsNullOrWhiteSpace(email) ? null : email.Trim().ToLowerInvariant();
        if (normalizedEmail is not null && await _accounts.IsEmailTakenAsync(normalizedEmail, userId, cancellationToken).ConfigureAwait(false))
        {
            throw new ConflictException($"{normalizedEmail} is already in use.", AccessErrors.EmailTaken);
        }

        var phone = string.IsNullOrWhiteSpace(whatsApp) ? null : PhoneNumber.Normalize(whatsApp);
        return new UserProfile(name.Trim(), normalizedEmail, phone, reference, role, tenantId);
    }

    public static ValidationException Invalid(string field, string message, string code) =>
        new([new ValidationFailure(field, message) { ErrorCode = code }]);
}
