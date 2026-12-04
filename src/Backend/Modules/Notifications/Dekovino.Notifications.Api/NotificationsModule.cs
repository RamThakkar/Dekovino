using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Notifications.Application;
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
        return app;
    }
}
