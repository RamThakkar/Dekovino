# Dekovino message templates (final wording)

| File / folder | What it is |
|---|---|
| `Dekovino-Message-Templates-Final.xlsx` | The sheet from the client, filled in: final email subjects and bodies, WhatsApp texts for Meta approval, SMS texts for DLT. Start with the "How to use these" sheet. |
| `email/` | The 14 HTML emails (copies of the ones built into the server) with placeholders (`{recipient}`, `{subject}`, `{note}`, `{actionUrl}`, `{logoUrl}`; the header is the logo picture, or the text DEKOVINO if no logo address is set). These are what the server should send. |
| `preview/` | The same 14 emails with sample values filled in (they show `logo.png` from this folder). Open in a browser to review. |

## How the emails are sent now (implemented)

- The 14 emails are built into the server (`src/Backend/Modules/Notifications/Dekovino.Notifications.Application/Delivery/EmailTemplates/`, one file per request kind). If you change the wording, change the file there; the copies in `email/` here are for review.
- Each request kind in `Notifications:RequestKinds` names its email in `Email.Html` (the file name) and keeps its plain-text `Body` as a fallback.
- The email goes to the right person because each kind has one recipient (Admin, Client, Designer or Customer) and the contact is looked up for that person only. A dealer never gets these emails.
- Values typed by people (`{recipient}`, `{subject}`, `{note}`) are escaped. The note box and the button are left out when empty.
- Links: set `Notifications:Email` (`LogoUrl`, `AdminUrl`, `ClientUrl`, `DesignerUrl`, `CustomerUrl`). The starter server sets them from `SITE_HOST` in `deploy/starter/docker-compose.yml`.
- SMTP and SES send the page as HTML with a plain-text alternative.
- WhatsApp and SMS: only the wording changes, after Meta and DLT approve the texts. Not part of this change.
