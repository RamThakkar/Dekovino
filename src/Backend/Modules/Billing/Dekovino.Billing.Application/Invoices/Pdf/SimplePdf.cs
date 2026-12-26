using System.Globalization;
using System.Text;

namespace Dekovino.Billing.Application.Invoices.Pdf;

internal enum TextAlign
{
    Left,
    Right,
    Center,
}

/// <summary>
/// One A4 page drawn with the PDF standard fonts (Helvetica and Helvetica-Bold). These fonts
/// are built into every PDF reader, so nothing is embedded and no font files or native
/// libraries are needed (the API runs in a container without any). Positions are in points
/// from the top-left corner. Text is limited to printable ASCII: other characters are
/// replaced (₹ becomes "Rs.").
/// </summary>
internal sealed class PdfPage
{
    public const float Width = 595.28f;
    public const float Height = 841.89f;

    // Advance widths (1/1000 em) of characters 32-126, from the fonts' Adobe metrics.
    private static readonly short[] RegularWidths =
    [
        278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
        278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667,
        611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833,
        556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
    ];

    private static readonly short[] BoldWidths =
    [
        278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
        333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667,
        611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889,
        611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
    ];

    private readonly StringBuilder _content = new();

    internal string Content => _content.ToString();

    /// <summary>Text with its baseline at <paramref name="y"/>; <paramref name="gray"/>: 0 black … 1 white.</summary>
    public void Text(float x, float y, string text, float size, bool bold = false, TextAlign align = TextAlign.Left, float gray = 0)
    {
        var clean = Clean(text);
        if (clean.Length == 0)
        {
            return;
        }

        var width = Measure(clean, size, bold);
        var left = align switch
        {
            TextAlign.Right => x - width,
            TextAlign.Center => x - (width / 2),
            _ => x,
        };
        _content.Append(CultureInfo.InvariantCulture, $"BT /{(bold ? "F2" : "F1")} {N(size)} Tf {N(gray)} g {N(left)} {N(Height - y)} Td (");
        foreach (var c in clean)
        {
            if (c is '(' or ')' or '\\')
            {
                _content.Append('\\');
            }

            _content.Append(c);
        }

        _content.Append(") Tj ET\n");
    }

    /// <summary>The Dekovino logo with its top-left corner at (<paramref name="x"/>, <paramref name="y"/>); nothing is drawn if the picture is missing.</summary>
    public void Logo(float x, float y, float height)
    {
        if (PdfLogo.Load() is not { } image)
        {
            return;
        }

        var width = height * image.Width / image.Height;
        _content.Append(CultureInfo.InvariantCulture, $"q {N(width)} 0 0 {N(height)} {N(x)} {N(Height - y - height)} cm /Im1 Do Q\n");
    }

    public void Line(float x1, float y1, float x2, float y2, float width = 0.5f, float gray = 0.75f) =>
        _content.Append(CultureInfo.InvariantCulture, $"{N(width)} w {N(gray)} G {N(x1)} {N(Height - y1)} m {N(x2)} {N(Height - y2)} l S\n");

    /// <summary>A filled rectangle with its top-left corner at (<paramref name="x"/>, <paramref name="y"/>).</summary>
    public void Fill(float x, float y, float width, float height, float gray) =>
        _content.Append(CultureInfo.InvariantCulture, $"{N(gray)} g {N(x)} {N(Height - y - height)} {N(width)} {N(height)} re f\n");

    public static float Measure(string text, float size, bool bold = false)
    {
        var widths = bold ? BoldWidths : RegularWidths;
        var total = 0;
        foreach (var c in Clean(text))
        {
            total += widths[c - 32];
        }

        return total * size / 1000f;
    }

