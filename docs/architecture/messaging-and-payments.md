# Messaging and payments

Two building blocks keep providers out of business code:

- `BuildingBlocks.Messaging`: email, SMS, WhatsApp and push.
- `BuildingBlocks.Payments`: the payment gateway.

Modules depend only on their interfaces. Configuration picks the provider, so changing a
provider means changing one class and one setting; modules don't change.

## Messaging

```
module (Partners, Ordering, ...)                 Notifications module                         background
──────────────────────────────                   ─────────────────────────                    ──────────
INotificationLog.LogAsync(NoticeEntry) ──▶  Notice + NoticeDeliveries   ── same transaction
   (returns immediately)                    (one row per channel)       ──▶ DeliveryDispatcher ──▶ IMessageSender
                                                                              (claims, sends, retries)   (Ses / Sns / Meta / Expo / Log)
```

### How a message is sent

- **Nothing waits for a provider.** Logging a notice saves the notice and its deliveries
  (the outbox) in one transaction, then returns. The `DeliveryDispatcher` sends them in
  the background.
- **Where the dispatcher runs.** `Notifications:Delivery:Enabled` turns it on per host:
  - in AWS it runs in the Worker;
  - locally it runs inside the API, so you don't need to start the Worker.
- **When it runs.** A queued message in the same process wakes it at once. Otherwise it
  polls every `PollSeconds`.
- **Several instances are safe.** A claim is one
  `UPDATE TOP (n) … WITH (UPDLOCK, READPAST)` that gives each row a lease token. Other
  instances skip rows being claimed. Every update afterwards checks the token. If an
  instance crashes, its leases expire after `LeaseSeconds`.
- **Retries.**
  - Throttling, timeouts and provider 5xx errors are retried.
  - The delay doubles each attempt from `RetryBaseSeconds`, up to `RetryMaxSeconds`, plus
    up to 20% random jitter.
  - After `MaxAttempts` the delivery is marked `Failed`.
  - Permanent errors (bad address, rejected template) are marked `Failed` at once.
  - Failed rows are kept as a dead letter for support:
    `GET /api/notifications/{id}/deliveries`.
- **At least once.** If an instance crashes after sending but before it records the
  result, the message is sent again. Providers' message ids are stored for tracing.

### What each kind sends

- **Templates per channel.** `Notifications:RequestKinds[].Channels` lists the templates
  for each channel. A kind without a channel is only logged.
- **Placeholders.** Texts use `{label}`, `{subject}`, `{recipient}` and `{note}`.
- **WhatsApp templates.** WhatsApp uses Meta-approved templates. Configure the template
  name and its body parameters in order.
- **Recipients.** The calling module passes the contact (email, mobile, user id) when it
  knows it. Otherwise:
  - Admin uses `Notifications:AdminContact`;
  - clients and dealers are looked up in the Partners directories;
  - push goes to the user's registered devices.

### Providers

`Messaging:<Channel>:Provider` sets the provider for each channel.

| Channel | Providers | Settings |
|---|---|---|
| Email | `Log`, `Ses` (Amazon SES v2) | `FromAddress` (a verified SES identity), `FromName`, `ConfigurationSetName` |
| Sms | `Log`, `Sns` (Amazon SNS, transactional) | `SenderId`; India needs DLT: `DltEntityId`, `DltTemplateId` |
| WhatsApp | `Log`, `Meta` (WhatsApp Business Cloud API) | `PhoneNumberId`, `AccessToken` (secret store), `BaseUrl`, `DefaultLanguage` |
| Push | `Log`, `Expo` (Expo push service, for the React Native apps) | `BaseUrl`, `AccessToken` (optional) |

- **`None` and `Log`.** Any channel can be `None` (off: no deliveries are queued) or
  `Log`. `Log` records the channel, the reference and a masked address, never the
  content.
- **Startup checks.** Startup fails on an unknown provider, or on a provider without its
  required settings.
- **Credentials.** AWS providers use the task role.
- **Tracing.** Every send is traced (`Dekovino.Messaging`) and measured:
  - `dekovino.messaging.sent` and `failed`, tagged by channel and provider;
  - a duration histogram.
- **Push devices.** Apps register their Expo token after sign-in with
  `POST /api/me/push-devices` `{ token, platform }`, and remove it on sign-out with
  `DELETE /api/me/push-devices?token=`. Tokens that Expo reports as
  `DeviceNotRegistered` are dropped automatically.

### Adding a provider

Implement `IMessageSender` (return a `SendResult`; don't throw for provider errors), add
its settings to `MessagingOptions`, and add one case in `AddPlatformMessaging`.

## Payments

`IPaymentGateway` calls are synchronous with the customer's checkout.

| Call | Purpose |
|---|---|
| `CreateSessionAsync` | The gateway order and the data for its checkout SDK. Idempotent per `IdempotencyKey`. |
| `VerifyCheckoutAsync` | Checks the signature the checkout returns. Never trust the app's word that it paid. |
| `ReadWebhook` | Verifies the webhook signature over the raw body; null means reject. Webhooks are the source of truth and arrive at least once, so store `EventId` and ignore repeats. |
| `RefundAsync` | Idempotent per key. |

- **Amounts.** Amounts are in minor units (`MinorUnits.From(decimal)`).
- **Signatures.** Signatures are HMAC-SHA256, compared in constant time (`Signatures`).
- **Allowed methods.** `Payments:AllowedMethods` limits checkout to card and UPI, as the
  client decided. There is no cash on delivery.
- **Telemetry.** Calls are traced and counted (`Dekovino.Payments`).
- **Providers.** `Payments:Provider`:
  - `None` (default): no gateway is registered, so payment features stay off.
  - `Fake`: development only. Idempotent sessions; checkouts are signed with
    `Payments:Fake:Secret`, using `FakePaymentGateway.SignCheckout` for local tests.
- **Real gateway.** Razorpay, Cashfree or another gateway waits for the client's decision
  (Q7). Adding it means one class implementing `IPaymentGateway` and one case in
  `AddPlatformPayments`.
- **Order payments.** Linking payments to orders (marking an order paid, invoices) comes
  with that decision, in the Billing and Ordering modules.
