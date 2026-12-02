using System.Diagnostics;
using Dekovino.BuildingBlocks.Api.Middleware;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Observability;
using Microsoft.Extensions.Options;

namespace Dekovino.Api.Auditing;

/// <summary>
/// Host implementation of <see cref="IAuditContext"/>. The application name is the
/// configured service name; the correlation id is the one the correlation-id
/// middleware assigned to this request (falling back to the trace id), so an
/// audit row can be joined to the request's logs and trace.
/// </summary>
public sealed class HttpAuditContext : IAuditContext
{
    private readonly IHttpContextAccessor _httpContextAccessor;

    public HttpAuditContext(IHttpContextAccessor httpContextAccessor, IOptions<ObservabilityOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _httpContextAccessor = httpContextAccessor;
        ApplicationName = options.Value.ServiceName;
    }

    public string ApplicationName { get; }

    public string? CorrelationId =>
        CorrelationIdMiddleware.Get(_httpContextAccessor.HttpContext)
        ?? Activity.Current?.TraceId.ToHexString();
}