    /// <summary>Splits text into lines no wider than <paramref name="width"/> (long words are cut).</summary>
    public static IReadOnlyList<string> Wrap(string? text, float width, float size, bool bold = false)
    {
        var lines = new List<string>();
        foreach (var paragraph in (text ?? string.Empty).Replace("\r", string.Empty, StringComparison.Ordinal).Split('\n'))
        {
            var line = new StringBuilder();
            foreach (var word in Clean(paragraph).Split(' ', StringSplitOptions.RemoveEmptyEntries))
            {
                var candidate = line.Length == 0 ? word : $"{line} {word}";
                if (Measure(candidate, size, bold) <= width)
                {
                    line.Clear().Append(candidate);
                    continue;
                }

                if (line.Length > 0)
                {
                    lines.Add(line.ToString());
                    line.Clear();
                }

                var rest = word;
                while (Measure(rest, size, bold) > width && rest.Length > 1)
                {
                    var cut = rest.Length - 1;
                    while (cut > 1 && Measure(rest[..cut], size, bold) > width)
                    {
                        cut--;
                    }

                    lines.Add(rest[..cut]);
                    rest = rest[cut..];
                }

                line.Append(rest);
            }

            if (line.Length > 0)
            {
                lines.Add(line.ToString());
            }
        }

        return lines;
    }

    /// <summary>Printable ASCII only (the standard fonts' common characters).</summary>
    internal static string Clean(string? text)
    {
        if (string.IsNullOrEmpty(text))
        {
            return string.Empty;
        }

        var result = new StringBuilder(text.Length);
        foreach (var c in text.Normalize(NormalizationForm.FormD))
        {
            switch (c)
            {
                case >= ' ' and <= '~':
                    result.Append(c);
                    break;
                case '\u20B9':
                    result.Append("Rs.");
                    break;
                case '\u2013' or '\u2014' or '\u2212':
                    result.Append('-');
                    break;
                case '\u2018' or '\u2019':
                    result.Append('\'');
                    break;
                case '\u201C' or '\u201D':
                    result.Append('"');
                    break;
                case '\u00B7' or '\u2022':
                    result.Append('-');
                    break;
                case '\t' or '\u00A0':
                    result.Append(' ');
                    break;
                default:
                    // Accents (split off by FormD) are dropped; anything else can't be shown.
                    if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
                    {
                        result.Append('?');
                    }

                    break;
            }
        }

        return result.ToString();
    }

    private static string N(float value) => Math.Round(value, 2).ToString("0.##", CultureInfo.InvariantCulture);
}

/// <summary>The logo as a PDF picture: the PNG's own compressed pixels (8-bit RGB, not interlaced), copied as they are.</summary>
internal sealed record PdfImage(int Width, int Height, byte[] Data);

internal static class PdfLogo
{
    private static readonly Lazy<PdfImage?> Picture = new(Read);

    public static PdfImage? Load() => Picture.Value;

    private static PdfImage? Read()
    {
        try
        {
            var assembly = typeof(PdfLogo).Assembly;
            var name = Array.Find(assembly.GetManifestResourceNames(), n => n.EndsWith(".Invoices.Pdf.logo.png", StringComparison.OrdinalIgnoreCase));
            if (name is null)
            {
                return null;
            }

            using var stream = assembly.GetManifestResourceStream(name);
            if (stream is null)
            {
                return null;
            }

            using var memory = new MemoryStream();
            stream.CopyTo(memory);
            var png = memory.ToArray();
            if (png.Length < 33 || png[1] != (byte)'P' || png[2] != (byte)'N' || png[3] != (byte)'G')
            {
                return null;
            }

            int width = 0, height = 0;
            var valid = false;
            using var pixels = new MemoryStream();
            for (var position = 8; position + 8 <= png.Length;)
            {
                var length = (png[position] << 24) | (png[position + 1] << 16) | (png[position + 2] << 8) | png[position + 3];
                var type = Encoding.ASCII.GetString(png, position + 4, 4);
                var data = position + 8;
                if (length < 0 || data + length > png.Length)
                {
                    return null;
                }

                if (type == "IHDR")
                {
                    width = (png[data] << 24) | (png[data + 1] << 16) | (png[data + 2] << 8) | png[data + 3];
                    height = (png[data + 4] << 24) | (png[data + 5] << 16) | (png[data + 6] << 8) | png[data + 7];
                    // 8 bits per channel, colour type 2 (RGB, no transparency), no interlacing.
                    valid = png[data + 8] == 8 && png[data + 9] == 2 && png[data + 12] == 0;
                }
                else if (type == "IDAT")
                {
                    pixels.Write(png, data, length);
                }
                else if (type == "IEND")
                {
                    break;
                }

                position = data + length + 4;
            }

            return valid && width > 0 && height > 0 && pixels.Length > 0 ? new PdfImage(width, height, pixels.ToArray()) : null;
        }
        catch (Exception ex) when (ex is IOException or InvalidOperationException or ArgumentException)
        {
            return null; // an invoice is never held back by its picture
        }
    }
}

