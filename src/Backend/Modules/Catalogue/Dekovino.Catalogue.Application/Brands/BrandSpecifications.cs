using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.Catalogue.Contracts;
using Dekovino.Catalogue.Domain.Brands;

namespace Dekovino.Catalogue.Application.Brands;

/// <summary>A brand list row before category names and the thumbnail URL are added.</summary>
public sealed record BrandRow(
    Guid Id,
    string Code,
    Guid ClientId,
    string Name,
    List<Guid> CategoryIds,
    DateOnly OnboardedOn,
    DateOnly AccessValidTill,
    BrandStatus Status,
    string? ThumbnailKey);

internal sealed class SearchBrandsSpec : Specification<Brand, BrandRow>
{
    public SearchBrandsSpec(SearchBrandsQuery query)
    {
        var clientId = query.ClientId;
        AddCriteria(b => b.TenantId == clientId);

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            AddCriteria(b => b.Name.Contains(term) || b.Code.Contains(term));
        }

        AddOrderBy(b => b.Name);
        AddOrderBy(b => b.Id);
        ApplySelector(b => new BrandRow(
            b.Id, b.Code, b.TenantId, b.Name, b.Categories.Select(c => c.CategoryId).ToList(),
            b.OnboardedOn, b.AccessValidTill, b.Status, b.ThumbnailKey));
        ApplyNoTracking();
        ApplySplitQuery();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}

internal sealed class BrandNameTakenSpec : Specification<Brand>
{
    public BrandNameTakenSpec(Guid clientId, string name)
    {
        var trimmed = name.Trim();
        AddCriteria(b => b.TenantId == clientId && b.Name == trimmed);
    }
}

/// <summary>Brand references for other modules (<see cref="IBrandDirectory"/>).</summary>
internal sealed class BrandRefsSpec : Specification<Brand, BrandRef>
{
    public BrandRefsSpec(Guid clientId, IReadOnlyCollection<Guid>? ids, IReadOnlyCollection<string>? names)
    {
        AddCriteria(b => b.TenantId == clientId);
        if (ids is not null)
        {
            AddCriteria(b => ids.Contains(b.Id));
        }

        if (names is not null)
        {
            AddCriteria(b => names.Contains(b.Name));
        }

        AddOrderBy(b => b.Name);
        ApplySelector(b => new BrandRef(b.Id, b.Code, b.Name));
        ApplyNoTracking();
    }
}
