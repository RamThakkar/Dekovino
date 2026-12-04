using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Serviceability.Contracts;

namespace Dekovino.Serviceability.Application.Pincodes;

/// <summary><see cref="IPincodeDirectory"/> over the pincode master.</summary>
internal sealed class PincodeDirectory(IPincodeService pincodes) : IPincodeDirectory
{
    public async Task<bool> IsServiceableAsync(string pincode, CancellationToken cancellationToken = default) =>
        Pincode.IsValid(pincode)
        && (await pincodes.GetByCodeAsync(Pincode.Create(pincode).Value, cancellationToken).ConfigureAwait(false))?.IsServiceable == true;
}
