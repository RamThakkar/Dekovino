using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Notifications.Application.Delivery;
using Dekovino.Notifications.Contracts;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.Extensions.Options;

namespace Dekovino.Api.SystemStatus;

public sealed record TestEmailResultDto(bool WillSendEmail, string Message, Guid NoticeId);

/// <summary>The rest of the System health page: background jobs, activity log, security events, browser errors, setup checklist and the test email.</summary>
public static class SystemStatusEndpoints
{
    public static IServiceCollection AddSystemStatus(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(services);
        services.AddOptions<SystemAlertOptions>().Bind(configuration.GetSection(SystemAlertOptions.SectionName));
        services.AddSingleton<SystemStatusData>();
        services.AddSingleton<SystemEventQueue>();
        services.AddSingleton<ILoggerProvider, SystemEventLoggerProvider>();
        services.AddHostedService<SystemEventWriter>();
        services.AddHostedService<SystemAlertWatcher>();
        return services;
    }

    public static IEndpointRouteBuilder MapSystemStatusEndpoints(this IEndpointRouteBuilder app)
    {
        ArgumentNullException.ThrowIfNull(app);
        var view = app.MapApiGroup("system", "System status").RequireAuthorization(Permissions.SuperAdmin.NotificationsView);
        var platform = app.MapApiGroup("system", "System status").RequireAuthorization(Permissions.SuperAdmin.TenantsAccessAll);

        view.MapGet("/jobs", async Task<Ok<JobsDto>> (SystemStatusData data, CancellationToken cancellationToken) => TypedResults.Ok(await data.JobsAsync(cancellationToken)))
            .WithName("GetSystemJobs").WithSummary("Background worker: heartbeat, job counts by state and the latest failures (read-only).");
        view.MapGet("/setup", (IConfiguration configuration) => TypedResults.Ok(SetupChecklist.Build(configuration)))
            .WithName("GetSystemSetup").WithSummary("What is configured, on or off. Never returns a key, password or token.");
        view.MapPost("/test-email", async Task<Ok<TestEmailResultDto>> (
                INotificationLog log, IOptions<AdminContactOptions> admin, Dekovino.BuildingBlocks.Abstractions.Security.ICurrentUser user, CancellationToken cancellationToken) =>
            {
                var notice = await log.LogAsync(new NoticeEntry("system-test", $"Sent by {user.UserName ?? "an admin"}", "Platform admin", "system", Guid.NewGuid(), null), cancellationToken);
                var hasEmail = !string.IsNullOrWhiteSpace(admin.Value.Email);
                return TypedResults.Ok(new TestEmailResultDto(
                    hasEmail,
                    hasEmail ? "Queued. Check the admin contact mailbox in a minute, and the Messages list here for the result."
                        : "No admin contact email is set, so nothing can be emailed. The test is only shown in the app.",
                    notice.Id));
            })
            .RequireAuthorization(Permissions.SuperAdmin.NotificationsEdit).WithName("SendTestEmail")
            .WithSummary("Queues a test email to the admin contact address, through the normal delivery path.");

        platform.MapGet("/activity", async Task<Ok<PageOf<ActivityDto>>> (
                SystemStatusData data, [AsParameters] PageRequest page, string? user, string? entity, string? action, DateTimeOffset? from, DateTimeOffset? to, CancellationToken cancellationToken) =>
                TypedResults.Ok(await data.ListActivityAsync(user, entity, action, from, to, page.PageNumber, page.PageSize, cancellationToken)))
            .WithName("ListActivity").WithSummary("Who changed what and when (audit trail), newest first. Field names only; values stay in the database.");
        platform.MapGet("/security-events", async Task<Ok<PageOf<SystemEventDto>>> (SystemStatusData data, [AsParameters] PageRequest page, CancellationToken cancellationToken) =>
                TypedResults.Ok(await data.ListEventsAsync("Security", page.PageNumber, page.PageSize, cancellationToken)))
            .WithName("ListSecurityEvents").WithSummary("Failed sign-ins, lock-outs and refresh-token reuse, newest first (kept 30 days).");
        platform.MapGet("/client-errors", async Task<Ok<PageOf<SystemEventDto>>> (SystemStatusData data, [AsParameters] PageRequest page, CancellationToken cancellationToken) =>
                TypedResults.Ok(await data.ListEventsAsync("ClientError", page.PageNumber, page.PageSize, cancellationToken)))
            .WithName("ListClientErrors").WithSummary("Warnings and errors reported by the browser apps, newest first (kept 30 days).");
        platform.MapGet("/alerts", async Task<Ok<PageOf<SystemEventDto>>> (SystemStatusData data, [AsParameters] PageRequest page, CancellationToken cancellationToken) =>
                TypedResults.Ok(await data.ListEventsAsync("Alert", page.PageNumber, page.PageSize, cancellationToken)))
            .WithName("ListSystemAlerts").WithSummary("Alerts the platform raised (and sent to the admin contact), newest first.");
        return app;
    }
}
