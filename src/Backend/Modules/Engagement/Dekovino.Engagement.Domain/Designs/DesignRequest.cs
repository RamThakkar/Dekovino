using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.Engagement.Domain.Designs;

public enum DesignRequestStatus
{
    New = 0,
    Assigned = 1,
    InProgress = 2,
    Delivered = 3,
    Cancelled = 4,
}

/// <summary>
/// A customer's custom design request (platform-wide), optionally for a paid
/// package, worked on by one designer. Flow: New → Assigned → InProgress →
/// Delivered; Cancelled from any open state. While in progress the designer attaches
/// the hotspots on the customer's room photo and/or a final image
/// (<see cref="IsReadyToReturn"/>); delivering needs one of them. Once delivered, the customer
/// tries designs on the hotspots and saves versions of the room (<see cref="Looks"/>).
/// </summary>
public sealed class DesignRequest : AuditableAggregate
{
    public const int CodeMaxLength = 32;
    public const int TitleMaxLength = 200;
    public const int BriefMaxLength = 2000;
    public const int NameMaxLength = 200;
    public const int FileKeyMaxLength = 512;

    private DesignRequest()
    {
        Code = string.Empty;
        Title = string.Empty;
        CustomerName = string.Empty;
    }

    public string Code { get; private set; }

    public string Title { get; private set; }

    public string? Brief { get; private set; }

    public string CustomerName { get; private set; }

    public string? CustomerMobile { get; private set; }

    /// <summary>The Billing package bought for this request, if any.</summary>
    public Guid? PackageId { get; private set; }

    /// <summary>The customer account that asked in the customer app (and paid for the package); null when entered by staff.</summary>
    public Guid? CustomerUserId { get; private set; }

    /// <summary>Storage key of the customer's reference image (private).</summary>
    public string? ReferenceImageKey { get; private set; }

    public Guid? DesignerId { get; private set; }

    public DesignRequestStatus Status { get; private set; }

    /// <summary>Storage key of the designer's final image (private); required to deliver.</summary>
    public string? ResultImageKey { get; private set; }

    public DateTimeOffset? ResultAttachedAtUtc { get; private set; }

    /// <summary>When the designer started ("Design in progress").</summary>
    public DateTimeOffset? StartedAtUtc { get; private set; }

    /// <summary>When the design was returned to the customer.</summary>
    public DateTimeOffset? DeliveredAtUtc { get; private set; }

    public DateTimeOffset RaisedAtUtc { get; private set; }

    public DateTimeOffset StatusChangedAtUtc { get; private set; }

    /// <summary>The hotspots (JSON); null when there are none.</summary>
    public string? HotspotsJson { get; private set; }

    /// <summary>The customer's saved versions of the room (JSON); null when there are none.</summary>
    public string? LooksJson { get; private set; }

    /// <summary>The areas of the room photo the designer marked as changeable.</summary>
    public IReadOnlyList<Hotspot> Hotspots => DesignScene.Read<Hotspot>(HotspotsJson);

    /// <summary>The customer's saved versions of the room.</summary>
    public IReadOnlyList<DesignLook> Looks => DesignScene.Read<DesignLook>(LooksJson);

    /// <summary>Whether the designer's work is attached: hotspots on the photo or a final image.</summary>
    public bool HasDesign => ResultImageKey is not null || HotspotsJson is not null;

    public bool IsOpen => Status is not (DesignRequestStatus.Delivered or DesignRequestStatus.Cancelled);

    /// <summary>"Ready to return": in progress with the final image attached.</summary>
    public bool IsReadyToReturn => Status == DesignRequestStatus.InProgress && HasDesign;

    /// <summary>
    /// Who may see the room photo. A customer's photo is private: only that customer and the
    /// assigned designer. A request staff entered (no customer account) is visible to staff.
    /// </summary>
    public bool IsReferenceVisibleTo(Guid? viewerId) =>
        CustomerUserId is not { } owner || (viewerId is { } viewer && (viewer == owner || viewer == DesignerId));

    /// <summary>
    /// Who may see the final visualisation: the assigned designer, and the customer once it is
    /// returned (Delivered). Nobody else sees a customer's design.
    /// </summary>
    public bool IsResultVisibleTo(Guid? viewerId) =>
        CustomerUserId is not { } owner
        || (viewerId is { } viewer && (viewer == DesignerId || (viewer == owner && Status == DesignRequestStatus.Delivered)));

