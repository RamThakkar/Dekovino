# Test report: backend and frontend (December 2026)

**Result: PASS.** Every automated check passed on pull request
[#65](https://github.com/RamThakkar/Dekovino/pull/65) (branch `chore/qa-hardening`), on top of
the PostgreSQL switch ([#63](https://github.com/RamThakkar/Dekovino/pull/63)). Nothing is
mocked in the backend runs: the real API, worker, PostgreSQL 17 and Redis run together.

| Area | Check | Result |
|---|---|---|
| Backend | Build (`dotnet build -c Release`, warnings as errors for the compiler) | **0 errors** |
| Backend | Every model change has a migration (`scripts/migrations.sh check`) | **11 of 11** contexts up to date |
| Backend | Vulnerable NuGet packages, transitive included | **none** |
| Backend | API tests (`tests/Api`) against the running API | **1,002 of 1,002 passed**, 196 of 196 endpoints |
| Backend | API response times (all 1,296 requests) | p50 **2 ms**, p95 **49 ms**, max 225 ms |
| Backend | Logs scanned for `fail:`, `crit:`, unhandled exceptions | **clean** |
| Backend | Migration step on an empty database, then again | **52 tables** created; the second run applies nothing |
| Frontend | Typecheck and lint of the four apps and the shared packages | **pass** |
| Frontend | Unit tests (Vitest) | **113 of 113 passed** |
| Frontend | Production build of the four apps | **pass** |
| Frontend | Browser tests (Playwright) against the real API | **85 of 85 passed** |
| Whole platform | Windows staging deploy (PostgreSQL, services, Caddy HTTPS) | **pass** |
| Whole platform | Load tests on the Windows deploy (k6) | **0 failed requests** in 13,211; p95 under 8 ms |
| Infrastructure | Terraform format, and validate of `dev`, `staging`, `production`, `starter` | **pass** |
| Infrastructure | Docker images of the API and the worker | **build** |
| Infrastructure | Starter server files: Caddy config, Compose file, shell scripts (shellcheck) | **valid** |

The full reports with every case, request and response are attached to the CI run of the PR
(GitHub → the PR → Checks → the job → Summary → Artifacts):
- `api-test-report` (`index.html`, `junit.xml`, `test-cases.csv`, endpoint coverage);
- `frontend-test-report` (Vitest results and coverage);
- `e2e-admin-report` (Playwright, with traces and screenshots of failures);
- `staging-logs` (the Windows run).

## Backend

### API tests by module

| Module | Cases | Passed |
|---|---|---|
| Super Admin | 530 | 530 |
| End user (customer) | 202 | 202 |
| Client | 89 | 89 |
| Access (sign-in, tokens, users) | 45 | 45 |
| Dealer | 45 | 45 |
| Designer | 39 | 39 |
| Platform (health, uploads, errors, headers) | 25 | 25 |
| Security (abuse, injection, tokens) | 11 | 11 |
| Notifications (background delivery) | 9 | 9 |
| Contract (error format, headers on every response) | 6 | 6 |
| Performance | 1 | 1 |
| **Total** | **1,002** | **1,002** |

By kind: 582 security (401 for guests, 403 for other roles, tenant isolation, injection),
140 validation (400 for bad input), 127 functional flows, 92 negative (404, 409, 422),
60 contract, 1 performance. By priority: 654 critical, 236 high, 112 medium.

Every one of the 196 endpoints was called successfully at least once, and 189 were also
called with an error case.

### New in this round

| Case | What it checks | Result |
|---|---|---|
| BIL-002 | Package price: negative, **3 decimals**, **more than ₹10 crore** are refused (400) | pass |
| ABU-002 | Search text of 257 characters is refused with an error on `search`; 256 is accepted | pass |

### Validation audit

Every endpoint that takes a body was checked against the database limits. These gaps were
found and fixed:

| Gap | Before | Now |
|---|---|---|
| Very large or 3-decimal amounts (order total, discounts on products and offers) | 500 (numeric overflow) | 400: at most ₹10 crore and 2 decimals (one shared rule, `Money`) |
| A database refusal a validator missed (duplicate, value too long) | 500 | 409 or 400 with a plain message |
| Search and filter text in the URL | unlimited | at most 256 characters on every endpoint |
| Feedback and data-request notes | 2,000 accepted, silently cut to 1,000 | 1,000, as stored |
| Dealer import: brand names per row | no limit | at most 50 names, 100 characters each |
| Current password on change-password | no limit | at most 128 characters |

Checked and already correct: required fields, lengths that match the columns, phone, pincode
and GSTIN formats, enum values, page size (1-100), dates (end on or after start, renewals not
in the past), file type and size per upload purpose, list sizes, and nested rows in the
imports.

## Frontend

### Unit tests (Vitest)

| Package | Tests |
|---|---|
| `packages/admin-console` (the shared admin screens) | 37 |
| `packages/app-shell` (start-up, sign-in, errors, **the new input rules**) | 37 |
| `apps/designer-web` | 9 |
| `apps/super-admin-web` | 7 |
| `apps/client-web` | 7 |
| `packages/api-client` | 7 |
| `apps/end-user-web` | 6 |
| `packages/auth` | 3 |
| **Total** | **113 passed** |

Coverage: 72.8% of lines, 66.1% of statements, 57.2% of branches.

### Browser tests (Playwright, real API and database)

| App | Tests |
|---|---|
| Super Admin (catalogue, offers, partners, people, foundation) | 52 |
| Designer (request board, hotspots) | 12 |
| Client portal | 11 |
| Customer storefront | 10 |
| **Total** | **85 passed** |

### Validation audit

The forms now check input as the API does, before anything is sent. The rules live in one
place (`packages/app-shell/src/validation/rules.ts`, with tests) and mirror the API's rules:

| Form | Added |
|---|---|
| Client and dealer onboarding | email, GSTIN with its check digit, phone numbers (10-15 digits), every service pincode, end date not before onboarding, ID proof type and size (5 MB), password policy, length limits |
| Users and designers | email, WhatsApp number, name of 2 or more characters, password policy |
| Products and offers | discount: 2 decimals, percentage up to 100; at most 20 finishes of 50 characters; image type and size (12 MB) |
| Packages, order quotes, client order confirmation | price or total over 0, up to ₹10 crore, 2 decimals |
| Categories | web address name pattern (`high-gloss`) |
| Banners, e-catalogues, brand thumbnails | file type and size (12 MB, 10 MB PDF, 5 MB); banner expiry not in the past |
| Customer address, profile, pincode check | 10-digit Indian mobile (+91 or 0 accepted), pincode not starting with 0, email, length limits |
| Feedback, enquiries, design brief, requests | length limits that match the API |
| Sign-in and change password | length limits; the new password meets the policy |

Client-web no longer hides an unexpected server error on order confirmation.

## Whole platform on Windows (staging)

`deploy/windows/deploy-staging.ps1` on a clean Windows Server (GitHub runner) with
PostgreSQL 17, then k6 load tests through Caddy's HTTPS:

| Scenario | Load | Requests | Failed | p95 |
|---|---|---|---|---|
| Abuse (rate limits on): floods, bad sign-ins | 21 users | 1,230 | 0 (every flood answered 200 or 429 with Retry-After) | 7.0 ms |
| Storefront shoppers | 50 users, 1 min | 9,442 | 0 | 5.8 ms |
| Admin staff | 20 users | 2,539 | 0 | 7.7 ms |

## What was cleaned up

- **Unused packages:**
  - `Dekovino.Access.Api`: Identity.EntityFrameworkCore and EF Relational.
  - `client-web`: playwright and tailwind (the browser tests have their own Playwright).
  - `designer-web`: tailwind.
  - `super-admin-web`: a second copy of prettier and its tailwind plugin.
  - The lockfile was regenerated.
- **Unused files:**
  - enums nothing used;
  - a compiled Python file in git;
  - a template `.prettierrc` in end-user-web for a plugin it doesn't have;
  - the dealer-web note (that app was removed);
  - the old API test report (SQL Server, 992 cases), replaced by this one.
- **Outdated text:** the remaining SQL Server mentions in the reports and the local-check
  script.

## Known items (not failures)

- **Analyzer suggestions in the build:** CA1014 (mark assemblies CLS-compliant) and 17 × CA1873
  (log arguments evaluated when logging is off). None are from this change. They don't affect
  behaviour; they can be cleaned up in a later pass.
- **No .NET unit test projects:** the backend is tested through the API (1,002 cases) and
  the browser tests.
- **Starter AWS setup:** validated in CI (Terraform, Caddy config, Compose file, scripts) but
  not yet deployed to a real AWS account. The first deploy follows the "Low-cost starter"
  section of [`aws-deployment.md`](../guides/aws-deployment.md).
- **Providers:** payments and messages ran against the fake gateway and log-only senders.
  The real Razorpay, MSG91 and Gmail credentials are tested with the go-live checks in the
  deployment guide.

## Run it yourself

| What | Command |
|---|---|
| Everything on Windows (API tests and browser tests) | `.\scripts\local-check.ps1` |
| API tests against a running API | `python3 tests/Api/run_api_tests.py http://localhost:5080 --out artifacts/api-tests` |
| Frontend unit tests | `cd src/Frontend && pnpm test` |
| Browser tests | `cd src/Frontend && pnpm --filter @dekovino/e2e test` |
| Load tests | `.\tests\Load\run-load-test.ps1 -Scenario storefront` |
