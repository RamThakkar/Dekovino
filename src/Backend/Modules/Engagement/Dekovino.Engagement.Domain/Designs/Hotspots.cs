using System.Text.Json;
using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.Engagement.Domain.Designs;

/// <summary>A corner of a hotspot's outline, as a fraction of the photo's width (X) and height (Y).</summary>
public sealed record HotspotPoint(double X, double Y);

/// <summary>
/// An area of the customer's room photo the designer marked as changeable (a wall, a wardrobe
/// door, a bed back): its outline, the designs the designer suggests for it, and the designer's
/// pick, and optionally what kind of surface it is (any text the designer types, such as
/// "Upper cabinet"). The customer tries any design on it in the visualizer. For an angled surface
/// the designer also marks its four real corners (<c>Plane</c>: top-left, top-right, bottom-right,
/// bottom-left) and may give its real size, so the design is tilted to match and shown at true scale.
/// <c>Holes</c> are areas inside the outline that stay as the photo (a clock on a wall, a socket).
/// </summary>
public sealed record Hotspot(string Id, string Name, IReadOnlyList<HotspotPoint> Points, IReadOnlyList<Guid> SuggestedProductIds, Guid? PickProductId,
    string? SurfaceType = null, IReadOnlyList<HotspotPoint>? Plane = null, double? RealWidthCm = null, double? RealHeightCm = null,
    double? TextureWidthCm = null, int? TextureRotation = null,
    IReadOnlyList<IReadOnlyList<HotspotPoint>>? Holes = null);

/// <summary>A version of the room the customer saved: the design on each hotspot (by hotspot id).</summary>
public sealed record DesignLook(string Id, string Name, IReadOnlyDictionary<string, Guid> Assignments, DateTimeOffset SavedAtUtc);

/// <summary>The limits and checks of hotspots and saved looks; stored as JSON on the request.</summary>
public static class DesignScene
{
    public const int MaxHotspots = 20;
    public const int MinPoints = 3;
    public const int MaxPoints = 40;
    public const int MaxHoles = 8;
    public const int MaxSuggestions = 8;
    public const int IdMaxLength = 40;
    public const int NameMaxLength = 80;
    public const int SurfaceTypeMaxLength = 50;
    public const int MaxLooks = 20;
    public const double MinRealCm = 10;
    public const double MaxRealCm = 5000;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    /// <summary>Product ids a list of hotspots refers to (suggestions and picks).</summary>
    public static IEnumerable<Guid> ProductsOf(IEnumerable<Hotspot> hotspots) =>
        hotspots.SelectMany(h => h.PickProductId is { } pick ? h.SuggestedProductIds.Append(pick) : h.SuggestedProductIds).Distinct();

    internal static string? Write<T>(IReadOnlyList<T> items) => items.Count == 0 ? null : JsonSerializer.Serialize(items, Json);

    internal static IReadOnlyList<T> Read<T>(string? json) =>
        string.IsNullOrEmpty(json) ? [] : JsonSerializer.Deserialize<List<T>>(json, Json) ?? [];

    /// <summary>Checks and tidies the designer's hotspots (trimmed names, points kept inside the photo).</summary>
    internal static List<Hotspot> Check(IReadOnlyList<Hotspot> hotspots)
    {
        if (hotspots.Count > MaxHotspots)
        {
            throw Invalid($"A room can have at most {MaxHotspots} hotspots.");
        }

        var ids = new HashSet<string>(StringComparer.Ordinal);
        var result = new List<Hotspot>(hotspots.Count);
        foreach (var hotspot in hotspots)
        {
            var id = EngagementErrors.Required(hotspot.Id, IdMaxLength, "Hotspot id");
            if (!ids.Add(id))
            {
                throw Invalid("Each hotspot needs its own id.");
            }

            var name = EngagementErrors.Required(hotspot.Name, NameMaxLength, "Hotspot name");
            var points = hotspot.Points ?? [];
            if (points.Count is < MinPoints or > MaxPoints)
            {
                throw Invalid($"Outline \"{name}\" with {MinPoints} to {MaxPoints} corners.");
            }

            if (points.Any(p => !double.IsFinite(p.X) || !double.IsFinite(p.Y) || p.X < 0 || p.X > 1 || p.Y < 0 || p.Y > 1))
            {
                throw Invalid($"Keep the outline of \"{name}\" inside the photo.");
            }

            var suggested = (hotspot.SuggestedProductIds ?? []).Where(g => g != Guid.Empty).Distinct().ToList();
            if (suggested.Count > MaxSuggestions)
            {
                throw Invalid($"Suggest at most {MaxSuggestions} designs for \"{name}\".");
            }

            var plane = CheckPlane(hotspot.Plane, name);
            result.Add(new Hotspot(id, name, points.Select(p => new HotspotPoint(Math.Round(p.X, 5), Math.Round(p.Y, 5))).ToList(), suggested,
                hotspot.PickProductId is { } pick && pick != Guid.Empty ? pick : null,
                EngagementErrors.Optional(hotspot.SurfaceType, SurfaceTypeMaxLength, "Surface type"),
                plane,
                plane is null ? null : CheckCm(hotspot.RealWidthCm, "width", name),
                plane is null ? null : CheckCm(hotspot.RealHeightCm, "height", name),
                plane is null ? null : CheckCm(hotspot.TextureWidthCm, "design width", name),
                plane is null || hotspot.TextureRotation is null ? null : CheckRotation(hotspot.TextureRotation.Value, name),
                CheckHoles(hotspot.Holes, name)));
        }

        return result;
    }

