using System.Collections.Concurrent;
using System.Net;
using System.Reflection;
using System.Text.RegularExpressions;
using Dekovino.Notifications.Domain;
using Microsoft.Extensions.Options;

namespace Dekovino.Notifications.Application.Delivery;

/// <summary>
/// How the HTML emails look and where their button goes (<c>Notifications:Email</c>): the logo
/// and the address of each portal. A portal without an address gets no button.
/// </summary>
public sealed class EmailAppearanceOptions
{
    public const string SectionName = "Notifications:Email";

    /// <summary>Full address of the logo picture (e.g. https://staging.dekovino.com/assets/logo.png).</summary>
    public string? LogoUrl { get; set; }

    /// <summary>The Super Admin portal; the button of emails to Admin.</summary>
    public string? AdminUrl { get; set; }

    /// <summary>The client portal; the button of emails to clients.</summary>
    public string? ClientUrl { get; set; }

    /// <summary>The designer portal; the button of emails to designers.</summary>
    public string? DesignerUrl { get; set; }

    /// <summary>The customer storefront; the button of emails to customers.</summary>
    public string? CustomerUrl { get; set; }

    /// <summary>The button's address for an email to <paramref name="recipient"/>; empty when none is configured (a dealer has no email portal).</summary>
    public string ActionUrlFor(RecipientKind recipient) => EmailHtml.SafeUrl(recipient switch
    {
        RecipientKind.Admin => AdminUrl,
        RecipientKind.Client => ClientUrl,
        RecipientKind.Designer => DesignerUrl,
        RecipientKind.Customer => CustomerUrl,
        _ => null,
    });
}

/// <summary>What one HTML email says. Everything is plain text; it is escaped when put into the page.</summary>
public sealed record EmailParts(string Label, string Subject, string Recipient, string Note, string ActionUrl);

/// <summary>
/// Fills the HTML email of a request kind (embedded in this assembly, <c>EmailTemplates/&lt;name&gt;.html</c>).
/// Values typed by people are HTML-escaped; the note box and the button are left out when empty, and the logo picture is replaced by the word DEKOVINO when no logo address is set.
/// </summary>
public sealed partial class EmailHtml
{
    /// <summary>A delivery whose template name starts with this is sent as that HTML email.</summary>
    public const string Prefix = "html:";

    private static readonly Assembly Home = typeof(EmailHtml).Assembly;
    private readonly ConcurrentDictionary<string, string?> _templates = new(StringComparer.OrdinalIgnoreCase);
    private readonly EmailAppearanceOptions _options;

    public EmailHtml(IOptions<EmailAppearanceOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _options = options.Value;
    }

    public EmailAppearanceOptions Appearance => _options;

    public bool Exists(string name) => Load(name) is not null;

    /// <summary>The finished email, or null when there is no such template.</summary>
    public string? Render(string name, EmailParts parts)
    {
        ArgumentNullException.ThrowIfNull(parts);
        var template = Load(name);
        if (template is null)
        {
            return null;
        }

        var action = SafeUrl(parts.ActionUrl);
        var logo = SafeUrl(_options.LogoUrl);
        var page = Block("note", template, !string.IsNullOrWhiteSpace(parts.Note));
        page = Block("action", page, action.Length > 0);
        page = Block("logo", page, logo.Length > 0); // the picture; without an address the word DEKOVINO stands in
        page = Block("nologo", page, logo.Length == 0);
        return PlaceholderRegex().Replace(page, match => match.Groups[1].Value switch
        {
            "label" => Encode(parts.Label),
            "subject" => Encode(parts.Subject),
            "recipient" => Encode(parts.Recipient),
            "note" => Encode(parts.Note),
            "actionUrl" => Encode(action),
            "logoUrl" => Encode(logo),
            _ => match.Value,
        });
    }

    /// <summary>Only web addresses go into a link or picture (never <c>javascript:</c> and the like); anything else becomes empty.</summary>
    public static string SafeUrl(string? url) =>
        Uri.TryCreate(url?.Trim(), UriKind.Absolute, out var uri) && (uri.Scheme == Uri.UriSchemeHttps || uri.Scheme == Uri.UriSchemeHttp) ? uri.AbsoluteUri : string.Empty;

    private static string Encode(string value) => WebUtility.HtmlEncode(value ?? string.Empty);

    /// <summary>Keeps the part between the <c>&lt;!--name--&gt;</c> markers, or drops it all.</summary>
    private static string Block(string name, string page, bool keep) => keep
        ? page.Replace($"<!--{name}-->", string.Empty, StringComparison.Ordinal).Replace($"<!--/{name}-->", string.Empty, StringComparison.Ordinal)
        : Regex.Replace(page, $"<!--{name}-->.*?<!--/{name}-->", string.Empty, RegexOptions.Singleline, TimeSpan.FromSeconds(2));

    private string? Load(string name) => _templates.GetOrAdd(name, key =>
    {
        var resource = Array.Find(Home.GetManifestResourceNames(), r => r.EndsWith($".EmailTemplates.{key}.html", StringComparison.OrdinalIgnoreCase));
        if (resource is null)
        {
            return null;
        }

        using var stream = Home.GetManifestResourceStream(resource);
        if (stream is null)
        {
            return null;
        }

        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    });

    [GeneratedRegex(@"\{(label|subject|recipient|note|actionUrl|logoUrl)\}")]
    private static partial Regex PlaceholderRegex();
}
