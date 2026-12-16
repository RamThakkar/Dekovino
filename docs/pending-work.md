# Pending work

One place for everything still open. Update it whenever something is finished or added.
Last updated: 12 Dec 2026 (after the release test).

Legend: [ ] not done, [~] partly done, [x] done (kept for a short while so you can see what just moved)

## 1. Open pull requests (built, not merged)

None. Everything up to #109 is merged and deployed. See the release test report: `docs/reports/release-test-report-2026-12.md`.

## 2. DPDP (data protection) still to build

- [ ] **Stage 2, Delete my account** (customer):
  - confirm with a fresh sign-in code;
  - 14-day waiting period; signing in during it cancels the request;
  - on the due date erase or anonymise: customer profile and addresses, cart, saved designs, uploaded photos, enquiries and custom designs (names, mobile), messages sent to the customer, the sign-in account;
  - keep orders and invoices (tax law) with personal details replaced by "Deleted customer";
  - refuse while an order is unpaid or in transit, with a plain message;
  - daily background job, audit entry without personal data, one confirmation message before erasing;
  - customer sees the status of the request.
- [ ] **Stage 3, dealers, clients, designers**: delete or anonymise through Admin (these people do not self-serve).
- [ ] Help page: say that guests' data stays only in their own browser (pincode, recent items) and how to clear it.
- [ ] Decisions needed from you (stakeholder questions 38 and 39):
  - who at Dekovino answers privacy requests, and within how many days;
  - how many years orders, invoices and payments must be kept (GST usually about 8);
  - how many months sent messages are kept (now 90 days);
  - who writes the privacy policy and terms.

## 3. Onboarding and emails (on hold until you confirm)

- [ ] Email the login (password) to new dealers, clients and designers. Customers never get a password. Proposed safer way: a one-time "set your password" link that expires in 24 to 48 hours; acceptable early on: a temporary password that must be changed at first sign-in.
- [ ] Self-service "change password" and "forgot password" for dealers, clients and designers (today they ask Admin).
- [x] Invoice email: the tax invoice PDF is attached to the email (plus the Download button). The PDF is made when the invoice is issued, kept privately in storage (purpose `invoice-email`) and attached when the email is sent; if it can't be made or read, the email still goes without it.
- [ ] Sample dealer account for testing (earlier declined). There is no dealer app screen; dealers sign in through the API only.

## 4. System health follow-ups

- [ ] Add a "Logged, not sent" choice to System health > Messages, so requests like "Log dealer follow-up" are visible with the reason (offered, you said not now).
- [ ] WhatsApp and push senders are not switched on in staging, so "Log dealer follow-up" and "Log customer follow-up" send nothing. Needs provider accounts and settings from your son.
- [ ] Confirm the **Send test email** button really arrived in a mailbox, and that the admin contact email is set in the staging settings so alerts reach someone.
- [ ] Check the CloudWatch log retention (30 days staging, 90 production) in the infrastructure files; add it if missing (ask first).
- [ ] Parked ("later"): uptime history, links to AWS logs and traces, staging alarms.
- [ ] Optional: tidy the 15 old failed test emails (10 Dec, `example.invalid` addresses). They age out by themselves.

## 5. Small screen follow-ups

