# Payments (Razorpay) and messages (Gmail, MSG91, Gupshup)

How to switch on the client's Razorpay account, Gmail for email, and MSG91 or Gupshup for
SMS. Each is a setting; nothing in the code changes. **Keys and passwords never go into
`appsettings*.json` or Git**: put them in environment variables on the server, or in AWS
Secrets Manager on AWS (the ECS task reads them as environment variables).

A setting `Payments:Razorpay:KeyId` is the environment variable `Payments__Razorpay__KeyId`
(two underscores for each `:`).

Until a provider is set, payments stay off (`Payments:Provider` = `None`) and every message
is only written to the log (`Log`). Development and CI use the fake gateway and `Log`, so the
tests never charge money or send real messages.

## Razorpay

1. In the Razorpay dashboard, stay in **Test mode** first. Under *Account & Settings → API
   keys*, generate a key: you get a **Key Id** (`rzp_test_...`) and a **Key Secret**.
2. Under *Account & Settings → Payment capture*, choose **automatic capture**. Without it a
   payment stays "authorized" and Razorpay refunds it after a few days.
3. Under *Webhooks*, add `https://<api-domain>/api/payments/webhook`, pick a **webhook
   secret** (any long random text), and tick the events `payment.captured`,
   `payment.failed` and `refund.processed`.
4. Set:

   | Setting | Value |
   |---|---|
   | `Payments__Provider` | `Razorpay` |
   | `Payments__Razorpay__KeyId` | the Key Id |
   | `Payments__Razorpay__KeySecret` | the Key Secret (secret) |
   | `Payments__Razorpay__WebhookSecret` | the webhook secret (secret) |
   | `Payments__Razorpay__MerchantName` | the name shown in the checkout (default `Dekovino`) |

   The API refuses to start if one of the first three is missing, so a half-done setup is
   noticed at once.

**How a payment works.** The customer's app asks the API to start a payment; the API creates
a Razorpay order and returns `checkoutData` (`keyId`, `orderId`, `amount`, `currency`,
`name`, `description`, `prefillName`, `prefillEmail`, `prefillContact`). The storefront
opens [Razorpay Checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/)
with them, then sends `razorpay_order_id`, `razorpay_payment_id` and `razorpay_signature` to
`POST /api/customer/payments/{id}/verify`. The webhook is the source of truth: if the
customer closes the browser after paying, the `payment.captured` event still marks the order
paid. The Super Admin sees every payment under **Payments & subscriptions**.

**Going live:** generate live keys (`rzp_live_...`), add the same webhook in Live mode with
its own secret, and replace the three values. Test cards and UPI ids:
[Razorpay test details](https://razorpay.com/docs/payments/payments/test-card-details/).

Customers pay in the storefront (`end-user-web`): an order once the dealer confirms it, and design packages. With the `Fake` gateway (Development and local staging) the storefront completes a signed test payment straight away.

## Email through Gmail (SMTP)

1. Use a Google account for the platform (for example `no-reply@<client-domain>` on Google
   Workspace). Turn on **2-Step Verification**.
2. Create an **app password** (*Google Account → Security → App passwords*): 16 letters.
   Never use the account's normal password.
3. Set:

   | Setting | Value |
   |---|---|
   | `Messaging__Email__Provider` | `Smtp` |
   | `Messaging__Email__FromAddress` | the Google account's address |
   | `Messaging__Email__FromName` | `Dekovino` (or the client's name) |
   | `Messaging__Email__Smtp__UserName` | the Google account's address |
   | `Messaging__Email__Smtp__Password` | the app password (secret) |

   `Host` (`smtp.gmail.com`) and `Port` (`587`, TLS) are already set.

Gmail allows about **500 emails a day** (2,000 on Google Workspace). That suits the start;
for more volume, switch `Provider` to `Ses` (AWS) later without code changes.

## SMS through MSG91 or Gupshup

Indian SMS must use templates registered on the **DLT** portal (TRAI rules). The client (or
the SMS provider) registers the sender ID and each template; the message text must match the
template. Ask the client which provider they signed with, then set **one** of these.

**MSG91** (Flow API):

| Setting | Value |
|---|---|
| `Messaging__Sms__Provider` | `Msg91` |
| `Messaging__Sms__Msg91__AuthKey` | the auth key (secret) |
| `Messaging__Sms__Msg91__FlowId` | the flow (template) to use by default |

A flow's variables are filled in order as `var1`, `var2`, ... In the MSG91 flow, name the
variables `var1`, `var2`, ... (a message without variables fills `var1` with its text).

**Gupshup** (Enterprise SMS):

| Setting | Value |
|---|---|
| `Messaging__Sms__Provider` | `Gupshup` |
| `Messaging__Sms__Gupshup__UserId` | the account user id |
| `Messaging__Sms__Gupshup__Password` | the account password (secret) |
| `Messaging__Sms__SenderId` | the DLT sender id (6 letters) |
| `Messaging__Sms__DltEntityId` | the DLT principal entity id |
| `Messaging__Sms__DltTemplateId` | the DLT template id |

Numbers are sent with the country code (`91...`); a 10-digit number gets `91` added.

**Note for testing:** the customer sign-in code (OTP) goes by SMS. With a real SMS provider,
the fixed development code no longer works; keep test environments on `Log`.

## WhatsApp, and app notifications later

WhatsApp already uses the Meta Cloud API (`Messaging__WhatsApp__Provider` = `Meta`, with
`PhoneNumberId` and `AccessToken`). If the client's WhatsApp account is on Gupshup instead,
that is a new sender (ask before setting it up).

App (push) notifications will move to **Firebase Cloud Messaging** when the mobile apps
start; today the push channel has the Expo sender.

## Checking that messages go out

Super Admin → **Notifications**: open a notice to see each delivery (email, SMS, WhatsApp,
app), its result and, for a failure, the provider's reason (for example a template that
doesn't match DLT). **Log a request** sends a test notice to a client, dealer or designer.

## Files

- Razorpay: `src/Backend/BuildingBlocks/Dekovino.BuildingBlocks.Payments/Providers/RazorpayGateway.cs`
- Gmail: `src/Backend/BuildingBlocks/Dekovino.BuildingBlocks.Messaging/Providers/SmtpEmailSender.cs`
- MSG91 and Gupshup: `src/Backend/BuildingBlocks/Dekovino.BuildingBlocks.Messaging/Providers/IndiaSmsSenders.cs`
- Settings: `src/Backend/Hosts/Dekovino.Api/appsettings.json` (`Payments`, `Messaging`)
