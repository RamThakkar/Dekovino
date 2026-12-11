# Turn on real emails (staging)

Until this is done the apps still show their notices (bell and pop-ups), but **no email leaves the server**: the
sending switch is off and the mail account is not set. Order emails to customers, clients, dealers and designers
all go out through one Gmail account.

SMS and WhatsApp stay off (set to `Log`) until DLT and Meta approve their wording.

## What you need
- A Gmail account that sends the mail (for example `dekovino.noreply@gmail.com`) with **2-step verification on**.
- An **app password** for it: Google Account > Security > 2-Step Verification > App passwords > create one named
  "Dekovino". Google shows 16 letters once. Do not type it in chat or in any file in the repository.

## Steps (the person who deploys)
1. **Settings file.** Open the `TFVARS` secret in GitHub (Settings > Secrets and variables > Actions) and make sure:
   - `notifications_delivery_enabled = true` is in it, and
   - inside `app_settings` these are set:
     ```
     email_provider      = "Smtp"
     email_from_address  = "<the Gmail address>"
     email_from_name     = "Dekovino"
     sms_provider        = "Log"
     whatsapp_provider   = "Log"
     admin_contact_email = "<the address that should get the admin's mails>"
     ```
2. **Password.** Put the Gmail address and the app password into the AWS secret `dekovino-starter/providers`
   (keys `SmtpUserName` and `SmtpPassword`) with `scripts/aws/set-provider-secrets.sh starter <file>` using a file
   copied from `scripts/aws/provider-secrets.example.json` (keep only those two keys; never commit the file),
   or edit the two values in the AWS console (Secrets Manager).
3. **Deploy.** Run the **Deploy starter to AWS** workflow on `main` (leave the reset box empty). The server reads
   the secret on every deploy.

## Check
Place a test order on the storefront with an email address on the customer. The client's and the customer's emails
arrive within a minute. In Admin > Notifications each delivery shows its state (sent, retrying or failed with the reason).

If nothing arrives: look at the delivery state in Admin > Notifications first. "Authentication failed" means the app
password or Gmail address is wrong; "From address" errors mean `email_from_address` is not the Gmail account.
