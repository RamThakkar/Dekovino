namespace Dekovino.BuildingBlocks.Contracts.Paging;

/// <summary>
/// Common paging + sorting request shape accepted by list endpoints. Clamps to
/// sane bounds so a caller cannot request an unbounded page.
/// </summary>
public sealed record PageRequest
{
    public const int MaxPageSize = 100;

    private readonly int _pageNumber = 1;
    private readonly int _pageSize = 20;

    public int PageNumber
    {
        get => _pageNumber;
        init => _pageNumber = value < 1 ? 1 : value;
    }

    public int PageSize
    {
        get => _pageSize;
        init => _pageSize = value is < 1 or > MaxPageSize ? Math.Clamp(value, 1, MaxPageSize) : value;
    }

    /// <summary>Optional free-text search term.</summary>
    public string? Search { get; init; }

    /// <summary>Optional sort field name (validated per-endpoint).</summary>
    public string? SortBy { get; init; }

    /// <summary>Sort direction; defaults to ascending.</summary>
    public bool SortDescending { get; init; }
}