/// <summary>Writes pages into a PDF 1.4 file (text uncompressed: an invoice is a few kilobytes; the logo keeps the PNG's compression).</summary>
internal static class PdfFile
{
    public static byte[] Write(IReadOnlyList<PdfPage> pages, string title)
    {
        ArgumentNullException.ThrowIfNull(pages);
        var logo = PdfLogo.Load();
        var objects = new List<byte[]>
        {
            Ascii("<< /Type /Catalog /Pages 2 0 R >>"),
            Array.Empty<byte>(), // the page tree, filled in below
            Ascii("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"),
            Ascii("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"),
            Ascii($"<< /Title ({Escape(title)}) /Producer (Dekovino) >>"),
        };
        var resources = "/Font << /F1 3 0 R /F2 4 0 R >>";
        if (logo is not null)
        {
            var header = Ascii(string.Create(CultureInfo.InvariantCulture,
                $"<< /Type /XObject /Subtype /Image /Width {logo.Width} /Height {logo.Height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 3 /BitsPerComponent 8 /Columns {logo.Width} >> /Length {logo.Data.Length} >>\nstream\n"));
            objects.Add([.. header, .. logo.Data, .. Ascii("\nendstream")]);
            resources += $" /XObject << /Im1 {objects.Count} 0 R >>";
        }

        var kids = new List<string>();
        foreach (var page in pages)
        {
            var content = page.Content;
            objects.Add(Ascii(string.Create(CultureInfo.InvariantCulture, $"<< /Length {Encoding.ASCII.GetByteCount(content)} >>\nstream\n{content}endstream")));
            var contentId = objects.Count;
            objects.Add(Ascii(string.Create(CultureInfo.InvariantCulture,
                $"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {PdfPage.Width:0.##} {PdfPage.Height:0.##}] /Resources << {resources} >> /Contents {contentId} 0 R >>")));
            kids.Add(string.Create(CultureInfo.InvariantCulture, $"{objects.Count} 0 R"));
        }

        objects[1] = Ascii(string.Create(CultureInfo.InvariantCulture, $"<< /Type /Pages /Kids [{string.Join(' ', kids)}] /Count {kids.Count} >>"));

        using var output = new MemoryStream();
        Write(output, "%PDF-1.4\n");
        var offsets = new List<long>();
        for (var i = 0; i < objects.Count; i++)
        {
            offsets.Add(output.Position);
            Write(output, string.Create(CultureInfo.InvariantCulture, $"{i + 1} 0 obj\n"));
            output.Write(objects[i]);
            Write(output, "\nendobj\n");
        }

        var xref = output.Position;
        Write(output, string.Create(CultureInfo.InvariantCulture, $"xref\n0 {objects.Count + 1}\n0000000000 65535 f \n"));
        foreach (var offset in offsets)
        {
            Write(output, string.Create(CultureInfo.InvariantCulture, $"{offset:D10} 00000 n \n"));
        }

        Write(output, string.Create(CultureInfo.InvariantCulture, $"trailer\n<< /Size {objects.Count + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n{xref}\n%%EOF\n"));
        return output.ToArray();
    }

    private static byte[] Ascii(string text) => Encoding.ASCII.GetBytes(text);

    private static void Write(MemoryStream stream, string text) => stream.Write(Encoding.ASCII.GetBytes(text));

    private static string Escape(string text) =>
        PdfPage.Clean(text).Replace("\\", "\\\\", StringComparison.Ordinal).Replace("(", "\\(", StringComparison.Ordinal)
            .Replace(")", "\\)", StringComparison.Ordinal);
}
