using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Contracts.Paging;

namespace Dekovino.BuildingBlocks.Api.Paging;

/// <summary>Maps the internal <see cref="PagedResult{T}"/> to the API wire envelope.</summary>
public static class PagingExtensions
{
    public static PagedResponse<T> ToResponse<T>(this PagedResult<T> result)
    {
        ArgumentNullException.ThrowIfNull(result);
        return PagedResponse<T>.Create(result.Items, result.TotalCount, result.PageNumber, result.PageSize);
    }
}
