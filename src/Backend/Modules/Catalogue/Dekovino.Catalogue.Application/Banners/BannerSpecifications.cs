using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.Catalogue.Domain;
using Dekovino.Catalogue.Domain.Banners;

namespace Dekovino.Catalogue.Application.Banners;

internal sealed class SearchBannersSpec : Specification<Banner>
{
    public SearchBannersSpec(SearchBannersQuery query, DateOnly today)
    {
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            AddCriteria(b => b.Name.Contains(term) || b.Code.Contains(term));
        }

        switch (query.Status)
        {
            case BannerState.Expired:
                AddCriteria(b => b.ExpiresOn != null && b.ExpiresOn < today);
                break;
            case BannerState.Published:
                AddCriteria(b => b.Status == PublicationStatus.Published && (b.ExpiresOn == null || b.ExpiresOn >= today));
                break;
            case BannerState.Draft:
                AddCriteria(b => b.Status == PublicationStatus.Draft && (b.ExpiresOn == null || b.ExpiresOn >= today));
                break;
        }

        AddOrderBy(b => b.Sequence);
        AddOrderBy(b => b.Name);
        AddOrderBy(b => b.Id);
        ApplyNoTracking();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}
