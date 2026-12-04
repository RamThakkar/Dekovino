using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Catalogue.Contracts;
using Dekovino.Engagement.Domain;
using Dekovino.Engagement.Domain.Enquiries;
using Dekovino.Partners.Contracts;
using FluentValidation;
using FluentValidation.Results;
using Microsoft.Extensions.Options;

namespace Dekovino.Engagement.Application.Enquiries;

public sealed record EnquiryClientDto(Guid Id, string? Code, string? Name);

/// <summary>A row of "Enquiries".</summary>
public sealed record EnquiryDto(
    Guid Id,
    string Code,
    EnquiryClientDto Client,
    string Subject,
    string Question,
    string CustomerName,
    string? CustomerMobile,
    Guid? ProductId,
    string? ProductName,
    EnquiryStatus Status,
    string? Answer,
    DateTimeOffset RaisedAtUtc,
    DateTimeOffset? AnsweredAtUtc);

public sealed record SearchEnquiriesQuery(Guid? ClientId, EnquiryStatus? Status, bool? OpenOnly, string? Search, int PageNumber, int PageSize);

/// <summary>Records a customer's enquiry to a client (the customer app will call this too).</summary>
public sealed record RaiseEnquiryRequest(Guid ClientId, string Subject, string Question, string CustomerName, string? CustomerMobile, Guid? ProductId);

/// <summary>The client's reply (the client app will use this).</summary>
public sealed record ReplyEnquiryRequest(string Answer);

public sealed class RaiseEnquiryRequestValidator : AbstractValidator<RaiseEnquiryRequest>
{
    public RaiseEnquiryRequestValidator()
    {
        RuleFor(x => x.ClientId).NotEmpty();
        RuleFor(x => x.Subject).NotEmpty().MaximumLength(Enquiry.SubjectMaxLength);
        RuleFor(x => x.Question).NotEmpty().MaximumLength(Enquiry.TextMaxLength);
        RuleFor(x => x.CustomerName).NotEmpty().MaximumLength(Enquiry.NameMaxLength);
        RuleFor(x => x.CustomerMobile).Must(PhoneNumber.IsValid).When(x => !string.IsNullOrWhiteSpace(x.CustomerMobile))
            .WithMessage("Enter a phone number with 10 to 15 digits.");
    }
}

public sealed class ReplyEnquiryRequestValidator : AbstractValidator<ReplyEnquiryRequest>
{
    public ReplyEnquiryRequestValidator(IOptions<EngagementOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        var min = options.Value.MinAnswerLength;
        RuleFor(x => x.Answer).NotEmpty().MaximumLength(Enquiry.TextMaxLength)
            .Must(a => a is null || a.Trim().Length >= min)
            .WithMessage($"Write an answer of at least {min} characters so the customer has useful context.");
    }
}

internal sealed class SearchEnquiriesSpec : Specification<Enquiry>
{
    public SearchEnquiriesSpec(SearchEnquiriesQuery query)
    {
        if (query.ClientId is { } clientId)
        {
            AddCriteria(e => e.TenantId == clientId);
        }

        if (query.Status is { } status)
        {
            AddCriteria(e => e.Status == status);
        }

        if (query.OpenOnly is true)
        {
            AddCriteria(e => e.Status != EnquiryStatus.Closed);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            AddCriteria(e => e.Code.Contains(term) || e.Subject.Contains(term) || e.CustomerName.Contains(term));
        }

        AddOrderByDescending(e => e.RaisedAtUtc);
        AddOrderBy(e => e.Id);
        ApplyNoTracking();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}

/// <summary>Enquiries waiting for the client, oldest first (Overview's "needs attention").</summary>
internal sealed class AwaitingEnquiriesSpec : Specification<Enquiry>
{
    public AwaitingEnquiriesSpec(int take = 0)
    {
        AddCriteria(e => e.Status == EnquiryStatus.AwaitingClient);
        AddOrderBy(e => e.RaisedAtUtc);
        AddOrderBy(e => e.Id);
        ApplyNoTracking();
        if (take > 0)
        {
            ApplyPaging(1, take);
        }
    }
}

internal sealed class OpenEnquiriesSpec : Specification<Enquiry>
{
    public OpenEnquiriesSpec() => AddCriteria(e => e.Status != EnquiryStatus.Closed);
}

/// <summary>"Enquiries": customers' questions and which client must answer.</summary>
public sealed class EnquiryService
{
    private readonly IRepository<Enquiry> _enquiries;
    private readonly IEngagementUnitOfWork _unitOfWork;
    private readonly IClientDirectory _clients;
    private readonly ICataloguePlacements _catalogue;
    private readonly ICodeGenerator _codes;
    private readonly IClock _clock;

