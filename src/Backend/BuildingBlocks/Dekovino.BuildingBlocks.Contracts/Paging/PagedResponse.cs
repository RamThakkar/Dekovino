namespace Dekovino.BuildingBlocks.Contracts.Paging;

/// <summary>
/// Standard paged list envelope returned by every list endpoint across all
/// modules. This is the API WIRE shape (distinct from the internal domain
/// PagedResult&lt;T&gt;), so the HTTP contract is stable and consistent platform-wide.
/// </summary>
public sealed record PagedResponse<T>
{
    public required IReadOnlyList<T> Items { get; init; }

    public required long TotalCount { get; init; }

    public required int PageNumber { get; init; }

    public required int PageSize { get; init; }

    public int TotalPages => PageSize == 0 ? 0 : (int)Math.Ceiling(TotalCount / (double)PageSize);

    public bool HasPrevious => PageNumber > 1;

    public bool HasNext => PageNumber < TotalPages;

    public static PagedResponse<T> Create(IReadOnlyList<T> items, long totalCount, int pageNumber, int pageSize) =>
        new()
        {
            Items = items,
            TotalCount = totalCount,
            PageNumber = pageNumber,
            PageSize = pageSize,
        };

    public static PagedResponse<T> Empty(int pageNumber, int pageSize) =>
        Create([], 0, pageNumber, pageSize);
}
