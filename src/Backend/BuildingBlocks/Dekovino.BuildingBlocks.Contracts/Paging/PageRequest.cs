namespace Dekovino.BuildingBlocks.Contracts.Paging;

/// <summary>
/// Paging query parameters accepted by every list endpoint
/// (<c>?pageNumber=2&amp;pageSize=50</c>). Bind with <c>[AsParameters] PageRequest page</c>.
/// Both values are optional. API callers outside the range get a 400 (the
/// PageRequestValidation filter in BuildingBlocks.Api); the clamping here is a
/// safety net, so nothing can ever request page 0 or an unbounded page.
/// </summary>
public sealed record PageRequest
{
    public const int DefaultPageSize = 20;
    public const int MaxPageSize = 100;

    // Parameter names and types must match the properties: minimal APIs bind
    // [AsParameters] types through this constructor (defaults make both optional).
    public PageRequest(int pageNumber = 1, int pageSize = DefaultPageSize)
    {
        PageNumber = Math.Max(pageNumber, 1);
        PageSize = Math.Clamp(pageSize, 1, MaxPageSize);
    }

    /// <summary>1-based page number.</summary>
    public int PageNumber { get; }

    /// <summary>Rows per page, 1 to <see cref="MaxPageSize"/>.</summary>
    public int PageSize { get; }

    /// <summary>Rows to skip for this page.</summary>
    public int Skip => (PageNumber - 1) * PageSize;
}
