using Dekovino.Access.Application.Accounts;
using Dekovino.Access.Domain;
using Dekovino.Access.Domain.Dashboards;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.Partners.Contracts;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace Dekovino.Access.Application.Dashboards;

public sealed record DashboardChoiceDto(string Key, string Label);

public sealed record GrantUserDto(Guid Id, string Name, string? Email);

public sealed record GrantClientDto(Guid Id, string? Code, string? Name);

/// <summary>A row of "Dashboard access".</summary>
public sealed record DashboardGrantDto(
    Guid Id,
    string Code,
    DashboardChoiceDto Dashboard,
    GrantUserDto? User,
    GrantClientDto Client,
    DateOnly ValidTill,
    DashboardGrantState Status,
    DateTimeOffset UpdatedAtUtc);

public sealed record SearchDashboardGrantsQuery(Guid? ClientId, string? Dashboard, DashboardGrantState? Status, string? Search, int PageNumber, int PageSize);

/// <summary>Grant a client user one dashboard until <see cref="ValidTill"/> (today or later).</summary>
public sealed record CreateDashboardGrantRequest(Guid UserId, string Dashboard, DateOnly ValidTill);

public sealed record UpdateDashboardGrantRequest(string Dashboard, DateOnly ValidTill);

internal static class DashboardRules
{
    public static void Dashboard<T>(this IRuleBuilderInitial<T, string> rule, AccessOptions options)
    {
        var keys = options.Dashboards.Select(d => d.Key).ToHashSet(StringComparer.OrdinalIgnoreCase);
        rule.NotEmpty().Must(keys.Contains).WithMessage($"Choose one of: {string.Join(", ", keys)}.");
    }
}

public sealed class CreateDashboardGrantRequestValidator : AbstractValidator<CreateDashboardGrantRequest>
{
    public CreateDashboardGrantRequestValidator(IOptions<AccessOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        RuleFor(x => x.UserId).NotEmpty();
        RuleFor(x => x.Dashboard).Dashboard(options.Value);
        RuleFor(x => x.ValidTill).NotEmpty();
    }
}

public sealed class UpdateDashboardGrantRequestValidator : AbstractValidator<UpdateDashboardGrantRequest>
{
    public UpdateDashboardGrantRequestValidator(IOptions<AccessOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        RuleFor(x => x.Dashboard).Dashboard(options.Value);
        RuleFor(x => x.ValidTill).NotEmpty();
    }
}

internal sealed class SearchDashboardGrantsSpec : Specification<DashboardGrant>
{
    public SearchDashboardGrantsSpec(SearchDashboardGrantsQuery query, DateOnly today, IReadOnlyCollection<Guid>? userIds)
    {
        if (query.ClientId is { } clientId)
        {
            AddCriteria(g => g.TenantId == clientId);
        }

        if (!string.IsNullOrWhiteSpace(query.Dashboard))
        {
            var key = query.Dashboard.Trim();
            AddCriteria(g => g.DashboardKey == key);
        }

        if (query.Status == DashboardGrantState.Active)
        {
            AddCriteria(g => g.ValidTill >= today);
        }
        else if (query.Status == DashboardGrantState.Expired)
        {
            AddCriteria(g => g.ValidTill < today);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            var users = userIds ?? Array.Empty<Guid>();
            AddCriteria(g => g.Code.Contains(term) || users.Contains(g.UserId));
        }

        AddOrderBy(g => g.ValidTill);
        AddOrderBy(g => g.Id);
        ApplyNoTracking();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}

internal sealed class GrantExistsSpec : Specification<DashboardGrant>
{
    public GrantExistsSpec(Guid userId, string dashboardKey, Guid? exceptId)
    {
        AddCriteria(g => g.UserId == userId && g.DashboardKey == dashboardKey);
        if (exceptId is { } id)
        {
            AddCriteria(g => g.Id != id);
        }
    }
}

/// <summary>"Dashboard access": which client user may open which client dashboard, and until when.</summary>
public sealed class DashboardAccessService
{
    private readonly IRepository<DashboardGrant> _grants;
    private readonly IAccessUnitOfWork _unitOfWork;
    private readonly IUserAccounts _accounts;
    private readonly IClientDirectory _clients;
    private readonly ICodeGenerator _codes;
    private readonly IBusinessCalendar _calendar;
    private readonly AccessOptions _options;

    public DashboardAccessService(
        IRepository<DashboardGrant> grants,
        IAccessUnitOfWork unitOfWork,
        IUserAccounts accounts,
        IClientDirectory clients,
        ICodeGenerator codes,
        IBusinessCalendar calendar,
        IOptions<AccessOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _grants = grants;
        _unitOfWork = unitOfWork;
        _accounts = accounts;
        _clients = clients;
        _codes = codes;
        _calendar = calendar;
        _options = options.Value;
    }

    public IReadOnlyList<DashboardChoiceDto> Dashboards() => _options.Dashboards.Select(d => new DashboardChoiceDto(d.Key, d.Label)).ToList();

    public async Task<PagedResult<DashboardGrantDto>> SearchAsync(SearchDashboardGrantsQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);

