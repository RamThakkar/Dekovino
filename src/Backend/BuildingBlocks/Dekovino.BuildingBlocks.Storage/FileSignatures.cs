namespace Dekovino.BuildingBlocks.Storage;

/// <summary>
/// Checks a file's first bytes against the signature of its declared type, so a
/// renamed executable or HTML page can't be stored as an image or PDF. Only types
/// listed here can appear in an upload policy (checked at startup).
/// </summary>
public static class FileSignatures
{
    /// <summary>Bytes needed to recognise every supported type.</summary>
    public const int HeaderLength = 16;

    private static readonly Dictionary<string, Func<ReadOnlyMemory<byte>, bool>> Matchers =
        new(StringComparer.OrdinalIgnoreCase)
        {
            ["image/jpeg"] = h => StartsWith(h, 0, [0xFF, 0xD8, 0xFF]),
            ["image/png"] = h => StartsWith(h, 0, [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
            ["image/webp"] = h => StartsWith(h, 0, "RIFF"u8.ToArray()) && StartsWith(h, 8, "WEBP"u8.ToArray()),
            ["application/pdf"] = h => StartsWith(h, 0, "%PDF-"u8.ToArray()),
        };

    public static bool IsSupported(string contentType) => Matchers.ContainsKey(contentType);

    public static bool Matches(string contentType, ReadOnlyMemory<byte> header) =>
        Matchers.TryGetValue(contentType, out var matcher) && matcher(header);

    private static bool StartsWith(ReadOnlyMemory<byte> header, int offset, byte[] expected) =>
        header.Length >= offset + expected.Length
        && header.Span.Slice(offset, expected.Length).SequenceEqual(expected);
}
