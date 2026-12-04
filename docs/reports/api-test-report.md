# API test report

Test summary for the backend API, from the automated API tests in [`tests/Api`](../../tests/Api/README.md).
The full report (every case with its steps, requests and responses) is generated on each run:
in CI it is the `api-test-report` artifact of the "Backend runs end to end" job; locally it
is `artifacts/api-tests/index.html`.

## Result

**PASS: 992 test cases, 992 passed, 0 failed, 0 blocked, 0 skipped.**

| | |
|---|---|
| Build | `feature/api-qa-suite`, CI run on pull request #44 |
| Environment | API in Development mode on Linux (GitHub Actions), SQL Server 2022, Redis 7, local file storage, fake payment gateway, messages logged instead of sent. Also run twice on Windows (PowerShell 5.1, SQL Server LocalDB, no Redis, no Docker) through `scripts/local-check.ps1 -ResetDatabase`: same result |
| Test data | Development sample data on a new database, plus records the run creates (named `QA ...`) |
| Duration | about 6 minutes (most of it is waiting out the sign-in rate limit of 10 per minute) |
| Requests | 1,274 API requests, 0 server errors |
| Endpoint coverage | **194 of 194** OpenAPI operations called successfully; 187 also with an error case |
| Response times | p50 2 ms, p95 54 ms, slowest 193 ms (single client); threshold 1,500 ms p95 per operation |

### By module

| Module | Cases | Passed |
|---|---|---|
| Super Admin | 530 | 530 |
| End user (storefront and customer app) | 197 | 197 |
| Client portal | 89 | 89 |
| Access (sign-in, sessions, users) | 45 | 45 |
| Dealer app | 45 | 45 |
| Designer desk | 35 | 35 |
| Platform (health, uploads, conventions) | 25 | 25 |
| Cross-cutting security (tenant isolation, hostile input) | 10 | 10 |
| Notifications | 9 | 9 |
| Contract (checks over every response) | 6 | 6 |
| Performance | 1 | 1 |

### By test type and priority

| Type | Cases | | Priority | Cases |
|---|---|---|---|---|
| Security | 576 | | P1 Critical | 647 |
| Validation | 138 | | P2 High | 235 |
| Functional | 126 | | P3 Medium | 110 |
| Negative | 91 | | | |
| Contract | 60 | | | |
| Performance | 1 | | | |

## Scope and approach

The tests call the running API over HTTP, the way the apps will, and check status codes,
response bodies and side effects (what another role sees afterwards, notices sent, files
downloadable).

- **Generated from OpenAPI, for every endpoint** (736 cases): an anonymous caller gets 401
  (except the public endpoints); roles from another area get 403 (for example a customer on
  Super Admin endpoints, a client on the dealer app); every list answers its owner with the
  paging envelope; an id that doesn't exist gives 404; a body that isn't JSON gives 400; an
  empty body fails validation with field errors.
- **Functional journeys per role** on the sample data: Super Admin, client portal, designer
  desk, dealer app (first sign-in, brand activation, confirmation, payment, delivery
  challan), storefront, customer (one-time code, profile, addresses, wishlist, cart, checkout
  routing, promo codes, online payment, webhooks, enquiries, design packages, custom
  designs).
- **Every Super Admin screen end to end** on records the run creates: users and module
  permissions, Access Management overrides, designers, dashboard access, pincodes, clients
  (onboard, edit, revoke, restore, renew, password reset, import, remove), categories,
  brands, products, banners, e-catalogues, file uploads, dealers, promo codes, discounted
  ranges, packages, payments, the order console, design requests, enquiries, notifications.
- **Security**: tenant isolation between clients, dealers, designers and customers; photo
  privacy (room photo and final design only for the customer and the assigned designer);
  refresh-token rotation and reuse detection; sign-out; forged and unsigned tokens; forged
  payment signatures and webhooks; CORS; security headers; SQL injection strings in search;
  mass assignment; account lockout after 5 wrong passwords; the sign-in rate limit; upload
  type, size, purpose and content checks.
- **Checks over every response of the run**: no 5xx; every error is a problem document with
  `errorCode` and `traceId`; security headers and a correlation id on every response;
  success codes match OpenAPI; response times.

Not in scope: load testing (the run is a single client), the web and mobile apps (they still
use demo data), real payment and messaging providers (not chosen yet, Q-list), and
production infrastructure.

## Defects found and fixed

The first full run had 973 passed, 19 failed, 1 blocked and 1 skipped. Each problem was one
of three things: a defect in the API (fixed in the same pull request), a test expectation
that didn't match the documented design (the case was corrected), or a mistake in the test
itself, such as a missing required field (fixed). The third run passed every case.

| ID | Found by | Severity | Defect | Fix |
|---|---|---|---|---|
| D-01 | PAR-004 | Major | A GSTIN with a wrong check digit was accepted (only the format was checked). The Royal sample GSTIN had a wrong check digit too. | `Gstin.IsValid` now verifies the check digit; the sample GSTIN is corrected to `24AAACR5055K1ZD`. |
| D-02 | NF-054 | Minor | `GET /api/notifications/{id}/deliveries` returned 200 with an empty list for a notice that doesn't exist. | Returns 404 `notifications.not_found`. |
| D-03 | PLT-005, CON-005 | Minor | `POST /api/client-logs` had no operation name in OpenAPI and documented 200, but returns 202. | Named `IngestClientLog`, documents 202. |

Expectations corrected after checking the design:

- Listing active categories is open to every signed-in user by design (only
  `includeInactive=true` needs Super Admin); a case now checks that a customer gets 403 for
  inactive ones.
- Removing a cart line or a wishlist design that isn't there returns 200 (an idempotent
  delete), not 404.
- An order may skip steps forward but never move back, so the case now checks that moving
  back is refused.
- An unknown route gives a guest 401 (routes aren't revealed) and a signed-in user 404.
- Public endpoints (client logs, payment webhook) are not expected to refuse roles.

## Observations and recommendations

The first runs recorded these findings. All are fixed, and each is now a check that fails
the run if it comes back:

1. **Error codes were not listed in OpenAPI** for 185 operations. `PlatformOperationTransformer`
   (BuildingBlocks.Api) now adds the ProblemDetails responses each kind of operation can return
   (`CON-005`). Codes only some endpoints return are declared on the endpoint with
   `ProducesProblem(...)`, for example 401 on sign-in.
2. **93 of 194 operations had no summary.** An endpoint without `WithSummary` now gets one
   from its name, `SearchClients` becomes "Search clients" (`PLT-005`).
3. **16 anonymous operations were shown as needing a token.** The Bearer requirement now skips
   `AllowAnonymous` endpoints (`CON-005`).
4. **429 responses had no `Retry-After` header.** They now give the seconds until the window
   resets, and CORS exposes the header to the web apps (`ABU-006`).
5. **An oversized request body sometimes showed as a closed connection.** The API always
   answered 413; the test uploaded the whole body and raced the server closing the
   connection. It now declares the size and sends a few bytes (`PLT-014`).
6. **`pageSize` over the maximum was capped to 100 silently.** List endpoints now answer 400
   naming `pageSize` (1 to 100) or `pageNumber` (1 or more) (`ADM-004`).

## How to run it

- CI: every pull request; the job fails if any case fails or is blocked.
- Windows: `.\scripts\local-check.ps1 -ResetDatabase -OpenReport`.
- Any machine with the API running on a fresh database:
  `python3 tests/Api/run_api_tests.py http://localhost:5080`.

`COV-001` fails when an endpoint has no successful call, so a new endpoint can't be merged
without a test case.