    private static List<HotspotPoint>? CheckPlane(IReadOnlyList<HotspotPoint>? plane, string name)
    {
        if (plane is null || plane.Count == 0)
        {
            return null;
        }

        if (plane.Count != 4 || plane.Any(p => !double.IsFinite(p.X) || !double.IsFinite(p.Y) || p.X < 0 || p.X > 1 || p.Y < 0 || p.Y > 1))
        {
            throw Invalid($"Mark the four corners of \"{name}\" inside the photo.");
        }

        // Four corners in order, turning the same way at every corner: a real flat surface, not a bow-tie or a dent.
        var sign = 0;
        for (var i = 0; i < 4; i++)
        {
            var a = plane[i];
            var b = plane[(i + 1) % 4];
            var c = plane[(i + 2) % 4];
            var cross = ((b.X - a.X) * (c.Y - b.Y)) - ((b.Y - a.Y) * (c.X - b.X));
            if (Math.Abs(cross) < 1e-9 || (sign != 0 && Math.Sign(cross) != sign))
            {
                throw Invalid($"The four corners of \"{name}\" must form a flat four-sided shape.");
            }

            sign = Math.Sign(cross);
        }

        return plane.Select(p => new HotspotPoint(Math.Round(p.X, 5), Math.Round(p.Y, 5))).ToList();
    }

    private static List<IReadOnlyList<HotspotPoint>>? CheckHoles(IReadOnlyList<IReadOnlyList<HotspotPoint>>? holes, string name)
    {
        if (holes is null || holes.Count == 0)
        {
            return null;
        }

        if (holes.Count > MaxHoles)
        {
            throw Invalid($"\"{name}\" can have at most {MaxHoles} excluded areas.");
        }

        var result = new List<IReadOnlyList<HotspotPoint>>(holes.Count);
        foreach (var hole in holes)
        {
            if (hole is null || hole.Count is < MinPoints or > MaxPoints)
            {
                throw Invalid($"An excluded area of \"{name}\" needs {MinPoints} to {MaxPoints} corners.");
            }

            if (hole.Any(p => !double.IsFinite(p.X) || !double.IsFinite(p.Y) || p.X < 0 || p.X > 1 || p.Y < 0 || p.Y > 1))
            {
                throw Invalid($"Keep the excluded areas of \"{name}\" inside the photo.");
            }

            result.Add(hole.Select(p => new HotspotPoint(Math.Round(p.X, 5), Math.Round(p.Y, 5))).ToList());
        }

        return result;
    }

    private static double? CheckCm(double? value, string what, string name)
    {
        if (value is null)
        {
            return null;
        }

        if (!double.IsFinite(value.Value) || value.Value < MinRealCm || value.Value > MaxRealCm)
        {
            throw Invalid($"The {what} of \"{name}\" must be between {MinRealCm:0} and {MaxRealCm:0} cm.");
        }

        return Math.Round(value.Value, 1);
    }

    private static int CheckRotation(int degrees, string name) =>
        degrees is 0 or 90 or 180 or 270 ? degrees : throw Invalid($"The design turn of \"{name}\" must be 0, 90, 180 or 270 degrees.");

    /// <summary>Checks the customer's looks against the room's hotspots.</summary>
    internal static List<DesignLook> Check(IReadOnlyList<DesignLook> looks, IReadOnlyList<Hotspot> hotspots, DateTimeOffset now)
    {
        if (looks.Count > MaxLooks)
        {
            throw Invalid($"Save at most {MaxLooks} versions of a room.");
        }

        var known = hotspots.Select(h => h.Id).ToHashSet(StringComparer.Ordinal);
        var ids = new HashSet<string>(StringComparer.Ordinal);
        var result = new List<DesignLook>(looks.Count);
        foreach (var look in looks)
        {
            var id = EngagementErrors.Required(look.Id, IdMaxLength, "Version id");
            if (!ids.Add(id))
            {
                throw Invalid("Each saved version needs its own id.");
            }

            var name = EngagementErrors.Required(look.Name, NameMaxLength, "Version name");
            var assignments = (look.Assignments ?? new Dictionary<string, Guid>()).Where(a => a.Value != Guid.Empty).ToDictionary(a => a.Key, a => a.Value, StringComparer.Ordinal);
            if (assignments.Count == 0 || assignments.Keys.Any(k => !known.Contains(k)))
            {
                throw Invalid($"Choose a design for at least one hotspot of the room in \"{name}\".");
            }

            result.Add(new DesignLook(id, name, assignments, look.SavedAtUtc == default ? now : look.SavedAtUtc));
        }

        return result;
    }

    private static DomainException Invalid(string message) => new(message, EngagementErrors.InvalidScene);
}
