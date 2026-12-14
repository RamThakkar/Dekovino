using System.Text;

namespace Dekovino.BuildingBlocks.Messaging.Providers;

/// <summary>
/// Builds the raw MIME of an email with one attachment (SES's simple mode has no attachments):
/// multipart/mixed holding the text (or the HTML with its plain-text alternative) and the file.
/// </summary>
internal static class RawEmail
{
    public static byte[] Build(string from, OutgoingMessage message, MessageAttachment file)
    {
        var mixed = "=_mixed_" + Guid.NewGuid().ToString("N");
        var alternative = "=_alt_" + Guid.NewGuid().ToString("N");
        var html = EmailBody.IsHtml(message.Body);
        var text = new StringBuilder();
        text.Append("From: ").Append(from).Append("\r\n");
        text.Append("To: ").Append(message.To).Append("\r\n");
        text.Append("Subject: =?UTF-8?B?").Append(Convert.ToBase64String(Encoding.UTF8.GetBytes(message.Subject ?? string.Empty))).Append("?=\r\n");
        text.Append("MIME-Version: 1.0\r\n");
        text.Append("Content-Type: multipart/mixed; boundary=\"").Append(mixed).Append("\"\r\n\r\n");
        text.Append("--").Append(mixed).Append("\r\n");
        if (html)
        {
            text.Append("Content-Type: multipart/alternative; boundary=\"").Append(alternative).Append("\"\r\n\r\n");
            Part(text, alternative, "text/plain", EmailBody.ToPlainText(message.Body));
            Part(text, alternative, "text/html", message.Body);
            text.Append("--").Append(alternative).Append("--\r\n");
        }
        else
        {
            text.Append("Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n");
            text.Append(Wrap(Encoding.UTF8.GetBytes(message.Body))).Append("\r\n");
        }

        var name = file.FileName.Replace("\"", string.Empty, StringComparison.Ordinal);
        text.Append("--").Append(mixed).Append("\r\n");
        text.Append("Content-Type: ").Append(file.ContentType).Append("; name=\"").Append(name).Append("\"\r\n");
        text.Append("Content-Disposition: attachment; filename=\"").Append(name).Append("\"\r\n");
        text.Append("Content-Transfer-Encoding: base64\r\n\r\n");
        text.Append(Wrap(file.Content)).Append("\r\n");
        text.Append("--").Append(mixed).Append("--\r\n");
        return Encoding.UTF8.GetBytes(text.ToString());
    }

    private static void Part(StringBuilder text, string boundary, string type, string body)
    {
        text.Append("--").Append(boundary).Append("\r\n");
        text.Append("Content-Type: ").Append(type).Append("; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n");
        text.Append(Wrap(Encoding.UTF8.GetBytes(body))).Append("\r\n");
    }

    /// <summary>Base64 in lines of 76 characters, as mail requires.</summary>
    private static string Wrap(byte[] bytes)
    {
        var base64 = Convert.ToBase64String(bytes);
        var lines = new StringBuilder(base64.Length + (base64.Length / 76 * 2) + 2);
        for (var i = 0; i < base64.Length; i += 76)
        {
            lines.Append(base64, i, Math.Min(76, base64.Length - i)).Append("\r\n");
        }

        return lines.ToString().TrimEnd('\r', '\n');
    }
}
