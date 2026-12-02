using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.Serviceability.Application.Pincodes.Contracts;
using Dekovino.Serviceability.Domain.Pincodes;

namespace Dekovino.Serviceability.Application.Pincodes.Specifications;

/// <summary>
/// Projecting, no-tracking, paged search specification. Demonstrates multiple
/// optional filters, ordering, projection to a read model (so only the needed
/// columns are selected) and paging — all provider-agnostic.
/// </summary>
public sealed class SearchPincodesSpec : Specification<ServiceablePincode, ServiceablePincodeDto>
{
    public SearchPincodesSpec(SearchPincodesQuery query)
    {
        ArgumentNullException.ThrowIfNull(query);

        if (!string.IsNullOrWhiteSpace(query.Region))
        {
            var region = query.Region.Trim();
            AddCriteria(p => p.Region == region);
        }

        if (query.IsServiceableOnly is true)
        {
            AddCriteria(p => p.IsServiceable);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            AddCriteria(p => p.Code.Contains(term) || p.Region.Contains(term));
        }

        AddOrderBy(p => p.Code);

        ApplySelector(p => new ServiceablePincodeDto(
            p.Id,
            p.Code,
            p.Region,
            p.IsServiceable,
            p.CreatedAtUtc));

        ApplyNoTracking();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}
