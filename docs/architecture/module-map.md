# Module map

Which backend module, endpoints and permission serve each frontend screen. Modules
are business areas, not personas: the Client and Dealer apps will call the same
modules with their own permissions. Status: **built**, *planned* (slice number).

All routes are under `/api` (`MapApiGroup`). Every list takes `pageNumber` and
`pageSize` (1 to 100; outside the range is a 400) and returns `{ items, totalCount, pageNumber, pageSize, totalPages, hasPrevious, hasNext }`.
Errors are ProblemDetails with `errorCode` (see [overview](overview.md#api-conventions-shared-building-blocks-use-them-in-every-module)).

## Super Admin

| Screen | Module | Endpoints | Permission | Status |
|---|---|---|---|---|
| Sign in | Access | `POST /auth/login` (`email` or `mobile` + `password`), `/auth/refresh`, `/auth/logout`, `GET /auth/me` | none / signed in | **built** |
| Onboard clients | Partners | `POST /partners/clients`, `POST /partners/clients/import` | `SuperAdmin.Clients.*` | **built** |
| Manage clients | Partners | `GET /partners/clients?search&status`, `GET/PUT/DELETE /partners/clients/{id}`, `POST .../{id}/renew`, `.../revoke`, `.../restore`, `PUT .../{id}/password` | `SuperAdmin.Clients.*` | **built** |
| Dealer management | Partners | `GET/POST /partners/clients/{clientId}/dealers`, `POST .../dealers/import`, `GET/PUT/DELETE /partners/dealers/{id}`, `renew`, `revoke`, `restore`, `password` | `SuperAdmin.Dealers.*` | **built** |
| Brand Management | Catalogue | `GET/POST /catalogue/clients/{clientId}/brands`, `GET /catalogue/brands/{id}`, `POST /catalogue/brands/{id}/activate`, `GET /catalogue/brands/{id}/catalogues` | `SuperAdmin.Brands.*` | **built** |
| (categories used by brands, products, offers) | Catalogue | `GET /catalogue/categories`, `POST`, `PUT /{id}` | signed in / `SuperAdmin.Categories.*` | **built** |
| File uploads (ID proofs, thumbnails, images, PDFs) | Storage | `POST /files/uploads` | per purpose (`Storage:UploadPolicies`) | **built** |
| Serviceable pincodes | Serviceability | `/serviceability/pincodes` | `SuperAdmin.Pincodes.*` | **built** |
| Products | Catalogue | `GET/POST /catalogue/clients/{clientId}/products?categoryId&brandId&catalogueId&status&group&search&sort`, `GET .../products/groups`, `GET/PUT/DELETE /catalogue/products/{id}` | `SuperAdmin.Products.*` | **built** |
| Banners | Catalogue | `GET/POST /catalogue/banners?status&search`, `GET/PUT/DELETE /catalogue/banners/{id}` | `SuperAdmin.Banners.*` | **built** |
| Upload e-catalogue | Catalogue | `GET/POST /catalogue/clients/{clientId}/e-catalogues?categoryId&brandId`, `GET /catalogue/e-catalogues/{id}` | `SuperAdmin.Catalogues.*` | **built** |
| Promo codes | Marketing | `GET/POST /marketing/promo-codes?clientId&status&search`, `GET/PUT/DELETE /marketing/promo-codes/{id}` | `SuperAdmin.PromoCodes.*` | **built** |
| Discounted range | Marketing | `GET/POST /marketing/discounted-ranges?clientId&status&search`, `GET/PUT/DELETE /marketing/discounted-ranges/{id}` | `SuperAdmin.DiscountedRanges.*` | **built** |
| Package prices | Billing | `GET/POST /billing/packages?search&isActive`, `GET/PUT/DELETE /billing/packages/{id}` | `SuperAdmin.Packages.*` | **built** |
| User Management | Access | `GET /access/user-management/options`, `GET/POST /access/user-management?role&search`, `GET/PUT /access/user-management/{id}` | `SuperAdmin.Users.*` | **built** |
| Designer access | Access | `GET /access/designers/work-areas`, `GET/POST /access/designers?search`, `GET/PUT/DELETE /access/designers/{id}`, `.../revoke`, `.../restore` | `SuperAdmin.Designers.*` | **built** |
| Dashboard access | Access | `GET /access/dashboard-access/dashboards`, `GET/POST /access/dashboard-access?clientId&dashboard&status&search`, `GET/PUT/DELETE /access/dashboard-access/{id}` | `SuperAdmin.DashboardAccess.*` | **built** |
| Order console | Ordering | `GET/POST /ordering/orders?route&clientId&dealerId&status&awaiting&overdue&search`, `GET /ordering/orders/{id}`, `PUT .../{id}/quote`, `POST .../{id}/status` | `SuperAdmin.Orders.*` | **built** |
| Payments & subscriptions | Ordering, Billing | `GET /billing/queue?filter=All\|QuotesPending\|PaymentActivity&search`, packages as above | `SuperAdmin.Payments.View` | **built**: GST tax invoices (list, PDF, monthly CSV; see [tax-invoices.md](tax-invoices.md)); subscriptions wait for the client |
| Custom designs | Engagement | `GET/POST /engagement/design-requests?status&designerId&unassigned&search`, `GET .../{id}`, `PUT .../{id}/designer`, `POST .../{id}/status` | `SuperAdmin.Designs.*` | **built** |
| Enquiries | Engagement | `GET/POST /engagement/enquiries?clientId&status&openOnly&search`, `GET .../{id}`, `POST .../{id}/reply`, `POST .../{id}/close` | `SuperAdmin.Enquiries.*` | **built** |
| Notifications (and every "Log … request" button) | Notifications | `GET /notifications/kinds`, `GET /notifications?recipient&kind&relatedType&relatedId&search`, `POST /notifications/requests` | `SuperAdmin.Notifications.View` / `.Add` | **built** (logged only; sending waits for a provider) |
| Overview | all modules | `GET /overview` | `SuperAdmin.Overview.View` | **built** |

`SuperAdmin.X.*` means three permissions: `X.View` for reads, `X.Add` for creates
and `X.Edit` for changes, removals and status actions. Every endpoint needs View
plus its action. These are what the User Management matrix grants.

## Client portal

Every client endpoint acts on the caller's own client: the client id comes from the
token's `tenant_id`, never from the request, and the tenant query filter hides every
other client's rows (an id of another client's record returns 404). A signed-in user
without a client gets 403. Each module serves its own client endpoints
(`ClientPortalEndpoints`) over the same services as Super Admin, so no business rule is
written twice.

| Screen | Module | Endpoints | Permission | Status |
|---|---|---|---|---|
| Sign in | Access | `POST /auth/login` with the company email | none | **built** |
| Operations overview | all modules | `GET /client/overview` (metrics and attention kinds from `Overview:Client`) | `Client.Overview.View` | **built** |
| Brand scope (overview), category → brand steps | Catalogue | `GET /client/brands?search` (categories, status, `productCount`) | `Client.Overview.View` | **built** |
| Company profile | Partners | `GET /client/profile` | `Client.Account.View` | **built** |
| Dealer activation | Partners | `GET /client/dealers?brandId&status&search`, `GET /client/dealers/{id}`, `POST /client/dealers/{id}/reminders` | `Client.Dealers.View` / `.Edit` | **built** (reminders logged only) |
| Customer enquiries | Engagement | `GET /client/enquiries?status&openOnly&search`, `GET .../{id}`, `POST .../{id}/reply`, `POST .../{id}/close` | `Client.Enquiries.View` / `.Edit` | **built** |
| Dealer orders | Ordering | `GET /client/orders?route=Dealer&dealerId&status&awaiting&overdue&search`, `GET .../{id}`, `POST .../{id}/reminders` | `Client.Orders.View` / `.Edit` | **built** (reminders logged only) |
| Direct orders | Ordering | `GET /client/orders?route=Direct...`, `POST .../{id}/confirm` `{ quantity, deliveryDays, total }`, `POST .../{id}/status` (after payment) | `Client.Orders.View` / `.Edit` | **built** (status list provisional) |
| Notifications | Notifications | `GET /client/notifications?pendingOnly`, `POST .../{id}/acknowledge` | `Client.Notifications.View` / `.Edit` | **built** |
| Reset password / change email or mobile (to Admin) | Notifications | `GET /client/requests/kinds`, `POST /client/requests` `{ kind, note }` | `Client.Account.View` / `.Edit` | **built** (Admin resets; no self-service, per the client) |

The roles get these permissions from `Access:UserRoles` (synced at startup):
**Client Admin** everything; **Client Sales** overview, dealers, orders; **Client Support**
overview, enquiries, orders (view). All three: notifications and requests to Admin.

**Rules**
- Direct orders: the company confirms a `Placed` order with the available quantity (up
  to the ordered one), the delivery estimate (`Ordering:MaxDeliveryDays`) and the total;
  the order becomes `Confirmed` and waits for the customer's payment. After payment it
  moves to one of `Ordering:FulfilmentStatuses` (`OutForDelivery`, `Delivered`).
  Payment itself is never set by the company. Dealer orders are confirmed by the dealer
  (dealer app).
- Reminders: dealers waiting for activation, and dealer orders waiting for the dealer.
  Each is a notice (`dealer-activation-reminder`, `dealer-follow-up`); lists show
  `lastReminderAtUtc`.
- Client notifications are notices for the client (`Recipient = Client`, `ClientId`):
  Admin's login email and escalation notices, "Account created" at onboarding, and
  "Password changed" when Admin sets the password.
- Enquiry answers need `Engagement:MinAnswerLength` characters (20).

Other modules log notices through `Notifications.Contracts.INotificationLog`.

## Designer portal

The designer signs in with the work email (`POST /auth/login`). The role gives the workspace
permissions; the work areas Admin grants (Designer access) give the Super Admin permissions
of the shared consoles, so products, banners, promotions, discounted ranges, clients,
dealers, orders and enquiries use the Super Admin endpoints above, limited to those areas.
The designer's own workspace:

| Screen | Module | Endpoints | Permission | Status |
|---|---|---|---|---|
| Work desk | all modules | `GET /designer/overview` (`Overview:Designer`: open requests, ready to return, overdue follow-ups; queue `my-design-request`, ready first) | `Designer.Workspace.View` | **built** |
| Request board | Engagement | `GET /designer/design-requests?openOnly&oldestFirst&status&search`, `GET .../{id}` (assigned to me only) | `Designer.Workspace.View` | **built** |
| Design in progress | Engagement | `POST /designer/design-requests/{id}/start` | `Designer.Designs.Edit` | **built** |
| Room hotspots | Engagement | `PUT /designer/design-requests/{id}/hotspots` `{ hotspots: [{ id, name, points: [{ x, y }], suggestedProductIds, pickProductId }] }` (fractions of the room photo; up to 20 hotspots of 3 to 40 corners, 8 suggestions): "Ready to return" | `Designer.Designs.Edit` | **built** |
| Final visualisation | Engagement | optional with hotspots: upload with purpose `design-result` (`POST /files/uploads`), then `PUT .../{id}/result` `{ uploadKey }`: "Ready to return" (`isReadyToReturn`). Return needs hotspots or this image | `Designer.Designs.Edit` | **built** |
| Return to customer | Engagement | `POST .../{id}/return`: Delivered (needs the final image); the customer gets `design-ready` | `Designer.Designs.Edit` | **built** |
| Nudge end user | Engagement | `POST .../{id}/nudge` (`customer-follow-up`) | `Designer.Designs.Edit` | **built** |
| Notifications (bell) | Notifications | `GET /me/notifications?pendingOnly`, `POST /me/notifications/{id}/acknowledge` (any signed-in user's own notices) | signed in | **built** |

- Assigning a designer (`PUT /engagement/design-requests/{id}/designer`) sends them
  `design-request-assigned` (WhatsApp, email, push): "a new request arrives on the
  designer's WhatsApp". Admin's "Log designer reminder" is
  `POST /engagement/design-requests/{id}/reminders` (`designer-reminder`).
- Status flow: Assigned → In progress → (final image attached: Ready to return) →
  Delivered. Admin's status change to Delivered also needs the final image.
- Designers can't create users (no `SuperAdmin.Users.*` work area) and can't confirm order
  quantities or deliveries (the orders work area is view only).

## Dealer app

Dealers use the mobile app only (the web app was removed; its API client stays in `@dekovino/api-client`). A dealer
signs in with the mobile number (`POST /auth/login` `{ mobile, password }`). The password
Admin sets is temporary (`Partners:DealerMustChangePassword`): the response says
`passwordChangeRequired: true` and that token carries no permissions until
`POST /auth/change-password` `{ currentPassword, newPassword }`, which returns full tokens
and ends the other sessions. Every list shows only the signed-in dealer's orders of brands
it has activated.

| Screen | Module | Endpoints | Permission | Status |
|---|---|---|---|---|
| First sign-in | Access | `POST /auth/change-password` | signed in | **built** |
| Overview | all modules | `GET /dealer/overview` (`Overview:Dealer`: need response, to fulfil, completed, overdue responses; queue `dealer-order`) | `Dealer.Workspace.View` | **built** |
| Access & brands | Partners | `GET /dealer/profile` (details, assigned brands, `activeBrandIds`), `PUT /dealer/brands/{brandId}` `{ active }` | `Dealer.Workspace.View`, `Dealer.Brands.Edit` | **built** |
| Buy order requests | Ordering | `GET /dealer/orders?stage=Requests` (placed, and confirmed awaiting payment), `GET /dealer/orders/{id}` | `Dealer.Workspace.View` | **built** |
| Confirm availability | Ordering | `POST /dealer/orders/{id}/confirm` `{ quantity, deliveryDays, total? }` (total only when the order has no quote); the customer gets `order-confirmed` | `Dealer.Orders.Edit` | **built** |
| Pending fulfilment | Ordering | `GET /dealer/orders?stage=Fulfilment` (paid, out for delivery); `POST .../{id}/delivery-today`: Out for delivery | `Dealer.Orders.Edit` | **built** |
| Delivery challan | Ordering | upload with purpose `delivery-challan` (PDF/JPEG/PNG, 2 MB, private), then `PUT .../{id}/challan` `{ uploadKey }`: Delivered, `challanUrl` | `Dealer.Orders.Edit` | **built** |
| Completed orders | Ordering | `GET /dealer/orders?stage=Completed` | `Dealer.Workspace.View` | **built** |
| Notifications (bell) | Notifications | `GET /me/notifications` (`order-paid`, `dealer-follow-up` reminders) | signed in | **built** |

- The customer's name, mobile and address stay hidden (null) until the order is paid.
- When Admin records the payment (`PaymentDone`), the dealer gets `order-paid` (WhatsApp, push).
- Orders of a brand the dealer hasn't activated don't appear; acting on one gives 409
  `ordering.brand_not_active`. Another dealer's order gives 404.
- Admin keeps the dealer's details, brands and pincodes; the app shows them read only.

## Customer web and app

Guests can browse the storefront without signing in. Saving, enquiring and ordering need a
customer account. The web storefront is `end-user-web`.

**Storefront** (open to guests, read only). Visible means a published product, of a brand that
is active and within its access period, of an active client, in an active category.

| Screen | Module | Endpoints | Status |
|---|---|---|---|
| Home | Catalogue, Marketing | `GET /store/banners` (published, not expired, in order), `GET /store/offers?kind&brandId` (valid promo codes and discounted ranges; a promo code's `name` is the code) | **built** |
| Categories | Catalogue | `GET /store/categories` (brand and product counts) | **built** |
| Brands | Catalogue | `GET /store/brands?categoryId&search&sort` (`Featured`: brands with an e-catalogue first, then A to Z; or `Name`) | **built** |
| E-catalogues | Catalogue | `GET /store/catalogues?categoryId&brandId&search` (PDF links) | **built** |
| Designs | Catalogue | `GET /store/products?categoryId&brandId&catalogueId&group&finish&discountedOnly&search&sort` (`Name`, `NameDescending`, `Newest`), `GET /store/products/filters?categoryId&brandId` (style groups, finishes) | **built** |
| Product page | Catalogue | `GET /store/products/{id}`: full sheet (`imageUrl`) and close-up (`thumbnailUrl`), finishes, size, discount, e-catalogue, related samples (`Catalogue:StoreRelatedProducts`) | **built** |
| Packages | Billing | `GET /store/packages` | **built** |
| Set pincode | Serviceability | `GET /store/pincodes/{code}` (`isServiceable`) | **built** |

Products have no list price: the dealer or client quotes the total when confirming an order
("Price on request"). A product shows its discount.

**Customer account.** Customers sign in with the mobile number and a one-time code. There is
no password. A new number registers on the first verification, after accepting the terms.

| Screen | Module | Endpoints | Permission | Status |
|---|---|---|---|---|
| Sign in / register | Customers | `POST /customer/auth/code` `{ mobile }`, then `POST /customer/auth/verify` `{ mobile, code, acceptTerms }`: tokens plus `isNewCustomer`, `profileComplete`. Refresh and sign out with `/auth/refresh` and `/auth/logout`. | open | **built** |
| Account details | Customers | `GET/PUT /customer/profile` `{ name, email }` (complete once the name is given) | `EndUser.Account.Manage` | **built** |
| Saved addresses | Customers | `POST /customer/addresses`, `PUT/DELETE /customer/addresses/{id}` (`isDefault`; the first is the default) | `EndUser.Account.Manage` | **built** |
| Wishlist | Customers | `GET /customer/wishlist`, `PUT/DELETE /customer/wishlist/{productId}` | `EndUser.Account.Manage` | **built** |
| Notifications | Notifications | `GET /me/notifications`, `POST /me/push-devices` | signed in | **built** |
| Cart | Ordering | `GET /customer/cart`, `PUT/DELETE /customer/cart/{productId}` `{ quantity, finish }` (one of the design's finishes) | `EndUser.Cart.Manage` | **built** |
| Checkout | Ordering | `POST /customer/checkout` `{ addressId \| address, acceptTerms }` | `EndUser.Cart.Manage` | **built** |
| My orders | Ordering | `GET /customer/orders?status`, `GET /customer/orders/{id}` (history, confirmed quantity and days, payment, challan) | `EndUser.Orders.Read` | **built** |
| Make payment | Ordering, Billing | `GET /customer/orders/{id}/payment?promoCode` (total, discount, payable, codes on offer), `POST /customer/orders/{id}/payment` `{ promoCode, acceptTerms }` (gateway session), `POST /customer/payments/{id}/verify` `{ gatewayOrderId, gatewayPaymentId, signature }` | `EndUser.Orders.Pay` | **built** |
| Enquiries | Engagement | `POST /customer/enquiries` `{ productId, question, contactConsent }`, `GET /customer/enquiries[/{id}]` | `EndUser.Enquiries.Manage` | **built** |
| Packages | Billing | `POST /customer/packages/{id}/purchase` (payment, then verify), `GET /customer/packages` (usable or used) | `EndUser.Designs.Manage` | **built** |
| Custom design | Engagement | `POST /customer/design-requests` `{ packageId, title, brief, referenceImageUploadKey }` (uses up a purchase), `GET /customer/design-requests[/{id}]` (hotspots once returned) | `EndUser.Designs.Manage` | **built** |
| My rooms (visualizer) | Engagement | `PUT /customer/design-requests/{id}/looks` `{ looks: [{ id, name, assignments: { hotspotId: productId }, savedAtUtc }] }` (returned rooms with hotspots; up to 20 versions) | `EndUser.Designs.Manage` | **built** |
| Feedback, data protection | Customers | `POST /customer/requests/feedback` `{ topic, note }`, `POST /customer/requests/data` `{ kind: Copy \| Delete, note }` (notices to Admin) | `EndUser.Account.Manage` | **built** |
| Visualizer | none | Room library, saved rooms and own-room upload wait for stakeholder question 33. Download and share happen in the app. | | *planned* |

**Checkout and routing.** Each design in the cart becomes its own order (stakeholder question 8)
for that design's client. The order goes to the client's dealer that is active, within its
access period, has the brand active and serves the pincode. When several dealers qualify, the
lowest dealer code wins (question 7). When no dealer qualifies, the client gets a direct order.
The pincode must be serviceable and the profile complete (name). The fulfiller gets
`order-request` (dealer) or `direct-order-request` (client).

**Payment.** The dealer or client confirms quantity, delivery days and the total, and the
customer gets `order-confirmed` with "Make payment" (`awaiting: Customer`). The customer:
1. Accepts the confirmed quantity.
2. Optionally applies a promo code. The code is the promo's name; it is valid for that client's
   product until its date. A percentage takes that share, an amount takes that many rupees, and
   the condition is shown but not enforced (question 19).
3. Pays online (card or UPI; there is no COD).

Billing records each payment (`Payment`, code `PAY-…`), opens the gateway session and verifies
the checkout or the signed webhook (`POST /payments/webhook`). Billing then hands the captured
payment to the selling module (`IPaymentTarget`): the order moves to Payment done, the dealer
gets `order-paid` and the customer gets `payment-received`. A package purchase becomes usable
once. Super Admin lists payments at `GET /billing/payments`.

**Private photos and designs.** The room photo a customer uploads (purpose `design-reference`)
and the designer's final visualisation (purpose `design-result`) are private files: a private
prefix, KMS-encrypted on S3, and reachable only through 15-minute signed links. An upload can
be attached only by the account that uploaded it. The API hands out links by this rule
(`DesignRequest.IsReferenceVisibleTo` and `IsResultVisibleTo`):

| Viewer | Room photo | Final visualisation |
|---|---|---|
| The customer who raised it | yes | once returned (Delivered) |
| The assigned designer | yes | yes |
| Admin, other designers, employees | no (`hasReferenceImage` only) | no (`hasResultImage` only) |
| Other customers | the request is not found (404) | the request is not found (404) |

The "design ready" notice goes to that customer only (in-app, push, WhatsApp to their number).
Requests staff enter themselves (no customer account) stay visible to staff.

**Tenants.** Customers have no tenant. Their reads use explicit cross-client specifications
filtered by the customer account. Writes into a client's data (an order, an enquiry, a payment
on an order) enter that client with `ITenantScope` for that step only. A caller that has a
tenant can't use it.

- Sign-in codes (`Customers:Otp`): 6 digits, valid 5 minutes, 5 wrong tries, 30 seconds
  between sends, 5 per number per hour. Only a hash is stored. The code is sent in the
  background through the in-memory message queue (`Messaging:Queue`), never through the
  notice log, by SMS (DLT text in `Customers:Otp:Message`) or WhatsApp (`WhatsAppTemplate`).
  In Development every code is `Customers:Otp:FixedCode` (`123456`); startup fails if that
  is set anywhere else.
- Customer accounts have no tenant and get the role in `Access:CustomerRole` (not in User
  Management). Their user name is `customer.` plus the mobile, so a dealer's number can also
  be a customer.

## How the screens map to the API

**Clients**
- Status is `PendingActivation` (no access end date yet), `Active` or `Revoked`;
  `isAccessExpired` is true once `accessValidTill` has passed (business calendar,
  `Platform:UtcOffsetMinutes`). The portal's "Pending activation" label is `PendingActivation`.
- Onboarding with `password` creates the client's sign-in (user name = email, role
  `Partners:ClientRole`). Imported clients get an account without a password; set
  one with `PUT /partners/clients/{id}/password`.
- "Renew Activation" is `POST .../renew { accessValidTill }` (today or later) and
  makes the client Active. Revoke/restore also disable/enable the sign-in and end sessions.
- Remove is refused (409 `partner.client_has_dealers`) while the client has dealers.
- ID proof: upload with purpose `client-id-proof`, send `idProofUploadKey`;
  the detail returns a short-lived `idProofUrl`.
- CSV: the portal parses the file and posts `{ rows: [...] }` (1 to
  `Partners:ImportMaxRows`). All rows are created or none; errors are keyed
  `rows[3].email`. Export is the list endpoint.

**Dealers**
- Belong to one client (tenant). `brandIds` must be that client's brands
  (Catalogue); imports give brand names. `servicePincodes` is a list of 6-digit codes.
- Sign-in by mobile (`POST /auth/login { mobile, password }`), role `Partners:DealerRole`;
  `password` on onboarding is optional.
- Mobile numbers are unique across dealers and accounts; codes are `DLR-0001`.

**Brands**
- New brands are `PendingActivation`; `activate` with a date of today or later
  makes them `Active`; past the date they show as `Expired` (derived).
- Name is unique per client; at least one active category.
- Thumbnail: upload with purpose `brand-thumbnail`, send `thumbnailUploadKey`;
  responses carry the CDN `thumbnailUrl`.

**Products**
- Placement: client → category → brand (the brand must cover the category) →
  optional e-catalogue of the same client, category and brand. Changing category
  or brand means sending a matching `catalogueId` (or none).
- `designCode` (the portal's sample/source code) is unique per client. `group`
  defaults to `Catalogue:DefaultProductGroup`; `finishes` is a list (max
  `Catalogue:MaxFinishesPerProduct`); `quantity` is 0 or more.
- Discount: `discountType` `Percentage` (0–100) or `Amount` (0 or more) with
  `discountValue`; same rules as promo codes later (shared `Discount` value).
- `status` `Draft` or `Published`; delete is a soft delete (the portal's "Removed").
- Images: purpose `product-image`; `imageUploadKey` required on create, optional on
  edit; optional `thumbnailUploadKey`. Responses carry CDN `imageUrl`/`thumbnailUrl`.
- `sort`: `Name` (default), `Newest`, `DesignCode`.

**Banners** (storefront, platform-wide)
- `sequence` 1 or more (display order), `link` must match `Catalogue:BannerLinkPattern`
  (internal routes such as `#catalogue`), empty `actionLabel` uses
  `Catalogue:DefaultBannerAction`, `expiresOn` not in the past. `status` filter and
  responses use `Draft`, `Published` or `Expired` (derived).

**E-catalogues**
- Upload the PDF (purpose `e-catalogue`, 10 MB), then `POST { categoryId, brandId, uploadKey, name? }`.
  `downloadUrl` downloads the file under its name; `productCount` is the Designs column.

**Promo codes and discounted ranges** (one model, `kind` differs)
- Eligibility: `clientId`, `categoryId`, `brandId`, `productId` (required) and
  `catalogueId` (optional for promo codes, required for ranges). The product and
  e-catalogue must belong to the chosen client, category and brand (checked by
  Catalogue through `ICataloguePlacements`). The client can't change on edit.
- `discountType` `Percentage` (0–100) or `Amount`, `discountValue`, `validTill`
  (today or later), optional `condition` text. `status` is `Active` or `Expired`
  (derived from `validTill`). Names are unique per client and kind.
- Responses include the names of client, category, brand, product and e-catalogue.
- As in the portal: saving a promotion does not change checkout prices yet;
  stacking and eligibility rules wait for the client's decision.

**Packages**
- `name` (unique), `price` (> 0, currency `Billing:Currency`), `validityDays`
  (1 to `Billing:MaxPackageValidityDays`), `isActive`. The Payments screen's package
  list uses the same endpoint.

**User Management**
- Roles come from `Access:UserRoles` (Client Admin, Client Sales, Client Support,
  Dealer, Employee, Designer), each with a kind that decides the role ID: a client
  code (`CLI-0001`, sets the user's client), a dealer code (`DLR-0001`, sets the
  dealer's client) or an employee ID (unique per role). Roles may carry base
  permissions (Employee and Designer get platform scope).
- The matrix rows come from `Access:PortalModules`; each View/Add/Edit tick grants
  its configured permissions. Saving replaces the user's grants for matrix
  permissions only, ends their sessions, and follows the access rules (no
  self-edits; only platform staff or holders can grant a permission). Add or Edit
  without View is rejected. Rows for Order console, Payments, Custom designs and
  Enquiries arrive with slices 5 and 6.
- Password on create follows `IdentityPolicy`; edits don't change passwords.

**Designer access**
- Designers are users with `Access:DesignerRole`; they also show in User Management.
- Work areas come from `Access:DesignerWorkAreas` (products, banners, discounts,
  clients, dealers); each grants its permissions. Revoke/restore disables or
  enables sign-in (and ends sessions); remove deletes the account.
- Email and password are optional; without them the designer can't sign in yet.

**Dashboard access**
- Grants a client user (a Client-kind role) one dashboard from `Access:Dashboards`
  until `validTill` (today or later). One grant per user and dashboard; `status`
  is `Active` or `Expired` (derived). Codes `ACC-0001`.

**Orders**
- `route` `Dealer` (needs a dealer of the client) or `Direct`. One product per
  order, with its name, design code and brand stored as ordered.
- `status`: `Placed` → `Confirmed` → `PaymentDone` → `OutForDelivery` → `Delivered`.
  Forward only (steps may be skipped); `PaymentDone` needs a quote. Each change is
  kept in `history` with who and an optional note.
- `total` empty = "Quote pending"; `PUT .../quote` sets it until payment.
- `awaiting` (derived): the fulfiller (Dealer or Client) while placed, confirmed
  without a quote, or paid; the Customer while confirmed with a quote; None once
  out for delivery.
- `isOverdue`: longer in the current status than `Ordering:TurnaroundHours:<Status>`
  (provisional values until the client sets TAT rules).
- `POST /ordering/orders` records an order; the customer and dealer apps will
  place orders through the same use case.

**Custom designs**
- Status `New` → `Assigned` (when a designer is set) → `InProgress` → `Delivered`;
  `Cancelled` from any open state. The designer must be an active user with
  `Access:DesignerRole` (checked through `Access.Contracts.IDesignerDirectory`).
- Optional reference image (purpose `design-reference`, private) and package id.

**Enquiries**
- Per client. `AwaitingClient` → `Answered` (reply) → `Closed`. Super Admin views
  them; the reply endpoint is for the client app.

**Notifications**
- Request kinds are configuration (`Notifications:RequestKinds`: key, label,
  recipient, text template). The portal's buttons map to: `password-reset-request`,
  `login-email-request`, `client-escalation`, `dealer-follow-up`,
  `customer-follow-up`, `designer-reminder`. Send `{ kind, subject, recipientName?,
  relatedType?, relatedId?, note? }`; the related record's history can be read with
  `?relatedType=order&relatedId=...`. Every notice is `Logged`; nothing is sent.

**Overview**
- Each module reports metrics and "needs attention" items (`IOverviewProvider`);
  `Overview:Metrics` picks and orders the counts (orders awaiting action, open
  enquiries, design requests, dealers pending activation, overdue orders, clients
  pending activation). Attention items: overdue orders, open design requests,
  enquiries awaiting a reply (oldest first, `Overview:AttentionLimit` each).

## Codes

Human codes come from database sequences, formatted by `Codes:<kind>`
(`client` → `CLI-0001`, `dealer` → `DLR-0001`, `brand` → `BRD-0001`, `product` → `PRD-00001`, `banner` → `BAN-0001`, `e-catalogue` → `CAT-0001`, `promo-code` → `PRM-0001`, `discounted-range` → `RNG-0001`, `package` → `PKG-001`, `dashboard-grant` → `ACC-0001`, `order` → `ORD-00001`, `design-request` → `REQ-0001`, `enquiry` → `ENQ-0001`). Primary keys are GUIDs.
