# Frontend: shared foundation, testing and QA

How the web apps share code, report errors to the server, and how each screen is tested
before it is merged. Wiring the admin app to the API happens screen by screen. This guide
covers the foundation (step 1) and is the pattern every later step follows.

## What is shared, and where

No app has its own copy of start-up, HTTP, logging or session code. Each app's
`src/main.tsx` is one `startApp(...)` call.

| Package | Owns |
|---|---|
| `@dekovino/app-shell` | Start-up (`startApp`), settings from `VITE_` variables, logging to the console and the server, the error boundary and global error handlers, notices (`useNotify`), the session (sign-in, sign-out, password change, staying signed in after a reload), the sign-in screens, `useApi()`, `QueryState` (loading, error and "Try again"), the theme |
| `@dekovino/api-client` | The one `HttpClient` (access token, correlation id, ProblemDetails errors, one silent refresh on 401) and an endpoint module per backend area: Zod schemas, API functions and TanStack Query hooks |
| `@dekovino/auth` | Token storage and claims: the access token in memory, the refresh token in this tab's `sessionStorage` |
| `@dekovino/portal-kit` | The client-approved UI components (`AccountMenu`, `LocalIcon`, consoles, tables) |
| `@dekovino/admin-console` | Platform screens wired to the API that both the Super Admin and the designer app show (every admin screen), and `can(user, area, action)` for the `SuperAdmin.<Area>.<View/Add/Edit>` permissions |
| `@dekovino/config` | TypeScript base config and the shared Vite settings (`appViteSettings`: paths, ports, the `/api` proxy) |
| `@dekovino/testing` | The test tools, one version for everything: Vitest, Testing Library, MSW, jest-dom, `setupMockServer`, `fakeJwt` |

A screen gets its data with `const { overview } = useApi()` and the module's hook
(`useOverview(overview)`), and renders it inside `<QueryState>`. It never builds URLs, sets
headers or handles tokens.

## Errors: what the user sees, what the server log gets

| What happens | The user sees | The server log gets (`POST /api/client-logs`, then CloudWatch) |
|---|---|---|
| A screen crashes while rendering | "Something went wrong" with Reload | Error, with the stack and React's component stack |
| An uncaught error or unhandled promise rejection | Nothing extra | Error, with the stack |
| An API call fails with 5xx | "Something went wrong on our side", with a reference | Error, with the request, status, correlation id and trace id |
| The API can't be reached | "We can't reach the server" | Warning |
| An API call answers 400, 404, 409 or 422 | The API's own message | Nothing (the API has already logged it; the browser console gets a debug line) |
| A save (mutation) fails | A notice, automatically | As above, by status |
| A response doesn't match its schema, or a handler has a bug | The screen's error state | Error ("Loading data failed" or "Saving data failed"), with the query key |

Every entry carries the app (`super-admin`, ...), the release and the page URL. Signed-in
entries are sent with the access token, so the API records them at Error level and knows
the user; anonymous ones are capped at Warning, so strangers can't trigger alarms. The same
error is sent once per 10 seconds, so one broken screen can't use up the relay's limit.

To find an error a user reports, search the API log for the reference they were shown
(trace id or correlation id), or for `ClientLog:` and the app name.

Settings (each app's `.env.example`): `VITE_SERVER_LOG_LEVEL` (default `warn`; `off`
disables sending), `VITE_CONSOLE_LOG_LEVEL`, `VITE_RELEASE`. On the server,
`Api:ClientLogs` sets the length limits and the per-minute limit.

## Signing in

`startApp({ signIn: { title, canUse } })` puts the app behind the sign-in gate:

1. Signed out: the sign-in page.
2. A password set by someone else (`passwordChangeRequired`): "Set a new password" first.
3. Signed in, but `canUse(user)` is false (the admin app needs a `SuperAdmin.*`
   permission): "This account can't use this app", with Sign out.
4. Otherwise the app.

The access token stays in memory. The refresh token is kept in this tab's
`sessionStorage`, so a reload keeps the user signed in (one token refresh) until the tab
closes. Sign out revokes the refresh token on the server. These checks only shape the UI:
the API authorizes every request.

## The three levels of tests

