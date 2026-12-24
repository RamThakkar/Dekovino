using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.Catalogue.Domain.ECatalogues;

namespace Dekovino.Catalogue.Application.ECatalogues;

internal sealed class SearchECataloguesSpec : Specification<ECatalogue>
{
    public SearchECataloguesSpec(SearchECataloguesQuery query)
    {
        var clientId = query.ClientId;
        AddCriteria(c => c.TenantId == clientId);

        if (query.CategoryId is { } category)
        {
            AddCriteria(c => c.CategoryId == category);
        }

        if (query.BrandId is { } brand)
        {
            AddCriteria(c => c.BrandId == brand);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            AddCriteria(c => c.Name.Contains(term) || c.Code.Contains(term));
        }

        AddOrderByDescending(c => c.CreatedAtUtc);
        AddOrderBy(c => c.Id);
        ApplyNoTracking();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}

internal sealed class SearchAllECataloguesSpec : Specification<ECatalogue>
{
    public SearchAllECataloguesSpec(SearchAllECataloguesQuery query)
    {
        if (query.ClientId is { } clientId)
        {
            AddCriteria(c => c.TenantId == clientId);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            AddCriteria(c => c.Name.Contains(term) || c.Code.Contains(term));
        }

        AddOrderByDescending(c => c.CreatedAtUtc);
        AddOrderBy(c => c.Id);
        ApplyNoTracking();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}

internal sealed class ECataloguesOfBrandSpec : Specification<ECatalogue>
{
    public ECataloguesOfBrandSpec(Guid brandId)
    {
        AddCriteria(c => c.BrandId == brandId);
        AddOrderBy(c => c.Name);
        ApplyNoTracking();
    }
}
