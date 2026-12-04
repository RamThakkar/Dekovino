using Dekovino.BuildingBlocks.Api.DependencyInjection;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.Customers.Application.Auth;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Customers.Api.Endpoints;

/// <summary>
/// Customer sign-in and registration with the mobile number and a one-time code. The tokens
/// work like the other apps' (refresh with <c>POST /api/auth/refresh</c>, sign out with
/// <c>/api/auth/logout</c>).
/// </summary>
public static class CustomerAuthEndpoints
{
    public const string Tag = "Customer app";

    public static IEndpointRouteBuilder MapCustomerAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var auth = app.MapApiGroup("customer/auth", Tag).AllowAnonymous().RequireRateLimiting(RateLimitPolicies.Auth);

        auth.MapPost("/code", async Task<Ok<CodeSentDto>> (CustomerAuthService service, RequestCodeRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.RequestCodeAsync(request, cancellationToken)))
            .WithValidation<RequestCodeRequest>().WithName("RequestCustomerCode")
            .WithSummary("Send a sign-in code to the mobile number (SMS or WhatsApp). Limited per number.");

        auth.MapPost("/verify", async Task<Ok<CustomerSignInDto>> (CustomerAuthService service, VerifyCodeRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.VerifyCodeAsync(request, cancellationToken)))
            .WithValidation<VerifyCodeRequest>().WithName("VerifyCustomerCode")
            .WithSummary("Sign in with the code. A new number registers here and must accept the terms (acceptTerms).");

        return app;
    }
}
