using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.BuildingBlocks.Api.Validation;

/// <summary>
/// Runs the registered <see cref="IValidator{T}"/> for the endpoint's
/// <typeparamref name="T"/> argument before the handler. Invalid input returns
/// a 400 ValidationProblem and the handler never runs, so handlers contain no
/// validation boilerplate. Attach with <see cref="ValidationEndpointExtensions.WithValidation{T}"/>.
/// </summary>
public sealed class ValidationFilter<T> : IEndpointFilter
    where T : class
{
    public async ValueTask<object?> InvokeAsync(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);

        // A missing required body is rejected by model binding before filters run.
        if (context.Arguments.OfType<T>().FirstOrDefault() is not { } argument)
        {
            return await next(context).ConfigureAwait(false);
        }

        var validator = context.HttpContext.RequestServices.GetService<IValidator<T>>()
            ?? throw new InvalidOperationException(
                $"WithValidation<{typeof(T).Name}>() is used but no IValidator<{typeof(T).Name}> is registered.");

        var result = await validator
            .ValidateAsync(argument, context.HttpContext.RequestAborted)
            .ConfigureAwait(false);

        return result.IsValid
            ? await next(context).ConfigureAwait(false)
            : TypedResults.ValidationProblem(ValidationErrors.From(result.Errors));
    }
}

public static class ValidationEndpointExtensions
{
    /// <summary>Validates the <typeparamref name="T"/> argument with its FluentValidation validator.</summary>
    public static RouteHandlerBuilder WithValidation<T>(this RouteHandlerBuilder builder)
        where T : class
    {
        ArgumentNullException.ThrowIfNull(builder);

        return builder
            .AddEndpointFilter<ValidationFilter<T>>()
            .ProducesValidationProblem();
    }
}
