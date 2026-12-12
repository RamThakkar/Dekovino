using Dekovino.BuildingBlocks.Abstractions.Privacy;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Customers.Application.Profiles;
using Dekovino.Notifications.Contracts;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Customers.Api.Endpoints;

/// <summary>The signed-in customer's "Account details", saved addresses and wishlist.</summary>
public static class CustomerAccountEndpoints
{
    public static IEndpointRouteBuilder MapCustomerAccountEndpoints(this IEndpointRouteBuilder app)
    {
        var profile = app.MapApiGroup("customer/profile", CustomerAuthEndpoints.Tag).RequireAuthorization(Permissions.EndUser.AccountManage);
        profile.MapGet("/", async Task<Ok<CustomerProfileDto>> (CustomerProfileService service, ICurrentUser user, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.GetAsync(user.RequireUserId(), cancellationToken)))
            .WithName("GetCustomerProfile").WithSummary("Mobile, name, email, accepted terms and saved addresses.");
        profile.MapPut("/", async Task<Ok<CustomerProfileDto>> (
                CustomerProfileService service, ICurrentUser user, UpdateProfileRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.UpdateAsync(user.RequireUserId(), request, cancellationToken)))
            .WithValidation<UpdateProfileRequest>().WithName("UpdateCustomerProfile").WithSummary("Complete or change the profile (name, email).");

        var addresses = app.MapApiGroup("customer/addresses", CustomerAuthEndpoints.Tag).RequireAuthorization(Permissions.EndUser.AccountManage);
        addresses.MapPost("/", async Task<Ok<CustomerProfileDto>> (
                CustomerProfileService service, ICurrentUser user, SaveAddressRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.AddAddressAsync(user.RequireUserId(), request, cancellationToken)))
            .WithValidation<SaveAddressRequest>().WithName("AddCustomerAddress").WithSummary("Save a delivery address (the first is the default).");
        addresses.MapPut("/{id:guid}", async Task<Ok<CustomerProfileDto>> (
                CustomerProfileService service, ICurrentUser user, Guid id, SaveAddressRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.UpdateAddressAsync(user.RequireUserId(), id, request, cancellationToken)))
            .WithValidation<SaveAddressRequest>().WithName("UpdateCustomerAddress");
        addresses.MapDelete("/{id:guid}", async Task<Ok<CustomerProfileDto>> (
                CustomerProfileService service, ICurrentUser user, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.RemoveAddressAsync(user.RequireUserId(), id, cancellationToken)))
            .WithName("RemoveCustomerAddress");

        var wishlist = app.MapApiGroup("customer/wishlist", CustomerAuthEndpoints.Tag).RequireAuthorization(Permissions.EndUser.AccountManage);
        wishlist.MapGet("/", async Task<Ok<IReadOnlyList<WishlistItemDto>>> (CustomerProfileService service, ICurrentUser user, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.WishlistAsync(user.RequireUserId(), cancellationToken)))
            .WithName("GetCustomerWishlist").WithSummary("Saved designs, newest first.");
        wishlist.MapPut("/{productId:guid}", async Task<Ok<IReadOnlyList<WishlistItemDto>>> (
                CustomerProfileService service, ICurrentUser user, Guid productId, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.SaveAsync(user.RequireUserId(), productId, cancellationToken)))
            .WithName("SaveToCustomerWishlist");
        wishlist.MapDelete("/{productId:guid}", async Task<Ok<IReadOnlyList<WishlistItemDto>>> (
                CustomerProfileService service, ICurrentUser user, Guid productId, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.UnsaveAsync(user.RequireUserId(), productId, cancellationToken)))
            .WithName("RemoveFromCustomerWishlist");
        var requests = app.MapApiGroup("customer/requests", CustomerAuthEndpoints.Tag).RequireAuthorization(Permissions.EndUser.AccountManage);
        requests.MapPost("/feedback", async Task<Ok<LoggedNotice>> (
                CustomerRequestService service, ICurrentUser user, FeedbackRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.FeedbackAsync(user.RequireUserId(), request, cancellationToken)))
            .WithValidation<FeedbackRequest>().WithName("SendCustomerFeedback").WithSummary("Share feedback on a screen or module (goes to Admin).");
        requests.MapPost("/data", async Task<Ok<LoggedNotice>> (
                CustomerRequestService service, ICurrentUser user, DataRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.DataRequestAsync(user.RequireUserId(), request, cancellationToken)))
            .WithValidation<DataRequest>().WithName("SendCustomerDataRequest").WithSummary("Data protection: ask for a copy of your data (Copy) or to delete the account (Delete).");
        requests.MapGet("/data/export", async Task<IResult> (
                IEnumerable<IPersonalDataSource> sources, ICurrentUser user, TimeProvider clock, CancellationToken cancellationToken) =>
            {
                var userId = user.RequireUserId();
                var data = new Dictionary<string, object>(StringComparer.Ordinal) { ["exportedAtUtc"] = clock.GetUtcNow() };
                foreach (var source in sources.OrderBy(s => s.Section, StringComparer.Ordinal))
                {
                    data[source.Section] = await source.ExportAsync(userId, cancellationToken);
                }

                return TypedResults.File(
                    System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(data, new System.Text.Json.JsonSerializerOptions { WriteIndented = true }),
                    "application/json", "my-dekovino-data.json");
            })
            .WithName("ExportCustomerData").WithSummary("Data protection: download everything we hold about you as a JSON file.");
        return app;
    }
}
