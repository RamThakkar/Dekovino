# MSG91 go-live: SMS (DLT) and WhatsApp, step by step

The code is ready. What is left is account set-up (DLT, Meta, MSG91) and pasting a few ids into the AWS settings. No password is ever put in Git or in chat: add people as admins in Meta Business Manager instead of sharing a login, and put the MSG91 auth key only into the AWS secret (step 4).

Start with Part A on day one. It is the slowest part (about 3 to 7 working days). Part B can run at the same time.

## Part A. SMS (DLT on the Vodafone Idea portal)

DLT is the Indian register every business SMS must pass through. One registration works for every operator, so registering with Vodafone Idea (Vi) is enough.

1. **Register the company.** On the Vi DLT portal (vilpower.in) register as a **Principal Entity**. Keep ready: company PAN, GST or incorporation certificate, an authorised person's ID, a letter of authority and an address proof. There is a one-time fee (check the amount on the portal). The result is an **Entity ID**.
2. **Register the sender name** (header), six letters, for example `DKVINO`.
3. **Register every SMS text as a template.** Copy the texts from [msg91-templates.md](msg91-templates.md). Write each changing part as `{#var#}`, for example: `Dekovino: order {#var#} confirmed. {#var#} Please complete the payment.` Each approved text gets a **Template ID**. Register the sign-in code text first (see `Customers__Otp__SmsTemplate`).
4. **Link MSG91.** Add MSG91 as the telemarketer / chain in the DLT portal as MSG91's support tells you. Without it messages are blocked.
5. **Add the DLT details in MSG91** (SMS section): Entity ID, sender name and Template IDs. Create **one Flow per template**; the text must match the DLT text, with `##var1##`, `##var2##` in place of `{#var#}`. Note each flow id.

## Part B. WhatsApp (Meta and MSG91)

1. **Verify the business** in Meta Business Manager using the same company documents (2 to 7 days).
2. **Pick a number** that is not used in the normal WhatsApp app. It must be able to receive an SMS or a call for verification.
3. **Connect it in MSG91** (WhatsApp section): choose connect, log in with the client's Facebook business account and select the number. Wait for Meta to approve the display name.
4. **Create the templates** listed in [msg91-templates.md](msg91-templates.md) as **Utility**, language English, with the same names and the same number and order of variables (`{{1}}`, `{{2}}`). Approval usually takes hours to a day.
5. **Copy two values** from MSG91: the connected business number (digits, with `91` in front) and the template **namespace**.

## Part C. Put it into the app (AWS)

1. Save the MSG91 auth key as the secret `Msg91AuthKey`:
   ```bash
   cp scripts/aws/provider-secrets.example.json scripts/aws/provider-secrets.json
   # edit the file: only Msg91AuthKey
   ./scripts/aws/set-provider-secrets.sh <env> scripts/aws/provider-secrets.json
   rm scripts/aws/provider-secrets.json
   ```
2. In the environment tfvars set the providers to `Msg91` and fill in `msg91_flow_id` (sign-in code flow), `msg91_sms_flows` (template name to flow id), `whatsapp_integrated_number` and `whatsapp_namespace`.
3. Apply and restart:
   ```bash
   terraform apply
   ./scripts/aws/restart-services.sh <env>
   ```
4. Note that the fixed test code `123456` stops working once real SMS is on.

## Part D. Test with one phone number

1. Sign in on the storefront: the code arrives by SMS.
2. Place and confirm a test order: the order SMS and WhatsApp arrive.
3. In Admin open **System health, Messages**: each message shows its delivery state. Anything failed shows the reason (usually a template name or variable mismatch).

## Rough timeline

| Step | Time |
|---|---|
| DLT company approval | 2 to 5 working days |
| DLT template approvals | 1 to 3 days |
| Meta business verification | 2 to 7 days |
| WhatsApp template approvals | hours to 1 day |
| AWS settings and test | about 1 hour |

More detail: [payments-and-messaging.md](payments-and-messaging.md).
