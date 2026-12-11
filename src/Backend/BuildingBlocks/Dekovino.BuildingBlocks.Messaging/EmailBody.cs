using System.Net;
using System.Text.RegularExpressions;

namespace Dekovino.BuildingBlocks.Messaging;

/// <summary>
/// An email body is HTML when it is a whole HTML document (it starts with a doctype or the html tag);
/// the senders then send it as HTML with a plain-text alternative made from it.
/// </summary>
public static partial class EmailBody
{
    public static bool IsHtml(string? body)
    {
        var start = (body ?? string.Empty).AsSpan().TrimStart();
        return start.StartsWith("<!DOCTYPE html", StringComparison.OrdinalIgnoreCase) || start.StartsWith("<html", StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>The plain-text version of an HTML email, for mail apps that don't show HTML: text only, a link's address after its words.</summary>
    public static string ToPlainText(string html)
    {
        ArgumentNullException.ThrowIfNull(html);
        var text = HeadRegex().Replace(html, string.Empty);
        text = HiddenRegex().Replace(text, string.Empty);
        text = LinkRegex().Replace(text, match => $"{StripTags(match.Groups[2].Value)}: {WebUtility.HtmlDecode(match.Groups[1].Value)}");
        text = BreakRegex().Replace(text, "\n");
        text = StripTags(text);
        text = WebUtility.HtmlDecode(text);
        text = SpacesRegex().Replace(text, " ");
        text = BlankLinesRegex().Replace(text, "\n\n");
        return string.Join('\n', text.Split('\n').Select(line => line.Trim())).Trim();
    }

    private static string StripTags(string value) => TagRegex().Replace(value, string.Empty);

    [GeneratedRegex("<head.*?</head>", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex HeadRegex();

    [GeneratedRegex("<div style=\"display:none.*?</div>", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex HiddenRegex();

    [GeneratedRegex("<a [^>]*?href=\"([^\"]*)\"[^>]*>(.*?)</a>", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex LinkRegex();

    [GeneratedRegex("<br\\s*/?>|</p>|</tr>|</h[1-6]>|</div>", RegexOptions.IgnoreCase)]
    private static partial Regex BreakRegex();

    [GeneratedRegex("<[^>]+>", RegexOptions.Singleline)]
    private static partial Regex TagRegex();

    [GeneratedRegex("[ \\t\\r]+")]
    private static partial Regex SpacesRegex();

    [GeneratedRegex("\\n{3,}")]
    private static partial Regex BlankLinesRegex();
}
