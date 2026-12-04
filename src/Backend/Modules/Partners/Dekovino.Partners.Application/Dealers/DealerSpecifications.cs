using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.Partners.Domain;
using Dekovino.Partners.Domain.Dealers;

namespace Dekovino.Partners.Application.Dealers;

/// <summary>A dealer list row before brand names are added (brands live in Catalogue).</summary>
public sealed record DealerRow(
    Guid Id,
    string Code,
    Guid ClientId,
    string Name,
    string Mobile,
    string? Email,
    string? ReferenceCode,
    List<Guid> BrandIds,
    List<string> ServicePincodes,
    PartnerStatus Status,
    DateOnly OnboardedOn,
    DateOnly? AccessValidTill,
    bool IsAccessExpired);

internal sealed class SearchDealersSpec : Specification<Dealer, DealerRow>
{
    public SearchDealersSpec(SearchDealersQuery query, DateOnly today)
    {
        var clientId = query.ClientId;
        AddCriteria(d => d.TenantId == clientId);

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            AddCriteria(d => d.Name.Contains(term) || d.Code.Contains(term) || d.Mobile.Contains(term)
                || (d.ReferenceCode != null && d.ReferenceCode.Contains(term)));
        }

        if (query.Status is { } status)
        {
            AddCriteria(d => d.Status == status);
        }

        if (query.BrandId is { } brandId)
        {
            AddCriteria(d => d.Brands.Any(b => b.BrandId == brandId));
        }

        AddOrderBy(d => d.Name);
        AddOrderBy(d => d.Id);
        ApplySelector(d => new DealerRow(
            d.Id, d.Code, d.TenantId, d.Name, d.Mobile, d.Email, d.ReferenceCode,
            d.Brands.Select(b => b.BrandId).ToList(),
            d.ServicePincodes.Select(p => p.Code).ToList(),
            d.Status, d.OnboardedOn, d.AccessValidTill,
            d.AccessValidTill != null && d.AccessValidTill < today));
        ApplyNoTracking();
        ApplySplitQuery();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}

internal sealed class DealerByMobileSpec : Specification<Dealer>
{
    public DealerByMobileSpec(string normalizedMobile, Guid? exceptId = null)
    {
        AddCriteria(d => d.Mobile == normalizedMobile);
        if (exceptId is { } id)
        {
            AddCriteria(d => d.Id != id);
        }
    }
}

internal sealed class DealersByMobilesSpec : Specification<Dealer, string>
{
    public DealersByMobilesSpec(IReadOnlyCollection<string> normalizedMobiles)
    {
        AddCriteria(d => normalizedMobiles.Contains(d.Mobile));
        ApplySelector(d => d.Mobile);
        ApplyNoTracking();
    }
}

internal sealed class DealerOfUserSpec : Specification<Dealer>
{
    public DealerOfUserSpec(Guid userId)
    {
        AddCriteria(d => d.UserId == userId);
        ApplyNoTracking();
    }
}
