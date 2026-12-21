using System.Net;

namespace Dekovino.Access.Api.Endpoints;

/// <summary>The "forgot password" email: a whole HTML document, so mail apps show a button and a plain-text copy is made from it.</summary>
internal static class PasswordResetEmail
{
    public const string Subject = "Reset your Dekovino password";

    public static string Body(string link, int minutes)
    {
        var href = WebUtility.HtmlEncode(link);
        return $"""
            <!DOCTYPE html>
            <html><body style="margin:0;padding:24px;background:#edede6;font-family:Arial,Helvetica,sans-serif;color:#1b1d1a">
            <div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px 24px;line-height:1.55;font-size:15px">
            <p style="margin:0 0 12px;font-weight:bold;font-size:18px;color:#1a6b4a">Dekovino</p>
            <p>Hello,</p>
            <p>We received a request to reset the password for your Dekovino account.</p>
            <p style="margin:24px 0"><a href="{href}" style="background:#1a6b4a;color:#ffffff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">Choose a new password</a></p>
            <p style="color:#555555;font-size:13px">This link works once and expires in {minutes} minutes. If you did not ask for this, ignore this email: your password stays the same.</p>
            </div></body></html>
            """;
    }
}