| Level | Tool | Runs against | Command | Report |
|---|---|---|---|---|
| Unit and component | Vitest + Testing Library + MSW | A mock API (MSW) inside the real providers | `pnpm test` | `artifacts/frontend-tests/index.html` (one file), `junit.xml`, `coverage/` |
| Browser QA (end to end) | Playwright | Each wired app's production build (admin, designer, client), the real API and database | `pnpm e2e` | `artifacts/e2e/report/index.html`, with a screenshot of every step |
| API | Python suite | The real API | `python3 tests/Api/run_api_tests.py` | `artifacts/api-tests/index.html` |

Run the first two from `src/Frontend`. All three run in CI on every pull request:
**Frontend typecheck and build** (unit tests), **Admin app end to end** (browser QA) and
**Backend runs end to end** (API tests). Each job uploads its report as an artifact.

On Windows, `.\scripts\local-check.ps1 -ResetDatabase -OpenReport` runs all three and
opens the reports. The first run downloads the test browser (Chromium, about 150 MB).

Unit tests catch mistakes in seconds, but a mock API can be wrong. The browser QA proves
the screen works with the real backend. Step 1 shows why both are needed: every unit test
passed, and the browser QA then found that the API's IDs (sequential GUIDs from SQL
Server) were refused by too strict a schema.

### Browser QA cases (admin app, step 1)

`src/Frontend/e2e/tests/admin/foundation.spec.ts`, one QA session in order:

| ID | Checks |
|---|---|
| ADM-UI-001 | A signed-out visitor sees the sign-in page, not the workspace |
| ADM-UI-002 | A wrong password is refused without saying whether the account exists |
| ADM-UI-003 | The Super Admin signs in; every overview number matches `GET /api/overview`; the account menu shows the user |
| ADM-UI-004 | A reload keeps the user signed in, with exactly one token refresh |
| ADM-UI-005 | Overview links open the matching screen |
| ADM-UI-006 | A server failure shows a plain message with a reference, and Try again recovers |
| ADM-UI-007 | An error in the browser reaches the API log with the app name and the stack |
| ADM-UI-008 | Sign out ends the session, also after a reload |
| ADM-UI-009 | A client account is turned away from the admin app |
| ADM-UI-010 | The API logged no unexpected errors during the run |

The accounts and password come from `tests/Api/config.json`, shared with the API tests.
Errors the QA causes on purpose carry the marker `e2e-probe`; the log checks skip them.

### Browser QA cases (designer app)

`src/Frontend/e2e/tests/designer/request-board.spec.ts`. Before it starts, the admin raises a
request through the API and assigns it to the sample designer (Meera), so the run never
depends on what other tests did to the sample data.

| ID | Checks |
|---|---|
| DSG-UI-001 | A signed-out visitor sees the designer sign-in |
| DSG-UI-002 | Meera signs in; every work-desk count matches `GET /api/designer/overview` |
| DSG-UI-003 | The request the admin assigned is on the request board |
| DSG-UI-004 | Start design moves it to In progress (the API confirms) |
| DSG-UI-005 | Nudge end user records a reminder |
| DSG-UI-006 | Return stays disabled until the final image is uploaded; the upload attaches it (the API confirms) |
| DSG-UI-007 | Return to customer completes it (the API says Delivered) |
| DSG-UI-008 | The assignment is in the designer's notifications and opens the request |
| DSG-UI-009 | A reload keeps the designer signed in |
| DSG-UI-010 | Sign out works; an admin account is turned away from the designer app |
| DSG-UI-011 | The API logged no unexpected errors |

The designer app's unit tests (`apps/designer-web/src/designer.test.tsx`) cover the same
flow against a mock API, plus a wrong file type, a refusal from the API, a designer without
edit permission, an empty board and the work desk.

**Designer app status:** sign-in, the work desk, the request board (start, upload the final
image, return, nudge) and notifications use the API. Each menu entry shows only when the
designer holds its permission (their work areas). The shared consoles behind those entries
use the API for clients, dealers, products, banners, e-catalogues, promotions and discounted
ranges (the same `@dekovino/admin-console` screens as the admin app). Enquiries and orders
use the API too, so every designer screen is on the API.

### Browser QA cases (client app)

