# Dekovino message templates (final wording)

| File / folder | What it is |
|---|---|
| `Dekovino-Message-Templates-Final.xlsx` | The sheet from the client, filled in: final email subjects and bodies, WhatsApp texts for Meta approval, SMS texts for DLT. Start with the "How to use these" sheet. |
| `email/` | 13 HTML emails with placeholders (`{recipient}`, `{subject}`, `{note}`, `{actionUrl}`, `{logoUrl}`). These are what the server should send. |
| `preview/` | The same 13 emails with sample values filled in. Open in a browser to review. |

## For the developer: what is needed to send the emails

1. `SmtpEmailSender` sends plain text today (`IsBodyHtml = false`). Add an HTML body (keep the plain text as the alternative view) and a per-message HTML template.
2. Two new placeholders: `{actionUrl}` (the button link) and `{logoUrl}` (e.g. `https://<site>/assets/logo.png`).
3. HTML-escape `{recipient}`, `{subject}` and `{note}` before they go into the HTML. They can contain text typed by people.
4. The "note" box is wrapped in a comment (`show this block only when {note} is not empty`): leave it out when the note is empty.
5. WhatsApp and SMS: only the wording changes. The variables and their order are the same as in `appsettings.json` (`Channels.WhatsApp.Parameters`), so it is a settings change after Meta and DLT approve the texts.
6. The emails use tables and inline styles on purpose, so they look right in Gmail, Outlook and phones.
