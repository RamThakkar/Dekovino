using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.Engagement.Domain.Designs;

/// <summary>
/// A sample room for the storefront visualizer (platform-wide, not a customer's): a photo the
/// designer uploaded, a name and room type ("Kitchen"), and the hotspots drawn on it. A draft
/// is seen by designers only; once published, every storefront visitor can try designs on it,
/// guests included.
/// </summary>
public sealed class RoomScene : AuditableAggregate
{
    public const int CodeMaxLength = 32;
    public const int NameMaxLength = 100;
    public const int RoomTypeMaxLength = 50;
    public const int FileKeyMaxLength = 512;

    private RoomScene()
    {
        Code = string.Empty;
        Name = string.Empty;
        RoomType = string.Empty;
        ImageKey = string.Empty;
    }

    public string Code { get; private set; }

    public string Name { get; private set; }

    /// <summary>Where the room is (any text: "Kitchen", "Bedroom"); the visualizer groups rooms by it.</summary>
    public string RoomType { get; private set; }

    /// <summary>Storage key of the room photo (public: shown to every visitor once published).</summary>
    public string ImageKey { get; private set; }

    /// <summary>The hotspots (JSON); null when there are none yet.</summary>
    public string? HotspotsJson { get; private set; }

    public bool IsPublished { get; private set; }

    public DateTimeOffset? PublishedAtUtc { get; private set; }

    public IReadOnlyList<Hotspot> Hotspots => DesignScene.Read<Hotspot>(HotspotsJson);

    public static RoomScene Create(string code, string name, string roomType, string imageKey) =>
        new()
        {
            Id = Guid.CreateVersion7(),
            Code = EngagementErrors.Required(code, CodeMaxLength, "Code"),
            Name = EngagementErrors.Required(name, NameMaxLength, "Scene name"),
            RoomType = EngagementErrors.Required(roomType, RoomTypeMaxLength, "Room type"),
            ImageKey = EngagementErrors.Required(imageKey, FileKeyMaxLength, "Room photo"),
        };

    /// <summary>Renames the scene, changes its type, or replaces the photo (the hotspots stay).</summary>
    public void Change(string name, string roomType, string? imageKey)
    {
        Name = EngagementErrors.Required(name, NameMaxLength, "Scene name");
        RoomType = EngagementErrors.Required(roomType, RoomTypeMaxLength, "Room type");
        if (imageKey is not null)
        {
            ImageKey = EngagementErrors.Required(imageKey, FileKeyMaxLength, "Room photo");
        }
    }

    /// <summary>Replaces the hotspots. A published scene stays published only while it has some.</summary>
    public void SetHotspots(IReadOnlyList<Hotspot> hotspots)
    {
        HotspotsJson = DesignScene.Write(DesignScene.Check(hotspots));
        if (HotspotsJson is null && IsPublished)
        {
            throw new DomainException("A published room needs at least one hotspot. Unpublish it first.", EngagementErrors.SceneEmpty);
        }
    }

    /// <summary>Shows the scene to every storefront visitor; it needs at least one hotspot.</summary>
    public void Publish(DateTimeOffset now)
    {
        if (HotspotsJson is null)
        {
            throw new DomainException("Mark at least one hotspot before publishing the room.", EngagementErrors.SceneEmpty);
        }

        if (!IsPublished)
        {
            IsPublished = true;
            PublishedAtUtc = now;
        }
    }

    public void Unpublish() => IsPublished = false;
}
