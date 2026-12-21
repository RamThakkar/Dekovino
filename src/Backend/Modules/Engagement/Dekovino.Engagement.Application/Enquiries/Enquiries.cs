using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.Catalogue.Contracts;
using Dekovino.Customers.Contracts;
using Dekovino.Engagement.Domain;
using Dekovino.Engagement.Domain.Enquiries;
using Dekovino.Notifications.Contracts;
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

/// <summary>Records a customer's enquiry to a client. <see cref="CustomerUserId"/> is set only by the customer app.</summary>
public sealed record RaiseEnquiryRequest(
    Guid ClientId, string Subject, string Question, string CustomerName, string? CustomerMobile, Guid? ProductId, Guid? CustomerUserId = null);

/// <summary>"Ask about this product" in the customer app: name and mobile come from the profile, the rest from the product.</summary>
public sealed record CustomerEnquiryRequest(Guid ProductId, string Question, bool ContactConsent);

public sealed class CustomerEnquiryRequestValidator : AbstractValidator<CustomerEnquiryRequest>
{
    public CustomerEnquiryRequestValidator()
    {
        RuleFor(x => x.ProductId).NotEmpty();
        RuleFor(x => x.Question).NotEmpty().MinimumLength(10).MaximumLength(Enquiry.CustomerQuestionMaxLength);
        RuleFor(x => x.ContactConsent).Equal(true).WithMessage("Agree to be contacted about this enquiry.");
    }
}

internal sealed class CustomerEnquiriesSpec : Specification<Enquiry>
{
    public CustomerEnquiriesSpec(Guid customerUserId, Guid? id = null)
    {
        AddCriteria(e => e.CustomerUserId == customerUserId);
        if (id is { } enquiryId)
        {
            AddCriteria(e => e.Id == enquiryId);
        }

        AddOrderByDescending(e => e.RaisedAtUtc);
        AddOrderBy(e => e.Id);
        ApplyIgnoreQueryFilters(); // a customer's enquiries span every client
        ApplyNoTracking();
    }
}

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
            .WithMessage("Enter a phone number with 10 digits.");
        RuleFor(x => x.CustomerUserId).Null().WithMessage("Only the customer app links an enquiry to a customer account.");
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
        AddCriteria(e => e.Status == EnquiryStatus.AwaitingClient || e.Status == EnquiryStatus.InReview);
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
    private readonly INotificationLog _notices;
    private readonly IStoreCatalogue _store;
    private readonly ICustomerDirectory _customers;
    private readonly ITenantScope _tenant;
    private readonly EngagementOptions _options;

    public EnquiryService(
        IRepository<Enquiry> enquiries,
        IEngagementUnitOfWork unitOfWork,
        IClientDirectory clients,
        ICataloguePlacements catalogue,
        ICodeGenerator codes,
        IClock clock,
        INotificationLog notices,
        IStoreCatalogue store,
        ICustomerDirectory customers,
        ITenantScope tenant,
        IOptions<EngagementOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _enquiries = enquiries;
        _unitOfWork = unitOfWork;
        _clients = clients;
        _catalogue = catalogue;
        _codes = codes;
        _clock = clock;
        _notices = notices;
        _store = store;
        _customers = customers;
        _tenant = tenant;
        _options = options.Value;
    }

    /// <summary>
    /// "Ask about this product": an enquiry to the product's client, prefilled with the customer's
    /// name and mobile and the design (name and design ID). Status "Awaiting update" (AwaitingClient).
    /// </summary>
    public async Task<EnquiryDto> RaiseForCustomerAsync(Guid customerUserId, CustomerEnquiryRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var customer = await _customers.FindAsync(customerUserId, cancellationToken).ConfigureAwait(false)
            ?? throw new UnauthorizedAccessException("This is only available to customer accounts.");
        if (customer.Name is null)
        {
            throw new DomainException("Complete your profile (name) before asking.", EngagementErrors.ProfileIncomplete);
        }

        var product = (await _store.FindProductsAsync([request.ProductId], cancellationToken).ConfigureAwait(false)).FirstOrDefault();
        if (product is not { IsAvailable: true })
        {
            throw new NotFoundException($"Product {request.ProductId} is not available.", EngagementErrors.ProductNotOfClient);
        }

        // The enquiry belongs to the product's client: write it within that client's data.
        using (_tenant.Enter(product.ClientId))
        {
            return await RaiseAsync(
                new RaiseEnquiryRequest(
                    product.ClientId, $"{product.Name} ({product.DesignCode}) · {product.BrandName}", request.Question, customer.Name, customer.Mobile,
                    product.Id, customerUserId),
                cancellationToken).ConfigureAwait(false);
        }
    }

    /// <summary>The customer's own enquiries, newest first.</summary>
    public async Task<IReadOnlyList<EnquiryDto>> ListForCustomerAsync(Guid customerUserId, CancellationToken cancellationToken = default) =>
        await ToDtosAsync(await _enquiries.ListAsync(new CustomerEnquiriesSpec(customerUserId), cancellationToken).ConfigureAwait(false), cancellationToken)
            .ConfigureAwait(false);

    public async Task<EnquiryDto> GetForCustomerAsync(Guid customerUserId, Guid id, CancellationToken cancellationToken = default) =>
        (await ToDtosAsync(await _enquiries.ListAsync(new CustomerEnquiriesSpec(customerUserId, id), cancellationToken).ConfigureAwait(false), cancellationToken)
            .ConfigureAwait(false)).FirstOrDefault()
        ?? throw new NotFoundException($"Enquiry {id} was not found.", EngagementErrors.EnquiryNotFound);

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
            request.ProductId, _clock.UtcNow, request.CustomerUserId);
        await _enquiries.AddAsync(enquiry, cancellationToken).ConfigureAwait(false);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

        // "New enquiry" to the client (WhatsApp).
        await _notices.LogAsync(
            new NoticeEntry(_options.EnquiryRaisedKind, $"{enquiry.Code} {enquiry.Subject}", null, "enquiry", enquiry.Id, enquiry.ClientId,
                enquiry.Question.Length <= 200 ? enquiry.Question : enquiry.Question[..200]),
            cancellationToken).ConfigureAwait(false);
        return await GetAsync(enquiry.Id, cancellationToken).ConfigureAwait(false);
    }

    public async Task<EnquiryDto> ReplyAsync(Guid id, ReplyEnquiryRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var enquiry = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        enquiry.Reply(request.Answer, _clock.UtcNow);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

        // "Your enquiry was answered" to the customer who asked (app, email, WhatsApp).
        if (enquiry.CustomerUserId is { } customerUserId)
        {
            var account = await _customers.FindAsync(customerUserId, cancellationToken).ConfigureAwait(false);
            await _notices.LogAsync(
                new NoticeEntry(_options.EnquiryAnsweredKind, $"{enquiry.Code} {enquiry.Subject}", enquiry.CustomerName, "enquiry", enquiry.Id, enquiry.ClientId, null,
                    new NoticeContact(account?.Email, enquiry.CustomerMobile ?? account?.Mobile, customerUserId)),
                cancellationToken).ConfigureAwait(false);
        }

        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    public async Task<EnquiryDto> MarkInReviewAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var enquiry = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        enquiry.MarkInReview();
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
