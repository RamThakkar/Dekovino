using System.Text.RegularExpressions;

namespace Dekovino.BuildingBlocks.Storage;

/// <summary>
/// Builds safe, collision-resistant object keys. Client-supplied names never
/// become part of a key except a sanitised extension, so callers can't overwrite
/// each other's files or escape their prefix.
/// </summary>
public static partial class ObjectKey
{
    /// <summary><c>seg1/seg2/.../&lt;guid&gt;.ext</c> from sanitised segments and the file's extension.</summary>
    public static string Create(string fileName, params string?[] segments)
    {
        ArgumentNullException.ThrowIfNull(segments);

        var parts = new List<string>();
        foreach (var segment in segments)
        {
            AddSanitized(parts, segment);
        }

        parts.Add(Guid.CreateVersion7().ToString("n") + Extension(fileName));
        return string.Join('/', parts);
    }

    /// <summary>The prefix (with trailing slash) that <see cref="Create"/> would put before the file name.</summary>
    public static string Prefix(params string?[] segments)
    {
        ArgumentNullException.ThrowIfNull(segments);

        var parts = new List<string>();
        foreach (var segment in segments)
        {
            AddSanitized(parts, segment);
        }

        return string.Join('/', parts) + "/";
    }

    /// <summary>Lower-case extension with dot (".jpg"), or empty when missing or unsafe.</summary>
    public static string Extension(string? fileName)
    {
        var extension = Path.GetExtension(fileName ?? string.Empty);
        return SafeExtension().IsMatch(extension) ? extension.ToLowerInvariant() : string.Empty;
    }

    /// <summary>File name reduced to safe characters, for display and Content-Disposition.</summary>
    public static string SafeFileName(string? fileName)
    {
        var name = Path.GetFileName(fileName ?? string.Empty);
        var cleaned = UnsafeChars().Replace(name, "_").Trim('_', '.');
        return cleaned.Length switch
        {
            0 => "file",
            > 200 => cleaned[^200..],
            _ => cleaned,
        };
    }

    private static void AddSanitized(List<string> parts, string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return;
        }

        foreach (var part in raw.Split('/', StringSplitOptions.RemoveEmptyEntries))
        {
            var cleaned = UnsafeChars().Replace(part, "-").Trim('-', '.');
            if (cleaned.Length > 0)
            {
                parts.Add(cleaned); // "." and ".." are trimmed to empty and dropped
            }
        }
    }

    [GeneratedRegex("[^A-Za-z0-9._-]", RegexOptions.CultureInvariant)]
    private static partial Regex UnsafeChars();

    [GeneratedRegex(@"^\.[A-Za-z0-9]{1,10}$", RegexOptions.CultureInvariant)]
    private static partial Regex SafeExtension();
}
