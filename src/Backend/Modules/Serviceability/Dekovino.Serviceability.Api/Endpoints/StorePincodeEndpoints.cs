using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.Serviceability.Application.Pincodes;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Serviceability.Api.Endpoints;

/// <summary>"Deliver to &lt;pincode&gt;" on the storefront: whether the platform delivers there.</summary>
public sealed record StorePincodeDto(string Code, bool IsServiceable, string? Region);

/// <summary>The storefront's pincode check, open to guests.</summary>
public static class StorePincodeEndpoints
{
    public static IEndpointRouteBuilder MapStorePincodeEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapApiGroup("store/pincodes", "Storefront").AllowAnonymous()
            .MapGet("/{code}", async Task<Results<Ok<StorePincodeDto>, ValidationProblem>> (
                IPincodeService service, string code, CancellationToken cancellationToken) =>
            {
                if (!Pincode.IsValid(code))
                {
                    return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["code"] = ["Enter a 6-digit pincode."] });
                }

                var found = await service.GetByCodeAsync(Pincode.Create(code).Value, cancellationToken);
                return TypedResults.Ok(new StorePincodeDto(Pincode.Create(code).Value, found?.IsServiceable == true, found?.Region));
            })
            .WithName("CheckStorePincode").WithSummary("Whether orders can be delivered to the pincode.");
        return app;
    }
}