`src/Frontend/e2e/tests/client/client-portal.spec.ts`. Before it starts, the admin raises an
enquiry and a direct order for the sample company (Alpha) through the API.

| ID | Checks |
|---|---|
| CLT-UI-001 | A signed-out visitor sees the client sign-in |
| CLT-UI-002 | Alpha signs in; every overview count matches `GET /api/client/overview` |
| CLT-UI-003 | A short answer is refused; a full answer is saved and the enquiry closed (the API confirms) |
| CLT-UI-004 | A direct order is confirmed (over 30 delivery days is refused first); quantity, days and price saved |
| CLT-UI-005 | After the admin records payment, out for delivery, then delivered (the API confirms) |
| CLT-UI-006 | A dealer waiting for activation is reminded (the API shows the reminder time) |
| CLT-UI-007 | Only the company's own orders are listed |
| CLT-UI-008 | A request to the platform admin is sent from the account menu |
| CLT-UI-009 | A reload keeps the company signed in |
| CLT-UI-010 | Sign out works; a designer account is turned away from the client app |
| CLT-UI-011 | The API logged no unexpected errors |

The client app's unit tests (`apps/client-web/src/client.test.tsx`) cover direct-order
confirmation (with and without a quoted price, and the day limit), fulfilment, the dealer
order reminder, enquiry answers, dealer reminders and the overview against a mock API.

**Client app status:** every screen uses the API: overview, dealers, customer enquiries,
dealer orders, direct orders, notifications and requests to the platform admin.

### Browser QA cases (admin app, step 1: clients, dealers and brands)

`src/Frontend/e2e/tests/admin/partners.spec.ts`. Every record it makes carries a run number
and is removed again at the end, also when a case fails.

| ID | Checks |
|---|---|
| ADM-PRT-001 | Manage clients lists the clients `GET /api/partners/clients` returns |
| ADM-PRT-002 | Onboard client saves the company, the ID proof and a first password that signs in (the API confirms) |
| ADM-PRT-003 | Edit details saves the change |
| ADM-PRT-004 | Revoke, restore and renew change the client's access (the API confirms) |
| ADM-PRT-005 | A weak password is refused with the API's reason; a strong one signs in |
| ADM-PRT-006 | Brand Management registers a brand with a category and a thumbnail, and activates it |
| ADM-PRT-007 | Add dealer saves a dealer with the client's brand and service pincodes |
| ADM-PRT-008 | Import clients CSV creates every row |
| ADM-PRT-009 | A client with dealers can't be removed; after removing its dealer, it can |
| ADM-PRT-010 | Screens still on sample data say so; wired ones don't |
| ADM-PRT-011 | The API logged no unexpected errors |

