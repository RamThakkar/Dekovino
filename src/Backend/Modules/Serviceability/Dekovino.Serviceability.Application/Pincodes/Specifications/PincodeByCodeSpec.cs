using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.Serviceability.Domain.Pincodes;

namespace Dekovino.Serviceability.Application.Pincodes.Specifications;

/// <summary>
/// Single-pincode lookup by exact code. Tracking is on by default so the result
/// can be mutated and saved through the unit of work.
/// </summary>
public sealed class PincodeByCodeSpec : Specification<ServiceablePincode>
{
    public PincodeByCodeSpec(string code)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(code);
        AddCriteria(p => p.Code == code);
    }
}
