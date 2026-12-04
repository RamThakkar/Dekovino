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
/// Delivered; Cancelled from any open state.
/// </summary>
public sealed class DesignRequest : Entity, IAggregateRoot, IAuditableEntity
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

    /// <summary>Storage key of the customer's reference image (private).</summary>
    public string? ReferenceImageKey { get; private set; }

    public Guid? DesignerId { get; private set; }

    public DesignRequestStatus Status { get; private set; }

    public DateTimeOffset RaisedAtUtc { get; private set; }

    public DateTimeOffset StatusChangedAtUtc { get; private set; }

    public DateTimeOffset CreatedAtUtc { get; set; }

    public string? CreatedBy { get; set; }

    public DateTimeOffset? ModifiedAtUtc { get; set; }

    public string? ModifiedBy { get; set; }

    public bool IsOpen => Status is not (DesignRequestStatus.Delivered or DesignRequestStatus.Cancelled);

    public static DesignRequest Raise(
        string code, string title, string? brief, string customerName, string? customerMobile, Guid? packageId, string? referenceImageKey,
        DateTimeOffset now) =>
        new()
        {
            Id = Guid.CreateVersion7(),
            Code = EngagementErrors.Required(code, CodeMaxLength, "Code"),
            Title = EngagementErrors.Required(title, TitleMaxLength, "Title"),
            Brief = EngagementErrors.Optional(brief, BriefMaxLength, "Brief"),
            CustomerName = EngagementErrors.Required(customerName, NameMaxLength, "Customer name"),
            CustomerMobile = EngagementErrors.Optional(customerMobile, 20, "Customer mobile"),
            PackageId = packageId,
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

        Move(to, now);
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
