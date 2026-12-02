using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using OpenTelemetry.Logs;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;

namespace Dekovino.BuildingBlocks.Observability.DependencyInjection;

/// <summary>
/// Shared OpenTelemetry + structured logging wiring. Exports via OTLP to the AWS
/// Distro for OpenTelemetry (ADOT) collector sidecar, which forwards to CloudWatch
/// and X-Ray. Standard resource attributes (service name, environment) are set so
/// every signal is consistently labelled.
/// </summary>
public static class ObservabilityExtensions
{
    public static IHostApplicationBuilder AddPlatformObservability(
        this IHostApplicationBuilder builder,
        string serviceName)
    {
        ArgumentNullException.ThrowIfNull(builder);
        ArgumentException.ThrowIfNullOrWhiteSpace(serviceName);

        var environment = builder.Environment.EnvironmentName;
        var otlpEndpoint = builder.Configuration["OpenTelemetry:OtlpEndpoint"];

        var resource = ResourceBuilder.CreateDefault()
            .AddService(serviceName: serviceName, serviceVersion: GetVersion())
            .AddAttributes(new KeyValuePair<string, object>[]
            {
                new("deployment.environment", environment),
            });

        // Structured logs through the OpenTelemetry logging pipeline.
        builder.Logging.AddOpenTelemetry(logging =>
        {
            logging.IncludeScopes = true;
            logging.IncludeFormattedMessage = true;
            logging.SetResourceBuilder(resource);
            if (!string.IsNullOrWhiteSpace(otlpEndpoint))
            {
                logging.AddOtlpExporter(o => o.Endpoint = new Uri(otlpEndpoint));
            }
        });

        builder.Services.AddOpenTelemetry()
            .ConfigureResource(r => r
                .AddService(serviceName: serviceName, serviceVersion: GetVersion())
                .AddAttributes(new KeyValuePair<string, object>[]
                {
                    new("deployment.environment", environment),
                }))
            .WithTracing(tracing =>
            {
                tracing
                    .AddAspNetCoreInstrumentation(o => o.RecordException = true)
                    .AddHttpClientInstrumentation()
                    .AddSqlClientInstrumentation(o =>
                    {
                        o.SetDbStatementForText = false; // never capture raw SQL/params by default
                        o.RecordException = true;
                    });

                if (!string.IsNullOrWhiteSpace(otlpEndpoint))
                {
                    tracing.AddOtlpExporter(o => o.Endpoint = new Uri(otlpEndpoint));
                }
            })
            .WithMetrics(metrics =>
            {
                metrics
                    .AddAspNetCoreInstrumentation()
                    .AddHttpClientInstrumentation()
                    .AddRuntimeInstrumentation();

                if (!string.IsNullOrWhiteSpace(otlpEndpoint))
                {
                    metrics.AddOtlpExporter(o => o.Endpoint = new Uri(otlpEndpoint));
                }
            });

        return builder;
    }

    private static string GetVersion() =>
        typeof(ObservabilityExtensions).Assembly.GetName().Version?.ToString() ?? "0.0.0";
}
