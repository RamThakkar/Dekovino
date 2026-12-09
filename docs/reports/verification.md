# Verification report: backend lock v0.2.0

The backend is complete for every role in the scope, and it is locked at tag **`v0.2.0`**
until the stakeholder answers arrive. This report lists what is built, how it was checked,
and which open questions will reopen which parts. The earlier baseline is `v0.1.0`.

## What is built

| Role | Platform | Backend | Docs |
|---|---|---|---|
| Super Admin and employees | web | built (clients, dealers, brands, products, categories, banners, e-catalogues, promo codes, discounted ranges, packages, orders, payments list, custom designs, enquiries, notices, overview, user and access management API, designer access, dashboard grants) | [module map](../architecture/module-map.md#super-admin) |
| Client (company) | web | built | [module map](../architecture/module-map.md#client-portal) |
| In-house designer | web | built | [module map](../architecture/module-map.md#designer-portal) |
| Dealer | app | built (first sign-in password change, brand activation, order requests, fulfilment, delivery challan) | [module map](../architecture/module-map.md#dealer-app) |
| Customer (end user) | web and app | built (storefront, mobile and one-time-code sign-in, profile, addresses, wishlist, cart, checkout with dealer or direct routing, online payment with promo codes, enquiries, packages, custom designs, feedback, data requests) | [module map](../architecture/module-map.md#customer-web-and-app) |

In numbers:
- 10 business modules: Access, Serviceability, Partners, Catalogue, Marketing, Billing, Ordering, Engagement, Notifications, Customers.
- 62 projects in `Dekovino.sln`.
- 183 named endpoints and 82 permissions.
- 11 EF Core contexts, each with its own migrations.
- Building blocks: messaging (email, SMS, WhatsApp, push, through the notice outbox and an in-memory queue), payments (gateway abstraction, `Fake` in Development), storage (S3 or disk), auditing, caching and observability.

## How it was checked

Every check runs the real code against a real database; nothing is mocked. The table is the
v0.2.0 lock, when the database was SQL Server. The platform has run on PostgreSQL 17 since
December 2026; the latest full run of every check is in [test-report.md](test-report.md).

| Check | Where | Result |
|---|---|---|
| `dotnet build Dekovino.sln -c Release` (compiler warnings are errors) | CI, Linux | passes |
| `scripts/migrations.sh check`: every model change has a migration | CI | passes, 11 contexts |
| API and Worker start on a new database (migrations, sample data); API tests (`tests/Api`, [latest report](test-report.md)); log scan for `fail:`, `crit:` and split-query warnings | CI, Linux, SQL Server 2022 container | **992 test cases, 0 failed; 194 of 194 endpoints**, clean logs |
| Frontend: `pnpm install`, typecheck and build of every app | CI | passes |
| Docker images of the API and the Worker | CI | build |
| Terraform format and validate | CI | passes |
| `scripts/local-check.ps1 -ResetDatabase`, twice (new database, then dropped and created again) | Windows runner: Windows PowerShell 5.1, SQL Server LocalDB, Windows login, connection string in user secrets, no Docker | **992 test cases, 0 failed** both times: "Everything is fine" |

The API tests replaced the smoke test. They sign in as Super Admin, two clients, a designer,
a dealer (first sign-in password change) and new customers (one-time code). For every
endpoint they check 401 for guests, 403 for other roles, 404 for unknown ids and 400 for bad
bodies. They then walk every flow end to end (below) and every Super Admin screen on records
they create; see [the test report](test-report.md). The flows:
- uploads;
- the client portal and tenant isolation;
- the designer request board;
- the dealer app, from brand activation to the delivery challan;
- the storefront (visibility rules, search, filters, sort);
- the customer account, cart and checkout, with routing to a dealer and to a client;
- confirmation, promo code, payment through the fake gateway (forged and genuine checkout), and the notices to dealer and customer;
- enquiries, a package purchase used for a custom design, and feedback;
- background delivery of messages.

A SonarQube-style static review (analyzers with every rule, security rules, secrets, duplication,
complexity, vulnerable packages, architecture rules) and its fixes are in
[code-quality.md](code-quality.md).

To repeat it on your machine: `.\scripts\local-check.ps1 -ResetDatabase` (see
[getting started](../guides/getting-started.md)), or in Swagger with
[testing with Swagger](../guides/testing-with-swagger.md).

## What the open questions will change

The answers in [`../requirements/stakeholder-questions.md`](../requirements/stakeholder-questions.md)
plug into these places. Most are configuration; the rest are one class or one rule each.

| Question | Topic | Where it lands |
|---|---|---|
| Section A | Admin user management | The API lists, creates and edits users and sets the permission matrix. Deleting users and editing roles (roles come from `Access:UserRoles`) wait for the answers. The screens are frontend work. |
| Q5 / Q8 | Cart with several brands | Checkout already makes one order per design; change only if one order per dealer is wanted |
| Q6 / Q7 | Several dealers for one pincode and brand | `IDealerDirectory.FindServingAsync` (lowest dealer code wins today) |
| Q9 | Order statuses and who moves them | `OrderStatus`, `Ordering:FulfilmentStatuses` |
| Q10 | Fewer sheets confirmed than ordered | `CustomerOrderService` quote (the customer accepts the confirmed quantity and total today) |
| Q12 | Turnaround times, automatic nudges | `Ordering:TurnaroundHours`; automatic nudges are a scheduled job to add |
| Q13–Q15 | Gateway, merchant of record, settlement | one `IPaymentGateway` class plus `Payments:Provider` (today `None` in production, `Fake` in Development) |
| Q16 / Q17 | GST invoices, refunds | invoice notice and `IPaymentGateway.RefundAsync` (already in the abstraction) |
| Q18 | Shipping charge | added to the payment quote |
| Q19 | Discount rules (stacking, caps, conditions) | `IPromoCodes` in Marketing |
| Q21–Q24 | Package pricing and custom design workflow | Billing packages and `DesignRequest` statuses |
| Q28–Q30 | WhatsApp, email and SMS providers, DLT templates | `Messaging:*:Provider`, notice kind templates, `Customers:Otp:Message` |
| Q33 | Visualizer | room library and saved rooms are not built |
| Q38 / Q39 | Data protection, account deletion, retention | data requests reach Admin today; deletion and export jobs to add |

## Known gaps (by decision)

- The six web apps still run on demo data; connecting them to the API is the next phase.
- No .NET test projects, as agreed. The API tests (`tests/Api`) are the end-to-end check in CI.
- Admin and designer order nudges and escalations from the shared order console are only
  logged; they are not sent to anyone yet.
- Messaging providers default to `Log` (nothing is sent) until providers are chosen.
- NuGet vulnerability advisories are reported as warnings; bump the versions in
  `Directory.Packages.props` (the Dependabot PRs).
