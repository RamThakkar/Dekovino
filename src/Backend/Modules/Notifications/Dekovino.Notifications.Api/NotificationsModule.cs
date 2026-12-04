using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Notifications.Application;
using Dekovino.Notifications.Application.Delivery;
using Dekovino.Notifications.Application.DependencyInjection;
using Dekovino.Notifications.Domain;
using Dekovino.Notifications.Infrastructure.DependencyInjection;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Notifications.Api;

/// <summary>Entry point of the Notifications module: the notification log and "Log … request".</summary>
public static class NotificationsModule
{
    public static IServiceCollection AddNotificationsModule(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddNotificationsApplication(configuration);
        services.AddNotificationsInfrastructure(configuration);
        return services;
    }

    public static IEndpointRouteBuilder MapNotificationsModule(this IEndpointRouteBuilder app)
    {
        var group = app.MapApiGroup("notifications", "Notifications").RequireAuthorization(Permissions.SuperAdmin.NotificationsView);

        group.MapGet("/kinds", (NoticeService service) => TypedResults.Ok(service.Kinds())).WithName("ListRequestKinds");
        group.MapGet("/", async Task<Ok<PagedResponse<NoticeDto>>> (
                NoticeService service, [AsParameters] PageRequest page, RecipientKind? recipient, string? kind, string? relatedType, Guid? relatedId,
                string? search, CancellationToken cancellationToken) =>
                TypedResults.Ok((await service.SearchAsync(
                    new SearchNoticesQuery(recipient, kind, relatedType, relatedId, search, page.PageNumber, page.PageSize), cancellationToken)).ToResponse()))
            .WithName("SearchNotices").WithSummary("Newest first; filter by recipient, kind or related record.");
        group.MapPost("/requests", async Task<Created<NoticeDto>> (NoticeService service, LogRequest request, CancellationToken cancellationToken) =>
            {
                var notice = await service.LogAsync(request, cancellationToken);
                return TypedResults.Created(ApiRouteExtensions.ApiPath($"notifications/{notice.Id}"), notice);
            })
            .WithValidation<LogRequest>().RequireAuthorization(Permissions.SuperAdmin.NotificationsAdd).WithName("LogRequest")
            .WithSummary("Record a 'Log … request' action (reset, login email, escalation, follow-up, reminder). Nothing is sent yet.");

        group.MapGet("/{id:guid}/deliveries", async Task<Ok<IReadOnlyList<DeliveryDto>>> (
                DeliveryService service, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.DeliveriesOfAsync(id, cancellationToken)))
            .WithName("ListNoticeDeliveries").WithSummary("The notice's messages per channel: state, attempts, provider id, last error.");

        // Any signed-in app user registers its device for push notifications.
        var devices = app.MapApiGroup("me/push-devices", "Push devices").RequireAuthorization();
        devices.MapPost("/", async Task<NoContent> (DeliveryService service, RegisterPushDeviceRequest request, CancellationToken cancellationToken) =>
            {
                await service.RegisterDeviceAsync(request, cancellationToken);
                return TypedResults.NoContent();
            })
            .WithValidation<RegisterPushDeviceRequest>().WithName("RegisterPushDevice")
            .WithSummary("After sign-in: the app's Expo push token (idempotent; moves the token to this user).");
        devices.MapDelete("/", async Task<NoContent> (DeliveryService service, string token, CancellationToken cancellationToken) =>
            {
                await service.RemoveDeviceAsync(token, cancellationToken);
                return TypedResults.NoContent();
            })
            .WithName("RemovePushDevice").WithSummary("On sign-out: stop push notifications to this device (?token=...).");

        // Any signed-in user's own notifications (designer portal bell, dealer and customer apps).
        var mine = app.MapApiGroup("me/notifications", "My notifications").RequireAuthorization();
        mine.MapGet("/", async Task<Ok<PagedResponse<NoticeDto>>> (
                NoticeService service, ICurrentUser user, [AsParameters] PageRequest page, bool? pendingOnly, CancellationToken cancellationToken) =>
                TypedResults.Ok((await service.SearchForUserAsync(user.RequireUserId(), pendingOnly, page.PageNumber, page.PageSize, cancellationToken))
                    .ToResponse()))
            .WithName("SearchMyNotifications").WithSummary("The signed-in user's notifications, newest first; pendingOnly=true for unread.");
        mine.MapPost("/{id:guid}/acknowledge", async Task<Ok<NoticeDto>> (NoticeService service, ICurrentUser user, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.AcknowledgeForUserAsync(user.RequireUserId(), id, cancellationToken)))
            .WithName("AcknowledgeMyNotification");

        MapClientEndpoints(app);
        return app;
    }

    /// <summary>Client portal: the company's notifications and its requests to Admin. The client comes from the token.</summary>
    private static void MapClientEndpoints(IEndpointRouteBuilder app)
    {
        var notices = app.MapApiGroup("client/notifications", "Client portal").RequireAuthorization(Permissions.Client.NotificationsView);
        notices.MapGet("/", async Task<Ok<PagedResponse<NoticeDto>>> (
                NoticeService service, ICurrentUser user, [AsParameters] PageRequest page, bool? pendingOnly, CancellationToken cancellationToken) =>
                TypedResults.Ok((await service.SearchForClientAsync(user.RequireTenantId(), pendingOnly, page.PageNumber, page.PageSize, cancellationToken))
                    .ToResponse()))
            .WithName("SearchClientNotifications").WithSummary("The company's notifications, newest first; pendingOnly=true for unacknowledged ones.");
        notices.MapPost("/{id:guid}/acknowledge", async Task<Ok<NoticeDto>> (
                NoticeService service, ICurrentUser user, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.AcknowledgeForClientAsync(user.RequireTenantId(), id, cancellationToken)))
            .RequireAuthorization(Permissions.Client.NotificationsEdit).WithName("AcknowledgeClientNotification");

        var requests = app.MapApiGroup("client/requests", "Client portal").RequireAuthorization(Permissions.Client.AccountView);
        requests.MapGet("/kinds", (NoticeService service) => TypedResults.Ok(service.ClientRequestKinds()))
            .WithName("ListClientRequestKinds").WithSummary("Requests the company can send to Admin (Notifications:ClientRequestKinds).");
        requests.MapPost("/", async Task<Created<NoticeDto>> (
                NoticeService service, ICurrentUser user, ClientRequest request, CancellationToken cancellationToken) =>
            {
                var notice = await service.RequestFromClientAsync(user.RequireTenantId(), request, cancellationToken);
                return TypedResults.Created(ApiRouteExtensions.ApiPath($"notifications/{notice.Id}"), notice);
            })
            .WithValidation<ClientRequest>().RequireAuthorization(Permissions.Client.AccountEdit).WithName("SendClientRequest")
            .WithSummary("Ask Admin to reset the password or change the email or mobile number. Logged for Admin; nothing is sent yet.");
    }
}
