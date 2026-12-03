using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.Partners.Domain.Clients;
using Dekovino.Partners.Domain.Dealers;

namespace Dekovino.Partners.Application.Clients;

/// <summary>Paged, projected client list: search by code, name or email; filter by status.</summary>
internal sealed class SearchClientsSpec : Specification<Client, ClientSummaryDto>
{
    public SearchClientsSpec(SearchClientsQuery query, DateOnly today)
    {
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            AddCriteria(c => c.Name.Contains(term) || c.Code.Contains(term) || (c.Email != null && c.Email.Contains(term)));
        }

        if (query.Status is { } status)
        {
            AddCriteria(c => c.Status == status);
        }

        AddOrderBy(c => c.Name);
        AddOrderBy(c => c.Id);
        ApplySelector(c => new ClientSummaryDto(
            c.Id, c.Code, c.Name, c.Email, c.Status, c.OnboardedOn, c.AccessValidTill,
            c.AccessValidTill != null && c.AccessValidTill < today,
            c.Dealers.Count()));
        ApplyNoTracking();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}

internal sealed class ClientByEmailSpec : Specification<Client>
{
    public ClientByEmailSpec(string email, Guid? exceptId = null)
    {
        var normalized = email.Trim().ToLowerInvariant();
        AddCriteria(c => c.Email == normalized);
        if (exceptId is { } id)
        {
            AddCriteria(c => c.Id != id);
        }
    }
}

internal sealed class ClientsByEmailsSpec : Specification<Client, string>
{
    public ClientsByEmailsSpec(IReadOnlyCollection<string> normalizedEmails)
    {
        AddCriteria(c => c.Email != null && normalizedEmails.Contains(c.Email));
        ApplySelector(c => c.Email!);
        ApplyNoTracking();
    }
}

internal sealed class DealersOfClientSpec : Specification<Dealer>
{
    public DealersOfClientSpec(Guid clientId) => AddCriteria(d => d.TenantId == clientId);
}
