using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.OpenApi;

namespace Dekovino.BuildingBlocks.Api.OpenApi;

/// <summary>
/// Shared OpenAPI + Swagger UI wiring. The OpenAPI document is produced by the
/// first-party Microsoft.AspNetCore.OpenApi; the interactive UI is served by the
/// Swashbuckle UI assets. A single pair of calls gives EVERY API host an
/// identical, JWT-aware Swagger experience.
/// </summary>
public static class PlatformOpenApiExtensions
{
    private const string SwaggerPath = "swagger";

    /// <summary>Registers OpenAPI document generation with a JWT bearer security scheme.</summary>
    public static IServiceCollection AddPlatformOpenApi(
        this IServiceCollection services,
        string documentTitle)
    {
        services.AddOpenApi(options =>
        {
            options.AddDocumentTransformer((document, _, _) =>
            {
                document.Info = new OpenApiInfo
                {
                    Title = documentTitle,
                    Version = "v1",
                    Description = $"{documentTitle} — OpenAPI 3.1 document.",
                };

                // Microsoft.OpenApi 2.x (used by ASP.NET Core 10) object model.
                document.Components ??= new OpenApiComponents();
                document.Components.SecuritySchemes ??= new Dictionary<string, IOpenApiSecurityScheme>();
                document.Components.SecuritySchemes["Bearer"] = new OpenApiSecurityScheme
                {
                    Type = SecuritySchemeType.Http,
                    Scheme = "bearer",
                    In = ParameterLocation.Header,
                    BearerFormat = "JWT",
                    Description = "Paste a JWT access token (without the 'Bearer ' prefix).",
                };

                // Require the Bearer scheme on every operation so the Authorize
                // button in Swagger UI secures all calls.
                foreach (var path in document.Paths.Values)
                {
                    if (path.Operations is null)
                    {
                        continue;
                    }

                    foreach (var operation in path.Operations.Values)
                    {
                        operation.Security ??= [];
                        operation.Security.Add(new OpenApiSecurityRequirement
                        {
                            [new OpenApiSecuritySchemeReference("Bearer", document)] = [],
                        });
                    }
                }

                return Task.CompletedTask;
            });
        });

        return services;
    }

    /// <summary>
    /// Maps the OpenAPI JSON endpoint and serves Swagger UI at /swagger.
    /// <para>
    /// Enabled in Development always; in other non-production environments when
    /// configuration flag "OpenApi:Enabled" is true; disabled in Production by
    /// default (override with OpenApi:Enabled=true if an internal, protected docs
    /// endpoint is required).
    /// </para>
    /// </summary>
    public static WebApplication UsePlatformOpenApi(this WebApplication app)
    {
        ArgumentNullException.ThrowIfNull(app);
        var enabled = app.Environment.IsDevelopment()
            || app.Configuration.GetValue("OpenApi:Enabled", false);

        if (!enabled)
        {
            return app;
        }

        // /openapi/v1.json (first-party document).
        // Anonymous: the API's fallback policy requires sign-in, but Swagger UI loads the document first.
        app.MapOpenApi().AllowAnonymous();

        // Middleware, so it must run before UseAuthorization (see UsePlatformApi).
        app.UseSwaggerUI(ui =>
        {
            ui.SwaggerEndpoint("/openapi/v1.json", "v1");
            ui.RoutePrefix = SwaggerPath;
            ui.DocumentTitle = "API Docs";
            ui.EnablePersistAuthorization();
        });

        // Opening the API's root address shows the docs.
        app.MapGet("/", () => Results.Redirect($"/{SwaggerPath}")).AllowAnonymous().ExcludeFromDescription();

        return app;
    }
}