- [ ] Admin Overview tile "Overdue orders" should open the Buy orders list already filtered to Overdue.
- [ ] Client portal tile "Overdue dealer orders" should open the Dealer orders list filtered to Overdue.
- [ ] User management: Delete is allowed after deactivation but does not check history in other modules; decide if a stricter rule is needed.
- [ ] Designer editor: Ctrl+Z / Ctrl+Y works only when the photo area has focus (minor).
- [ ] Look at other screens for the same uneven button layout as Designer access (fixed in #106 for the shared detail panel; check the rest).

## 6. Check on staging after the latest deploy (Ctrl+F5 first)

- [ ] Admin > Buy orders: **Status** has "Overdue (running late)"; it lists the 4 overdue orders.
- [ ] Client portal > Dealer orders and Direct orders: new **Show** filter works.
- [ ] System health > Messages: full email addresses.
- [ ] Storefront brand page: Filter panel closes on an outside click and does not overlap Sort.
- [ ] Tables: opening a second "+N more" closes the first.
- [ ] Product page: **Download design image** saves a file (if it still opens a tab, the image host (CloudFront) needs a cross-site setting).
- [ ] Admin > Users > a user: **Deactivate** (confirm), the user cannot sign in, **Reactivate** works, **Delete** only after deactivation.
- [ ] Admin > Designer access: action buttons sit neatly (Edit details full width; Revoke and Remove side by side). Same check on Users.
- [ ] Not tested by us: real SMS and WhatsApp, real inbox for the 13 HTML emails, room photos from CloudFront in our test sandbox.

## 7. Housekeeping and security

- [ ] Switch the GitHub repo back to **private** (Actions minutes are free only while it is public; after that, checks and deploys fail on billing until it is fixed).
- [ ] Change the shared test passwords (Admin, Designer, Client, sample accounts) before the client sees the links.
- [ ] Full secret scan of the whole git history was offered and never run; do it before the repo stays public any longer or before sharing the code.
- [ ] Clean up QA data on staging: orders ORD-00017, ORD-00018, ORD-00019, the "QA Tester" customer, the draft "QA hotspot room", test enquiries and design requests.
- [ ] Never type `RESET` in the deploy box unless you really want to wipe staging data.

## 7b. New findings from the release test

- [ ] Storefront and visualizer buttons: the spoken label should start with the visible text (accessibility).
- [ ] Add `Content-Security-Policy` and `X-Frame-Options` to the four web pages.
- [ ] Restrict or switch off `/swagger` in production.
- [ ] Run a real capacity test in load-test mode before launch (current numbers are paced).
- [ ] Check Download design image and room photos on a normal computer (CloudFront cross-site setting).
- [ ] Idea waiting for your yes: make the visualizer editing bar draggable (grip handle, keyboard arrows, double-click to reset).

## 7c. Performance and Redis (agreed to do later, not started)

Redis is installed and health-checked, but no feature uses it yet (`ICacheService` has no callers). Postgres stays the source of truth. Rule for everything below: no stale data for customers, so measure first and cache last.

- [ ] **Measure first** (read-only on staging): time the storefront home, category, brand and product pages, Admin lists and checkout; look for slow database queries in the API logs.
- [ ] **No-staleness speed-ups first:** database indexes and query fixes (avoid many small queries), pagination on every list, compression plus long-lived caching for built JS/CSS and images, smaller image sizes in lists (full size only on the product page).
- [ ] **Redis, only where measuring shows it is needed:** public storefront reads (category, brand and product lists, banners, pincode-to-dealer lookup). Rules: 30-60 second life, clear the entry the moment Admin edits a product, price, banner or dealer, fall back to the database if Redis fails, on/off setting so it can be switched off without a deploy, tests that edit something and check the storefront shows it, staging before production.
- [ ] **Redis for OTP codes and rate limits** (30 s resend, 5 per hour, login attempts); worth doing when MSG91 goes live to stop SMS abuse.
- [ ] **Short cache (30-60 s) for Admin count tiles** (Overview, Payments summary, Awaiting Dealer / Client numbers).
- [ ] **Only if more than one API server is run:** shared session / data-protection keys and "run this job once" locks in Redis.
- [ ] **Never cache:** orders, payments, invoices, carts, anything per-user, order status, or Admin screens where people edit and then check.

## 8. Open stakeholder questions

See `docs/requirements/stakeholder-questions.md`. Still open from this list: 38 (how long to keep records), 39 (privacy owner, deletion rules, policy text), 40 (which design is final: dekovino-1 or dekovino).

## 9. Recently finished (for reference)

- [x] Hotspot work, HTML emails, live pop-ups, worker delivery fix.
- [x] Admin System health module (status board, messages with Retry, background jobs, activity log, security, browser errors, setup, test email, email alerts, data retention).
- [x] Retry made safe, paging fix, password eye icon fix.
- [x] Overdue filters for Buy orders and client order lists; full email addresses in System health (#101).
- [x] Filter panel and "+N more" lists close properly; Download design image saves a file (#102).
- [x] User management: deactivate, reactivate, delete (#105).
- [x] Tidy action buttons in detail panels (#106).
