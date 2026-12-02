using System.Text;
using System.Text.RegularExpressions;

namespace Dekovino.BuildingBlocks.Storage;

/// <summary>
/// Builds safe, collision-resistant object keys. Prevents path traversal and
/// control characters, keeps a sanitized extension, and prefixes a sortable GUID
/// so client-supplied names can never clobber each other or escape their prefix.
/// </summary>
public static partial class ObjectKey
{
    public static string Create(string basePrefix, string? keyPrefix, string fileName)
    {
        var extension = SanitizeExtension(Path.GetExtension(fileName));
        var unique = Guid.CreateVersion7().ToString("n");

        var segments = new List<string>();
        AddSanitizedSegment(segments, basePrefix);
        AddSanitizedSegment(segments, keyPrefix);
        segments.Add($"{unique}{extension}");

        return string.Join('/', segments);
    }

    private static void AddSanitizedSegment(List<string> segments, string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return;
        }

        foreach (var part in raw.Split('/', StringSplitOptions.RemoveEmptyEntries))
        {
            var cleaned = UnsafeChars().Replace(part, "-").Trim('-', '.');
            if (cleaned is ".." or "." or "")
            {
                continue; // never allow traversal segments
            }
            segments.Add(cleaned);
        }
    }

    private static string SanitizeExtension(string extension)
    {
        if (string.IsNullOrWhiteSpace(extension) || extension.Length > 12)
        {
            return string.Empty;
        }
        var ext = extension.StartsWith('.') ? extension : $".{extension}";
        return SafeExtension().IsMatch(ext) ? ext.ToLowerInvariant() : string.Empty;
    }

    [GeneratedRegex("[^A-Za-z0-9._-]", RegexOptions.CultureInvariant)]
    private static partial Regex UnsafeChars();

    [GeneratedRegex(@"^\.[A-Za-z0-9]{1,10}$", RegexOptions.CultureInvariant)]
    private static partial Regex SafeExtension();
}
