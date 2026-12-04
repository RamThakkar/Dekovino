using Microsoft.AspNetCore.Http;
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
/// Shared OpenTelemetry + structured logging wiring for every host. Exports via
/// OTLP to the AWS Distro for OpenTelemetry (ADOT) sidecar, which forwards to
/// CloudWatch and X-Ray. All settings come from <see cref="ObservabilityOptions"/>.
/// </summary>
public static class ObservabilityExtensions
{
    public static IHostApplicationBuilder AddPlatformObservability(this IHostApplicationBuilder builder)
    {
        ArgumentNullException.ThrowIfNull(builder);

        builder.Services.AddOptions<ObservabilityOptions>()
            .Bind(builder.Configuration.GetSection(ObservabilityOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        var options = builder.Configuration.GetSection(ObservabilityOptions.SectionName).Get<ObservabilityOptions>()
            ?? throw new InvalidOperationException($"Configuration section '{ObservabilityOptions.SectionName}' is missing.");
        if (string.IsNullOrWhiteSpace(options.ServiceName))
        {
            throw new InvalidOperationException($"{ObservabilityOptions.SectionName}:ServiceName is required.");
        }

        var version = string.IsNullOrWhiteSpace(options.ServiceVersion) ? AssemblyVersion() : options.ServiceVersion;
        var environment = builder.Environment.EnvironmentName;
        Uri? otlp = string.IsNullOrWhiteSpace(options.OtlpEndpoint) ? null : new Uri(options.OtlpEndpoint);

        void ConfigureResource(ResourceBuilder resource) => resource
            .AddService(serviceName: options.ServiceName, serviceVersion: version)
            .AddAttributes([new KeyValuePair<string, object>("deployment.environment", environment)]);

        // Structured logs through the OpenTelemetry pipeline. Scopes carry the
        // correlation id, user and tenant pushed by the request middleware.
        builder.Logging.AddOpenTelemetry(logging =>
        {
            logging.IncludeScopes = true;
            logging.IncludeFormattedMessage = true;
            var resource = ResourceBuilder.CreateDefault();
            ConfigureResource(resource);
            logging.SetResourceBuilder(resource);
            if (otlp is not null)
            {
                logging.AddOtlpExporter(o => o.Endpoint = otlp);
            }
        });

        builder.Services.AddOpenTelemetry()
            .ConfigureResource(ConfigureResource)
            .WithTracing(tracing =>
            {
                tracing
                    .SetSampler(new ParentBasedSampler(new TraceIdRatioBasedSampler(options.TraceSampleRatio)))
                    .AddAspNetCoreInstrumentation(o =>
                    {
                        o.RecordException = true;
                        o.Filter = context => !IsUntraced(context.Request.Path, options.UntracedPathPrefixes);
                    })
                    .AddHttpClientInstrumentation(o => o.RecordException = true)
                    .AddSqlClientInstrumentation(o =>
                    {
                        o.SetDbStatementForText = options.RecordSqlText;
                        o.RecordException = true;
                    })
                    // Custom spans (messaging sends, payment gateway calls) use the "Dekovino." prefix.
                    .AddSource($"{nameof(Dekovino)}.*");

                if (otlp is not null)
                {
                    tracing.AddOtlpExporter(o => o.Endpoint = otlp);
                }
            })
            .WithMetrics(metrics =>
            {
                metrics
                    .AddAspNetCoreInstrumentation()
                    .AddHttpClientInstrumentation()
                    .AddRuntimeInstrumentation()
                    // Custom meters (cache hit/miss, security events, ...) all use the "Dekovino." prefix.
                    .AddMeter($"{nameof(Dekovino)}.*");

                if (otlp is not null)
                {
                    metrics.AddOtlpExporter(o => o.Endpoint = otlp);
                }
            });

        return builder;
    }

    private static bool IsUntraced(PathString path, string[] prefixes) =>
        prefixes.Any(prefix => path.StartsWithSegments(prefix, StringComparison.OrdinalIgnoreCase));

    private static string AssemblyVersion() =>
        System.Reflection.Assembly.GetEntryAssembly()?.GetName().Version?.ToString() ?? "0.0.0";
}
