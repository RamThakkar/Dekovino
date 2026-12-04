using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Messaging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.Notifications.Domain;
using FluentValidation;

namespace Dekovino.Notifications.Application.Delivery;

/// <summary>An app registers its push token after sign-in (<c>platform</c>: ios or android).</summary>
public sealed record RegisterPushDeviceRequest(string Token, string Platform);

public sealed class RegisterPushDeviceRequestValidator : AbstractValidator<RegisterPushDeviceRequest>
{
    public RegisterPushDeviceRequestValidator()
    {
        RuleFor(x => x.Token).NotEmpty().MaximumLength(PushDevice.TokenMaxLength);
        RuleFor(x => x.Platform).NotEmpty().Must(p => p is not null && (p.Equals("ios", StringComparison.OrdinalIgnoreCase) || p.Equals("android", StringComparison.OrdinalIgnoreCase)))
            .WithMessage("Use ios or android.");
    }
}

/// <summary>One message of a notice, for support ("did the dealer get it?").</summary>
public sealed record DeliveryDto(
    Guid Id, MessageChannel Channel, string Address, DeliveryState State, int Attempts, DateTimeOffset NextAttemptAtUtc,
    string? Provider, string? ProviderMessageId, string? LastError, DateTimeOffset CreatedAtUtc, DateTimeOffset? CompletedAtUtc);

internal sealed class DeviceByTokenSpec : Specification<PushDevice>
{
    public DeviceByTokenSpec(string token) => AddCriteria(d => d.Token == token);
}

internal sealed class DeliveriesOfNoticeSpec : Specification<NoticeDelivery>
{
    public DeliveriesOfNoticeSpec(Guid noticeId)
    {
        AddCriteria(d => d.NoticeId == noticeId);
        AddOrderBy(d => d.CreatedAtUtc);
        ApplyNoTracking();
    }
}

/// <summary>Push devices of the signed-in user, and the deliveries of a notice.</summary>
public sealed class DeliveryService
{
    private readonly IRepository<PushDevice> _devices;
    private readonly IReadRepository<Notice> _notices;
    private readonly IReadRepository<NoticeDelivery> _deliveries;
    private readonly INotificationsUnitOfWork _unitOfWork;
    private readonly ICurrentUser _currentUser;
    private readonly IClock _clock;

    public DeliveryService(
        IRepository<PushDevice> devices, IReadRepository<Notice> notices, IReadRepository<NoticeDelivery> deliveries,
        INotificationsUnitOfWork unitOfWork, ICurrentUser currentUser, IClock clock)
    {
        _devices = devices;
        _notices = notices;
        _deliveries = deliveries;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _clock = clock;
    }

    /// <summary>Registers (or moves to this user) the device's token. Idempotent.</summary>
    public async Task RegisterDeviceAsync(RegisterPushDeviceRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var userId = CurrentUserId();
        var token = request.Token.Trim();
        var existing = await _devices.FirstOrDefaultAsync(new DeviceByTokenSpec(token), cancellationToken).ConfigureAwait(false);
        if (existing is null)
        {
            await _devices.AddAsync(PushDevice.Register(userId, token, request.Platform, _clock.UtcNow), cancellationToken).ConfigureAwait(false);
        }
        else
        {
            existing.Refresh(userId, request.Platform, _clock.UtcNow);
        }

        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
    }

    /// <summary>Sign-out on a device: stop pushing to it. Only the device's own user can remove it.</summary>
    public async Task RemoveDeviceAsync(string token, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(token);
        var device = await _devices.FirstOrDefaultAsync(new DeviceByTokenSpec(token.Trim()), cancellationToken).ConfigureAwait(false);
        if (device is not null && device.UserId == CurrentUserId())
        {
            _devices.Remove(device);
            await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }
    }

    /// <summary>The messages of a notice; an unknown notice is reported as not found, not as an empty list.</summary>
    public async Task<IReadOnlyList<DeliveryDto>> DeliveriesOfAsync(Guid noticeId, CancellationToken cancellationToken = default)
    {
        if (!await _notices.ExistsAsync(noticeId, cancellationToken).ConfigureAwait(false))
        {
            throw new NotFoundException($"Notification {noticeId} was not found.", "notifications.not_found");
        }

        return (await _deliveries.ListAsync(new DeliveriesOfNoticeSpec(noticeId), cancellationToken).ConfigureAwait(false))
            .Select(d => new DeliveryDto(
                d.Id, d.Channel, d.Address, d.State, d.Attempts, d.NextAttemptAtUtc, d.Provider, d.ProviderMessageId, d.LastError,
                d.CreatedAtUtc, d.CompletedAtUtc))
            .ToList();
    }

    private Guid CurrentUserId() => _currentUser.RequireUserId();
}
