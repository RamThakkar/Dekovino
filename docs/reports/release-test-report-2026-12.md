# Release test report: staging, December 2026

**Result: PASS, with 5 recommendations (none blocks use).** Everything built in this release was
tested on the live staging site, build `4620415` (pull request
[#108](https://github.com/RamThakkar/Dekovino/pull/108), the last change in this release),
on 12 Dec 2026. No test failed. Screenshots are in
[`release-2026-12/`](release-2026-12/). Test data used the "QA" names only; nothing real was
changed or deleted, and no passwords appear in this report.

What is in this release (all merged to `main` and deployed): Download my data and the privacy
screen (DPDP stage 1), Deactivate / Reactivate / Delete for users, the Overdue filters in Admin
and the client portal, full email addresses in System health > Messages, the brand-page
Filter panel and "+N more" fixes, Download design image, tidy action buttons (Designer access,
Users, privacy screen), and the visualizer editing bar that moves away from numbered areas.

## 1. Smoke test (is everything up?)

| Check | Result |
|---|---|
| Storefront `/`, Admin `/admin/`, Designer `/designer/`, Client `/client/` | **200**, 0.75 to 1.0 s each (measured from outside the data centre) |
| `/health/live`, `/health/ready` | **200** |
| Public data (`/api/store/categories`) | **200** |
| Private data without sign-in (`/api/overview`, `/api/system/health`, `/api/customer/requests/data/export`) | **401** (correctly refused) |
| Page load, 4 apps (headless Chrome) | Storefront 4.6 s (22 requests, 1.3 MB), Admin 2.7 s, Designer 2.5 s, Client 2.5 s |
| Browser console errors, server (5xx) errors | **0** |
| HTTPS | TLS 1.3, certificate valid until 10 Mar 2027 |

## 2. Manual functional tests (browser, real staging data)

| Area | Test | Result |
|---|---|---|
| Customer | Sign in with mobile and code | **Pass** |
| DPDP | "Your data and privacy" is shown on Account details | **Pass** |
| DPDP | **Download my data** saves `my-dekovino-data.json` with: profile, orders, payments and invoices, enquiries and custom designs, messages sent to you, export time | **Pass** |
| DPDP | **Delete my account** stays disabled until `DELETE` is typed, then enables (not submitted) | **Pass** |
| Layout | Privacy buttons equal width (200 px), text not squeezed | **Pass** |
| Storefront | Brand page Filter panel opens, closes on an outside click and with Escape | **Pass** |
| Visualizer | Editing bar does not cover any numbered area (it moves to the top when needed) | **Pass** |
| Admin | Sign in; System health opens | **Pass** |
| Admin | Buy orders > Status has **Overdue (running late)**; the Dealer tab lists the 2 late orders | **Pass** |
| Admin | Designer access action buttons use the neat two-column layout | **Pass** |
| Users | Create a throwaway "QA Leaver" user | **Pass** (201) |
| Users | Active user shows **Deactivate** (no Delete) | **Pass** |
| Users | Deactivate (with confirmation): shows Inactive, offers Reactivate and Delete | **Pass** |
| Users | A deactivated user cannot sign in | **Pass** (401) |
| Users | Reactivate: the user can sign in again | **Pass** (200) |
| Users | Delete (only after deactivation): the user is gone | **Pass** (404 afterwards) |

## 3. Regression (automated, on every pull request and on `main`)

| Check | Result |
|---|---|
| Backend build, warnings treated as errors | **0 errors** |
| API tests against the running API and PostgreSQL (about 1,150 cases, every endpoint) | **all passed** on #101, #102, #104, #105, #106, #107, #108, #109 |
| Admin app, browser tests (Playwright) | **passed** |
| Frontend typecheck, lint, build (10 packages) | **pass** |
| Frontend unit tests (Vitest) | **183 of 183 passed** (33 files; statements 70%, lines 77%) |
| Terraform format and validate; Docker images of API and worker | **pass** |
| Deploy to AWS ("Deploy starter to AWS") after the final merge | **success** (run 48982404139) |

New tests added in this release: user deactivate/reactivate/delete (UI and API), Overdue filters,
"+N more" lists, Download my data (API).

## 4. Performance (paced, read-only)

The staging API allows 300 requests per minute from one address. So this is a **baseline under
normal load**, not a capacity test. Only reading pages and data; nothing was written.
Times include the network trip from the test machine.

| Scenario | Users | Duration | Requests | Failed | p50 | p95 | p99 | Max | Rate |
|---|---|---|---|---|---|---|---|---|---|
| Storefront browsing | 20 | 168 s | 665 | **0** | 241 ms | **262 ms** | 739 ms | 952 ms | 3.97/s |
| Admin console reads | 15 | 136 s | 532 | **0** | 242 ms | **689 ms** | 763 ms | 779 ms | 3.92/s |

Target was p95 under 800 ms and under 1% errors: **met**. The runner is
`tests/Load/paced-load.mjs`. A true capacity test needs a deploy with the request limit relaxed
(load-test mode, see `tests/Load/run-load-test.ps1`); it is not available on the AWS starter host.

## 5. Security checks

| Check | Result |
|---|---|
| Admin, personal-data and health APIs refuse guests | **401** |
| API response headers | CSP, X-Frame-Options DENY, nosniff, CORP same-origin, HSTS present |
| Cross-site request from an unknown website | no permission granted (CORS) |
| Vulnerable packages: frontend (`pnpm audit --prod`), backend (NuGet, transitive included) | **none known** |
| Passwords and secrets | kept in AWS Secrets Manager, not in the code |

## 6. Accessibility (axe-core, WCAG 2.1 A/AA)

| Page | Result |
|---|---|
| Admin, Designer, Client sign-in | **0 issues** |
| Storefront home, categories, help | 1 issue each (same one) |
| Visualizer | 10 issues (same type) |

The one type of issue: a button's spoken label does not contain its visible text
("label in name", for example the pincode button and the numbered area buttons). Impact is
small and fixing is easy; see recommendation 1.

## 7. Findings and recommendations

| # | Finding | Severity | Recommendation |
|---|---|---|---|
| 1 | Storefront and visualizer buttons: spoken label differs from visible text | Low | Make the label start with the visible text. Small change. |
| 2 | Storefront, Admin, Designer, Client pages send no `Content-Security-Policy` or `X-Frame-Options` (the API does) | Medium | Add both on the web server. Needs a test pass so nothing is blocked. |
| 3 | `/swagger` (API documentation) is reachable by anyone on staging | Low on staging, **Medium on production** | Restrict or switch off in production. |
| 4 | Performance numbers are from a paced test, not a capacity test | Info | Run a capacity test in load-test mode before launch. |
| 5 | **Delete my account** only logs a request for the team; nothing is erased yet (DPDP stages 2 and 3) | **High for compliance** | Build stages 2 and 3 (see `docs/pending-work.md`). |

## 8. Not tested

- Real SMS, WhatsApp and push messages, and the 13 HTML emails in a real inbox.
- **Download design image** and room photos from the image host (CloudFront): not reachable
  from our test machine. Needs a quick check on a normal computer.
- Designer and Client sign-in with real logins, and the client portal "Show" filter (covered by
  an automated test only).
- Mobile and tablet screens (the design is desktop only), other browsers (Chrome-based tested).
- Load above the request limit, flooding and sign-in lock-out tests (not allowed on staging).

## 9. Screenshots

| File | Shows |
|---|---|
| `01-storefront-privacy.png` | Account details, "Your data and privacy" |
| `02-delete-confirmation.png` | Delete confirmation, typed `DELETE` required |
| `03-brand-filter-panel.png` | Brand page, Filter panel open |
| `04-visualizer-editing-bar.png` | Visualizer with the editing bar |
| `05-admin-overdue-filter.png` | Admin Buy orders, Overdue filter |
| `06-designer-access-buttons.png` | Designer access buttons |
| `07-user-active.png`, `08-user-deactivated.png` | User with Deactivate, then Inactive |
| `10` to `13` | The four apps load (sign-in pages) |

## Sign-off

| Role | Name | Date | Signature |
|---|---|---|---|
| Tested by | | | |
| Accepted by (client) | | | |