        // Search also matches user names and emails (users live in Identity).
        IReadOnlyCollection<Guid>? userIds = null;
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var users = await _accounts.SearchAsync(new UserAccountQuery(ClientRoles(), query.Search, 1, PageRequest.MaxPageSize), cancellationToken)
                .ConfigureAwait(false);
            userIds = users.Items.Select(u => u.Id).ToList();
        }

        var page = await _grants.PageAsync(new SearchDashboardGrantsSpec(query, _calendar.Today, userIds), query.PageNumber, query.PageSize, cancellationToken)
            .ConfigureAwait(false);
        var items = await ToDtosAsync(page.Items, cancellationToken).ConfigureAwait(false);
        return new PagedResult<DashboardGrantDto>(items, page.TotalCount, page.PageNumber, page.PageSize);
    }

    public async Task<DashboardGrantDto> GetAsync(Guid id, CancellationToken cancellationToken = default) =>
        (await ToDtosAsync([await LoadAsync(id, cancellationToken).ConfigureAwait(false)], cancellationToken).ConfigureAwait(false))[0];

    public async Task<DashboardGrantDto> CreateAsync(CreateDashboardGrantRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var user = await _accounts.FindAsync(request.UserId, cancellationToken).ConfigureAwait(false)
            ?? throw new NotFoundException($"User {request.UserId} was not found.", AccessErrors.UserNotFound);
        if (user.TenantId is not { } clientId || _options.FindRole(user.Role)?.Kind != UserKind.Client)
        {
            throw AccountRules.Invalid("UserId", "Dashboards can only be granted to client users.", AccessErrors.NotAClientUser);
        }

        var key = DashboardKey(request.Dashboard);
        await EnsureUniqueAsync(user.Id, key, null, cancellationToken).ConfigureAwait(false);

        var code = await _codes.NextAsync(AccessCodeKinds.DashboardGrant, cancellationToken).ConfigureAwait(false);
        var grant = DashboardGrant.Create(code, clientId, user.Id, key, request.ValidTill, _calendar.Today);
        await _grants.AddAsync(grant, cancellationToken).ConfigureAwait(false);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await GetAsync(grant.Id, cancellationToken).ConfigureAwait(false);
    }

    public async Task<DashboardGrantDto> UpdateAsync(Guid id, UpdateDashboardGrantRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var grant = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        var key = DashboardKey(request.Dashboard);
        await EnsureUniqueAsync(grant.UserId, key, id, cancellationToken).ConfigureAwait(false);

        grant.Change(key, request.ValidTill, _calendar.Today);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    public async Task RemoveAsync(Guid id, CancellationToken cancellationToken = default)
    {
        _grants.Remove(await LoadAsync(id, cancellationToken).ConfigureAwait(false));
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
    }

    private List<string> ClientRoles() =>
        _options.UserRoles.Where(r => r.Kind == UserKind.Client).Select(r => r.Name).ToList();

    private string DashboardKey(string requested) =>
        _options.Dashboards.Find(d => string.Equals(d.Key, requested.Trim(), StringComparison.OrdinalIgnoreCase))?.Key
        ?? throw AccountRules.Invalid("Dashboard", $"Unknown dashboard '{requested}'.", AccessErrors.UnknownDashboard);

    private async Task EnsureUniqueAsync(Guid userId, string key, Guid? exceptId, CancellationToken cancellationToken)
    {
        if (await _grants.AnyAsync(new GrantExistsSpec(userId, key, exceptId), cancellationToken).ConfigureAwait(false))
        {
            throw new ConflictException("This user already has access to that dashboard; edit the existing grant.", AccessErrors.GrantExists);
        }
    }

    private async Task<List<DashboardGrantDto>> ToDtosAsync(IReadOnlyList<DashboardGrant> grants, CancellationToken cancellationToken)
    {
        var users = (await _accounts.FindManyAsync(grants.Select(g => g.UserId).Distinct().ToList(), cancellationToken).ConfigureAwait(false))
            .ToDictionary(u => u.Id);
        var clients = (await _clients.FindManyAsync(grants.Select(g => g.ClientId).Distinct().ToList(), cancellationToken).ConfigureAwait(false))
            .ToDictionary(c => c.Id);
        var today = _calendar.Today;

        return grants.Select(g =>
        {
            var dashboard = _options.Dashboards.Find(d => d.Key == g.DashboardKey);
            var client = clients.GetValueOrDefault(g.ClientId);
            return new DashboardGrantDto(
                g.Id, g.Code,
                new DashboardChoiceDto(g.DashboardKey, dashboard?.Label ?? g.DashboardKey),
                users.TryGetValue(g.UserId, out var u) ? new GrantUserDto(u.Id, u.Name, u.Email) : null,
                new GrantClientDto(g.ClientId, client?.Code, client?.Name),
                g.ValidTill, g.State(today), g.ModifiedAtUtc ?? g.CreatedAtUtc);
        }).ToList();
    }

    private async Task<DashboardGrant> LoadAsync(Guid id, CancellationToken cancellationToken) =>
        await _grants.GetByIdAsync(id, cancellationToken).ConfigureAwait(false)
        ?? throw new NotFoundException($"Dashboard grant {id} was not found.", AccessErrors.GrantNotFound);
}