Unit tests: `packages/admin-console/src/partners.test.tsx` (list, onboard, a validation
error from the API, revoke, renew, the "has dealers" conflict, CSV import, no permission,
add dealer with a brand, the client directory) and
`apps/super-admin-web/src/brand-management.test.tsx` (clients, register with a thumbnail
upload, activate, a brand's e-catalogues).

### Browser QA cases (admin app, step 2: products, categories, banners, e-catalogues)

`src/Frontend/e2e/tests/admin/catalogue.spec.ts`. It works on a sample client that has an
active brand. Products and banners it adds are removed at the end; categories and
e-catalogues can't be deleted (the API has no delete), so they carry the run number.

| ID | Checks |
|---|---|
| ADM-CAT-001 | Products lists the client's products `GET .../products` returns, and their images load |
| ADM-CAT-002 | Add product uploads the image and saves category, brand, finishes and quantity (the API confirms) |
| ADM-CAT-003 | Edit product publishes it |
| ADM-CAT-004 | A design code already in use is refused with the API's message |
| ADM-CAT-005 | Remove product takes it out of the client's catalogue |
| ADM-CAT-006 | Product categories: add one, then switch it off (hidden from the active list) |
| ADM-CAT-007 | Banners: an outside link is refused; a banner with an image is saved and removed |
| ADM-CAT-008 | Upload e-catalogue saves the PDF under the client's category and brand |
| ADM-CAT-009 | The catalogue screens show no "Sample data" note; offers still do |
| ADM-CAT-010 | The API logged no unexpected errors |

Unit tests: `packages/admin-console/src/catalogue.test.tsx` (client directory and filters, add
with the image upload, the design-code conflict, remove, no permission, banner link check
and an API refusal, e-catalogue upload, categories add, switch off and a duplicate name).

Images on these screens come from the API (`imageUrl`, `thumbnailUrl`, `downloadUrl`), so
they show on every deployment, not only in the demo bundle.

### Browser QA cases (admin app, step 3: promo codes, discounted ranges, package prices)

`src/Frontend/e2e/tests/admin/offers.spec.ts`. It works on a sample client with a brand that
has a product and an e-catalogue; everything it adds is removed at the end.

| ID | Checks |
|---|---|
| ADM-OFR-001 | Promo codes lists the promo codes `GET /api/marketing/promo-codes` returns |
| ADM-OFR-002 | Add promo code saves the discount, expiry, condition and the client's product (the API confirms) |
| ADM-OFR-003 | A second promo code with the same name for the client is refused with the API's message |
| ADM-OFR-004 | Edit details changes the discount; the client can't be changed |
| ADM-OFR-005 | Remove promo code deletes it |
| ADM-OFR-006 | A discounted range needs its e-catalogue, then saves with it |
| ADM-OFR-007 | Package prices: add, switch off (inactive in the API), remove |
| ADM-OFR-008 | These screens show no "Sample data" note; orders still does |
| ADM-OFR-009 | The API logged no unexpected errors |

Unit tests: `packages/admin-console/src/offers.test.tsx` (list and filters, add with the
client → category → brand → product choice, a percentage over 100, the name conflict, edit
with the client locked, remove, a range without its e-catalogue, no permission, packages
add, price check, switch off and a duplicate name).

Checkout doesn't apply promotions yet (the API says so); the screens say it too. The
Payments page still shows sample packages; payments are a later step.

### Browser QA cases (admin app, steps 4 and 5: work queues and people)

`src/Frontend/e2e/tests/admin/work-people.spec.ts`. The admin first raises a direct order, an
enquiry and a design request through the API, so the run never depends on other tests.
Orders, enquiries, design requests and users have no delete in the API, so those carry the
run number; the designer, dashboard grant and pincode are removed at the end.

| ID | Checks |
|---|---|
| ADM-OPS-001 | The order console lists the orders `GET /api/ordering/orders` returns |
| ADM-OPS-002 | Payment is refused before a quote (API message); with the quote the order moves to payment done, with the note in its history |
| ADM-OPS-003 | Enquiries: the platform answers a question (the API says Answered) |
| ADM-OPS-004 | Custom designs: a new request is assigned to the sample designer |
| ADM-PPL-001 | Designer access: add a designer with a work area, then revoke access |
| ADM-PPL-002 | User Management: create a user with module access (Add switches View on) |
| ADM-PPL-003 | Dashboard access: grant the sample company a dashboard until next year |
| ADM-PPL-004 | Pincodes: register one, then switch delivery off |
| ADM-PPL-005 | Only notifications and payments still say sample data |
| ADM-PPL-006 | The API logged no unexpected errors |

Unit tests: `packages/admin-console/src/work-people.test.tsx` (order quote and status with the
API's refusal, enquiry answer, designer assignment, user create with the module matrix,
designer add and revoke, dashboard grant, pincode conflict, register and switch off).

Payments and notifications (same spec): ADM-PAY-001 checks the online payments and the order
billing queue against the API; ADM-NTF-001 logs a request on screen and finds the notice and
its deliveries. Unit tests: `packages/admin-console/src/payments-notifications.test.tsx`.

**Admin app status:** every screen uses the API; no screen runs on sample data any more.
Razorpay, Gmail and MSG91 or Gupshup are switched on by settings:
[payments-and-messaging.md](payments-and-messaging.md). Every other screen shows a "Sample data" note until its step
wires it.

### Browser QA cases (dealer app)

`src/Frontend/e2e/tests/dealer/dealer-portal.spec.ts`. The admin sets a temporary password for the
sample dealer (Shree Laminates) and places a dealer order for it through the API; the dealer signs in with its **mobile
number** (the shared sign-in takes `identifier: "mobile"`) and takes the order through.

| ID | Checks |
|---|---|
| DLR-UI-001 | A signed-out visitor sees the dealer sign-in, by mobile number |
| DLR-UI-002 | With a temporary password (set by the admin through the API) the dealer must set its own password first |
| DLR-UI-003 | The dealer has the order's brand active (switches it on if needed; the API confirms) |
| DLR-UI-004 | The overview counts match `GET /api/dealer/overview` |
| DLR-UI-005 | A new request is confirmed with quantity, delivery days and the price (the API says Confirmed) |
| DLR-UI-006 | After payment the customer's details show, and the order goes out today |
| DLR-UI-007 | Uploading the challan completes the order (Delivered, challan saved) |
| DLR-UI-008 | A reload keeps the dealer signed in |
| DLR-UI-009 | Sign out ends the session, also after a reload |
| DLR-UI-010 | The API logged no unexpected errors |

Unit tests: `apps/dealer-web/src/dealer.test.tsx` (confirm with a pending quote, the 30-day
limit, fulfilment with the challan upload, brand activation).

**Dealer app status:** every screen uses the API: overview, buy order requests, pending
fulfilment, completed orders (with the challan), notifications, access and brands. A dealer
with no active brand sees the brand activation page first.

### Browser QA cases (customer storefront)

`src/Frontend/e2e/tests/customer/storefront.spec.ts`. A guest browses, then signs in with a
new mobile number and Development's fixed code `123456`, and orders a published Alpha design
to a pincode the admin registers for the run (no dealer serves it), so the order goes to the company. The company
confirms it through the API and the customer pays on the test (`Fake`) gateway.

| Case | Checks |
|---|---|
| CUS-UI-001 | A guest sees the storefront and every category from `GET /api/store/categories` |
| CUS-UI-002 | Add to cart asks a guest to sign in by mobile code (terms, then name); the design is then in the cart |
| CUS-UI-003 | Checkout to a new address places a `Direct` order (the API confirms) |
| CUS-UI-004 | After the company confirms, the customer pays online; the order is `PaymentDone` |
| CUS-UI-005 | A question about the design shows in My enquiries |
| CUS-UI-006 | A saved design shows in the wishlist |
| CUS-UI-007 | Sign out returns to guest browsing |
| CUS-UI-008 | The API logged no unexpected errors |

Unit tests: `apps/end-user-web/src/storefront.test.tsx` (browsing, mobile-code sign-in before
adding to the cart, checkout to a saved address, a promo code and the signed test payment,
an enquiry).

**Storefront status:** every screen uses the API: home (banners, offers, catalogues),
categories, brands, product listings and search, product detail, e-catalogues, wishlist,
cart, checkout, orders and payment, enquiries, custom designs (packages and requests with a
room photo), account details and addresses, data requests, feedback, notifications and the
delivery pincode. The room visualizer paints any published design on the sample room photos
in the browser; saved room designs stay in the browser.

## Wiring the next screen (the checklist for steps 2 to 6)

1. **API client.** Add `packages/api-client/src/<area>/` with `schemas.ts` (Zod; use
   `z.guid()` for ids), `api.ts` and `hooks.ts`, and export them from `index.ts`. Add the
   module to `createApis` in `packages/app-shell/src/api/apis.ts`.
2. **Screen.** Use `useApi()` and the hooks, `<QueryState>` for loading and errors, and
   `useNotify().success(...)` after a save. Failed saves are announced automatically.
   Remove the screen's demo data.
3. **Unit tests.** Next to the screen (`*.test.tsx`): render it with `renderInApp` from
   `@dekovino/app-shell/testing`, mock the endpoints with `setupMockServer`, and cover the
   data shown, a validation error, a conflict and a server error.
4. **Browser QA.** Add a spec under `src/Frontend/e2e/tests/admin/` that creates, edits and
   deletes a record through the screen, and checks the API's answer. Name the cases
   `ADM-<AREA>-NNN` and add them to this guide.
5. **Sample-data note.** Add the screen to `apiSections` (admin `App.tsx`) and `apiRoutes`
   (designer `App.tsx`) so its "Sample data" note goes away.
6. Run `.\scripts\local-check.ps1 -ResetDatabase`. Merge when CI is green.
