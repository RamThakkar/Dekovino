using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.Serviceability.Application.Pincodes.Contracts;

namespace Dekovino.Serviceability.Application.Pincodes;

/// <summary>
/// Application-facing use cases for pincode serviceability. The API and the
/// Worker both call this; neither duplicates the business logic.
/// </summary>
public interface IPincodeService
{
    Task<ServiceablePincodeDto> RegisterAsync(
        RegisterPincodeRequest request,
        CancellationToken cancellationToken = default);

    Task<PagedResult<ServiceablePincodeDto>> SearchAsync(
        SearchPincodesQuery query,
        CancellationToken cancellationToken = default);

    Task<ServiceablePincodeDto?> GetByCodeAsync(
        string code,
        CancellationToken cancellationToken = default);

    Task SetServiceableAsync(
        string code,
        bool isServiceable,
        CancellationToken cancellationToken = default);

    Task RemoveAsync(string code, CancellationToken cancellationToken = default);
}