    public static DesignRequest Raise(
        string code, string title, string? brief, string customerName, string? customerMobile, Guid? packageId, string? referenceImageKey,
        DateTimeOffset now, Guid? customerUserId = null) =>
        new()
        {
            Id = Guid.CreateVersion7(),
            Code = EngagementErrors.Required(code, CodeMaxLength, "Code"),
            Title = EngagementErrors.Required(title, TitleMaxLength, "Title"),
            Brief = EngagementErrors.Optional(brief, BriefMaxLength, "Brief"),
            CustomerName = EngagementErrors.Required(customerName, NameMaxLength, "Customer name"),
            CustomerMobile = EngagementErrors.Optional(customerMobile, 20, "Customer mobile"),
            PackageId = packageId,
            CustomerUserId = customerUserId,
            ReferenceImageKey = EngagementErrors.Optional(referenceImageKey, FileKeyMaxLength, "Reference image"),
            Status = DesignRequestStatus.New,
            RaisedAtUtc = now,
            StatusChangedAtUtc = now,
        };

    /// <summary>Assigns (or reassigns) the designer; a new request becomes Assigned.</summary>
    public void Assign(Guid designerId, DateTimeOffset now)
    {
        EnsureOpen();
        DesignerId = designerId;
        if (Status == DesignRequestStatus.New)
        {
            Move(DesignRequestStatus.Assigned, now);
        }
    }

    public void ChangeStatus(DesignRequestStatus to, DateTimeOffset now)
    {
        EnsureOpen();
        var allowed = to switch
        {
            DesignRequestStatus.InProgress => DesignerId is not null && Status is DesignRequestStatus.Assigned,
            DesignRequestStatus.Delivered => Status is DesignRequestStatus.InProgress,
            DesignRequestStatus.Cancelled => true,
            _ => false,
        };

        if (!allowed)
        {
            throw new DomainException($"A design request can't move from {Status} to {to}.", EngagementErrors.InvalidTransition);
        }

        if (to == DesignRequestStatus.Delivered && !HasDesign)
        {
            throw new DomainException("Mark the hotspots on the room photo (or attach a final image) before returning the design.", EngagementErrors.ResultRequired);
        }

        Move(to, now);
        if (to == DesignRequestStatus.InProgress)
        {
            StartedAtUtc ??= now;
        }
        else if (to == DesignRequestStatus.Delivered)
        {
            DeliveredAtUtc = now;
        }
    }

    /// <summary>
    /// Attaches (or replaces) the final image while the request is in progress; returns the
    /// replaced image's key so the caller can delete it once saved.
    /// </summary>
    public string? AttachResult(string imageKey, DateTimeOffset now)
    {
        EnsureOpen();
        if (Status != DesignRequestStatus.InProgress)
        {
            throw new DomainException("Start the design before attaching the final image.", EngagementErrors.InvalidTransition);
        }

        var replaced = ResultImageKey;
        ResultImageKey = EngagementErrors.Required(imageKey, FileKeyMaxLength, "Final image");
        ResultAttachedAtUtc = now;
        return replaced;
    }

    /// <summary>
    /// Saves the hotspots on the customer's room photo while the design is in progress (an
    /// empty list removes them). Products are checked by the caller.
    /// </summary>
    public void SetHotspots(IReadOnlyList<Hotspot> hotspots, DateTimeOffset now)
    {
        ArgumentNullException.ThrowIfNull(hotspots);
        EnsureOpen();
        if (Status != DesignRequestStatus.InProgress)
        {
            throw new DomainException("Start the design before marking hotspots.", EngagementErrors.InvalidTransition);
        }

        if (ReferenceImageKey is null)
        {
            throw new DomainException("This request has no room photo to mark; attach a final image instead.", EngagementErrors.PhotoRequired);
        }

        HotspotsJson = DesignScene.Write(DesignScene.Check(hotspots));
        ResultAttachedAtUtc = now;
    }

    /// <summary>The customer's saved versions of the delivered room (replaces the list).</summary>
    public void SaveLooks(IReadOnlyList<DesignLook> looks, DateTimeOffset now)
    {
        ArgumentNullException.ThrowIfNull(looks);
        if (Status != DesignRequestStatus.Delivered || HotspotsJson is null)
        {
            throw new DomainException("Versions can be saved once the designer returns the room with hotspots.", EngagementErrors.InvalidTransition);
        }

        LooksJson = DesignScene.Write(DesignScene.Check(looks, Hotspots, now));
    }

    private void EnsureOpen()
    {
        if (!IsOpen)
        {
            throw new DomainException($"The request is already {Status}.", EngagementErrors.InvalidTransition);
        }
    }

    private void Move(DesignRequestStatus to, DateTimeOffset now)
    {
        Status = to;
        StatusChangedAtUtc = now;
    }
}