    public EnquiryService(
        IRepository<Enquiry> enquiries,
        IEngagementUnitOfWork unitOfWork,
        IClientDirectory clients,
        ICataloguePlacements catalogue,
        ICodeGenerator codes,
        IClock clock)
    {
        _enquiries = enquiries;
        _unitOfWork = unitOfWork;
        _clients = clients;
        _catalogue = catalogue;
        _codes = codes;
        _clock = clock;
    }

    public async Task<PagedResult<EnquiryDto>> SearchAsync(SearchEnquiriesQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        var page = await _enquiries.PageAsync(new SearchEnquiriesSpec(query), query.PageNumber, query.PageSize, cancellationToken).ConfigureAwait(false);
        return new PagedResult<EnquiryDto>(await ToDtosAsync(page.Items, cancellationToken).ConfigureAwait(false), page.TotalCount, page.PageNumber, page.PageSize);
    }

    public async Task<EnquiryDto> GetAsync(Guid id, CancellationToken cancellationToken = default) =>
        (await ToDtosAsync([await LoadAsync(id, cancellationToken).ConfigureAwait(false)], cancellationToken).ConfigureAwait(false))[0];

    public async Task<EnquiryDto> RaiseAsync(RaiseEnquiryRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (await _clients.FindAsync(request.ClientId, cancellationToken).ConfigureAwait(false) is null)
        {
            throw new NotFoundException($"Client {request.ClientId} was not found.", EngagementErrors.ClientNotFound);
        }

        if (request.ProductId is { } productId
            && (await _catalogue.FindProductAsync(productId, cancellationToken).ConfigureAwait(false))?.ClientId != request.ClientId)
        {
            throw new ValidationException([new ValidationFailure("ProductId", "The product does not exist for this client.")
            {
                ErrorCode = EngagementErrors.ProductNotOfClient,
            }]);
        }

        var code = await _codes.NextAsync(EngagementCodeKinds.Enquiry, cancellationToken).ConfigureAwait(false);
        var enquiry = Enquiry.Raise(
            code, request.ClientId, request.Subject, request.Question, request.CustomerName,
            string.IsNullOrWhiteSpace(request.CustomerMobile) ? null : PhoneNumber.Normalize(request.CustomerMobile),
            request.ProductId, _clock.UtcNow);
        await _enquiries.AddAsync(enquiry, cancellationToken).ConfigureAwait(false);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await GetAsync(enquiry.Id, cancellationToken).ConfigureAwait(false);
    }

    public async Task<EnquiryDto> ReplyAsync(Guid id, ReplyEnquiryRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var enquiry = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        enquiry.Reply(request.Answer, _clock.UtcNow);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    public async Task<EnquiryDto> CloseAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var enquiry = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        enquiry.Close();
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    private async Task<List<EnquiryDto>> ToDtosAsync(IReadOnlyList<Enquiry> enquiries, CancellationToken cancellationToken)
    {
        var clients = (await _clients.FindManyAsync(enquiries.Select(e => e.ClientId).Distinct().ToList(), cancellationToken).ConfigureAwait(false))
            .ToDictionary(c => c.Id);
        var names = await _catalogue.NamesAsync(enquiries.Where(e => e.ProductId is not null).Select(e => e.ProductId!.Value).Distinct().ToList(), cancellationToken)
            .ConfigureAwait(false);

        return enquiries.Select(e =>
        {
            var client = clients.GetValueOrDefault(e.ClientId);
            return new EnquiryDto(
                e.Id, e.Code, new EnquiryClientDto(e.ClientId, client?.Code, client?.Name), e.Subject, e.Question, e.CustomerName, e.CustomerMobile,
                e.ProductId, e.ProductId is { } p && names.TryGetValue(p, out var n) ? n : null,
                e.Status, e.Answer, e.RaisedAtUtc, e.AnsweredAtUtc);
        }).ToList();
    }

    private async Task<Enquiry> LoadAsync(Guid id, CancellationToken cancellationToken) =>
        await _enquiries.GetByIdAsync(id, cancellationToken).ConfigureAwait(false)
        ?? throw new NotFoundException($"Enquiry {id} was not found.", EngagementErrors.EnquiryNotFound);
}
