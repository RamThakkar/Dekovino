using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.Marketing.Domain.Promotions;

namespace Dekovino.Marketing.Application.Promotions;

internal sealed class SearchPromotionsSpec : Specification<Promotion>
{
    public SearchPromotionsSpec(SearchPromotionsQuery query, DateOnly today)
    {
        var kind = query.Kind;
        AddCriteria(p => p.Kind == kind);

        if (query.ClientId is { } clientId)
        {
            AddCriteria(p => p.TenantId == clientId);
        }

        if (query.Status == PromotionState.Active)
        {
            AddCriteria(p => p.ValidTill >= today);
        }
        else if (query.Status == PromotionState.Expired)
        {
            AddCriteria(p => p.ValidTill < today);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            AddCriteria(p => p.Name.Contains(term) || p.Code.Contains(term));
        }

        AddOrderBy(p => p.ValidTill);
        AddOrderBy(p => p.Name);
        AddOrderBy(p => p.Id);
        ApplyNoTracking();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}

internal sealed class PromotionNameTakenSpec : Specification<Promotion>
{
    public PromotionNameTakenSpec(PromotionKind kind, Guid clientId, string name, Guid? exceptId)
    {
        var trimmed = name.Trim();
        AddCriteria(p => p.Kind == kind && p.TenantId == clientId && p.Name == trimmed);
        if (exceptId is { } id)
        {
            AddCriteria(p => p.Id != id);
        }
    }
}
