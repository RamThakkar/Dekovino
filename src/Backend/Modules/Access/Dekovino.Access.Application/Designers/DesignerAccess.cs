using Dekovino.Access.Application.Accounts;
using Dekovino.Access.Domain;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Values;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace Dekovino.Access.Application.Designers;

public enum DesignerStatus
{
    Active = 0,
    Revoked = 1,
}

public sealed record WorkAreaDto(string Key, string Label);

/// <summary>A designer on "Designer access": a user with the designer role.</summary>
public sealed record DesignerDto(
    Guid Id,
    string Name,
    string? EmployeeId,
    string? WhatsApp,
    string? Email,
    IReadOnlyList<WorkAreaDto> WorkAreas,
    DesignerStatus Status,
    DateTimeOffset CreatedAtUtc);

public sealed record SearchDesignersQuery(string? Search, int PageNumber, int PageSize);

/// <summary>
/// Create or edit a designer. <see cref="WorkAreas"/> are keys of
/// <c>Access:DesignerWorkAreas</c>. Without <see cref="Email"/> and <see cref="Password"/>
/// (create only) the designer can't sign in until both are set in User Management.
/// </summary>
public sealed record SaveDesignerRequest(
    string Name,
    string EmployeeId,
    string? WhatsApp,
    string? Email,
    IReadOnlyList<string> WorkAreas,
    string? Password = null);

public sealed class SaveDesignerRequestValidator : AbstractValidator<SaveDesignerRequest>
{
    public SaveDesignerRequestValidator(IOptions<AccessOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        var keys = options.Value.DesignerWorkAreas.Select(a => a.Key).ToHashSet(StringComparer.OrdinalIgnoreCase);

        RuleFor(x => x.Name).NotEmpty().MinimumLength(2).MaximumLength(200);
        RuleFor(x => x.EmployeeId).NotEmpty().MaximumLength(64);
        RuleFor(x => x.WhatsApp).Must(PhoneNumber.IsValid).When(x => !string.IsNullOrWhiteSpace(x.WhatsApp))
            .WithMessage("Enter a WhatsApp number with 10 to 15 digits.");
        RuleFor(x => x.Email).MaximumLength(256).EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.Email));
        RuleFor(x => x.Password).MaximumLength(128);
        RuleFor(x => x.Password).Empty().When(x => string.IsNullOrWhiteSpace(x.Email))
            .WithMessage("A password needs an email to sign in with.");
        RuleFor(x => x.WorkAreas).NotEmpty().WithMessage("Select at least one work area.")
            .Must(a => a is null || a.All(keys.Contains)).WithMessage("One or more work areas are unknown.");
    }
}

/// <summary>
/// "Designer access": designers, the work areas they may open (each area grants
/// its configured permissions), revoke/restore and remove. Designers are users
/// with <c>Access:DesignerRole</c>, so they also appear in User Management.
/// </summary>
public sealed class DesignerAccessService
{
    private readonly IUserAccounts _accounts;
    private readonly AccountRules _rules;

    public DesignerAccessService(IUserAccounts accounts, AccountRules rules)
    {
        _accounts = accounts;
        _rules = rules;
    }

    private AccessOptions Options => _rules.Options;

    public IReadOnlyList<WorkAreaDto> WorkAreas() => Options.DesignerWorkAreas.Select(a => new WorkAreaDto(a.Key, a.Label)).ToList();

    public async Task<PagedResult<DesignerDto>> SearchAsync(SearchDesignersQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        var page = await _accounts.SearchAsync(new UserAccountQuery([Options.DesignerRole], query.Search, query.PageNumber, query.PageSize), cancellationToken)
            .ConfigureAwait(false);
        return new PagedResult<DesignerDto>(page.Items.Select(ToDto).ToList(), page.TotalCount, page.PageNumber, page.PageSize);
    }

    public async Task<DesignerDto> GetAsync(Guid id, CancellationToken cancellationToken = default) =>
        ToDto(await LoadAsync(id, cancellationToken).ConfigureAwait(false));

    public async Task<DesignerDto> CreateAsync(SaveDesignerRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var profile = await _rules.ProfileAsync(request.Name, Options.DesignerRole, request.EmployeeId, request.Email, request.WhatsApp, null, cancellationToken)
            .ConfigureAwait(false);

        var userId = await _accounts.CreateAsync(profile, request.Password, cancellationToken).ConfigureAwait(false);
        try
        {
            await SetWorkAreasAsync(userId, request.WorkAreas, cancellationToken).ConfigureAwait(false);
        }
        catch
        {
            await _accounts.DeleteAsync(userId, CancellationToken.None).ConfigureAwait(false);
            throw;
        }

        return await GetAsync(userId, cancellationToken).ConfigureAwait(false);
    }

    public async Task<DesignerDto> UpdateAsync(Guid id, SaveDesignerRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        var profile = await _rules.ProfileAsync(request.Name, Options.DesignerRole, request.EmployeeId, request.Email, request.WhatsApp, id, cancellationToken)
            .ConfigureAwait(false);

        await SetWorkAreasAsync(id, request.WorkAreas, cancellationToken).ConfigureAwait(false);
        await _accounts.UpdateAsync(id, profile, cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    public async Task RevokeAsync(Guid id, CancellationToken cancellationToken = default)
    {
        await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        await _accounts.SetActiveAsync(id, false, cancellationToken).ConfigureAwait(false);
    }

    public async Task RestoreAsync(Guid id, CancellationToken cancellationToken = default)
    {
        await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        await _accounts.SetActiveAsync(id, true, cancellationToken).ConfigureAwait(false);
    }

    public async Task RemoveAsync(Guid id, CancellationToken cancellationToken = default)
    {
        await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        await _accounts.DeleteAsync(id, cancellationToken).ConfigureAwait(false);
    }

    private Task SetWorkAreasAsync(Guid userId, IEnumerable<string> keys, CancellationToken cancellationToken)
    {
        var selected = keys.ToHashSet(StringComparer.OrdinalIgnoreCase);
        var granted = Options.DesignerWorkAreas
            .Where(a => selected.Contains(a.Key))
            .SelectMany(a => a.Permissions)
            .ToHashSet(StringComparer.Ordinal);
        return _accounts.SetPermissionsAsync(userId, Options.WorkAreaPermissions(), granted, cancellationToken);
    }

    private DesignerDto ToDto(UserAccount a) => new(
        a.Id, a.Name, a.ReferenceId, a.WhatsApp, a.Email,
        Options.DesignerWorkAreas
            .Where(area => area.Permissions.Length > 0 && area.Permissions.All(a.EffectivePermissions.Contains))
            .Select(area => new WorkAreaDto(area.Key, area.Label))
            .ToList(),
        a.IsActive ? DesignerStatus.Active : DesignerStatus.Revoked,
        a.CreatedAtUtc);

    private async Task<UserAccount> LoadAsync(Guid id, CancellationToken cancellationToken)
    {
        var account = await _accounts.FindAsync(id, cancellationToken).ConfigureAwait(false)
            ?? throw new NotFoundException($"Designer {id} was not found.", AccessErrors.UserNotFound);
        return string.Equals(account.Role, Options.DesignerRole, StringComparison.OrdinalIgnoreCase)
            ? account
            : throw new NotFoundException($"User {id} is not a designer.", AccessErrors.NotADesigner);
    }
}
