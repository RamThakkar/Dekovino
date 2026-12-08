# Testing the API with Swagger

How to start the backend with sample data and try every Super Admin endpoint
before the frontend is wired.

## Start

```bash
docker compose -f deploy/local/docker-compose.yml up --build
# API + Swagger: http://localhost:8080/swagger
```

### Without Docker (your own PostgreSQL)

Needs the .NET 10 SDK and a PostgreSQL server you can sign in to. Redis and RustFS are not
needed. Run the setup script once with your connection string (it is saved in user
secrets), then start the API:

```powershell
.\scripts\setup.ps1 -NoData -ConnectionString "Host=localhost;Port=5432;Database=Dekovino;Username=postgres;Password=<your password>;"
dotnet run --project src\Backend\Hosts\Dekovino.Api --launch-profile https
```

Swagger: `https://localhost:7443/swagger`. Files are kept in
`src/Backend/Hosts/Dekovino.Api/.local-storage`. To start over, see
"Reset the local database" in [`getting-started.md`](getting-started.md).

### Docker for PostgreSQL, Redis and RustFS; the API from your machine

```bash
docker compose -f deploy/local/docker-compose.yml up -d --wait postgres redis rustfs
dotnet run --project src/Backend/Hosts/Dekovino.Api --launch-profile https -- --Storage:Provider=S3
```

In Development the API creates the database (EF Core migrations), syncs permissions,
creates the admin, then loads `src/Backend/Hosts/Dekovino.Api/Database/SampleData/sample-data.json`
(`Database:SeedSampleData`). Sample data loads only into a database with no
clients. To start over, see "Reset the local database" in [`getting-started.md`](getting-started.md).

New migrations are applied on the next start. A database created before the migrations
existed must be reset once; startup says so.

## Sign in

1. `POST /api/auth/login` with `{ "email": "admin@dekovino.local", "password": "ChangeMe!Dev12345" }`.
2. Copy `accessToken`, click **Authorize** in Swagger, paste it.
3. Tokens last 15 minutes; `POST /api/auth/refresh` with the `refreshToken` gives a new pair.

## Sample accounts (password `ChangeMe!Dev12345`, from `SampleData:Password`)

| Who | Sign in with | Role |
|---|---|---|
| Super Admin | `admin@dekovino.local` | Super Administrator (everything) |
| Alpha Design Surfaces | `alpha.admin@sample.dekovino.local` | Client Admin |
| Royal Laminates | `royal.admin@sample.dekovino.local` | Client Admin |
| Shree Laminates Mumbai (dealer) | `{ "mobile": "+919820011001" }` | Dealer |
| Delhi Plywood Centre (dealer) | `{ "mobile": "+919811033003" }` | Dealer |
| Priya Shah (client sales) | `priya.sales@sample.dekovino.local` | Client Sales, Products view, sales dashboard |
| Anil Kumar (employee) | `anil.ops@sample.dekovino.local` | Employee: overview, clients, dealers, orders |
| Meera Iyer (designer) | `meera.design@sample.dekovino.local` | Designer: products, custom designs |

Client accounts use the **Client portal** section of Swagger (`/api/client/...`); on the
Super Admin API they get 403. Dealers use the **Dealer app** section (`/api/dealer/...`)
and must change the sample password at first sign-in (see below). Anil's account
shows the User Management matrix in action: try an endpoint outside his modules.

## Client portal, in order

Sign in as `alpha.admin@sample.dekovino.local` (Client Admin of Alpha Design Surfaces),
click **Authorize** with that token, then:

| Screen | Try |
|---|---|
| Overview | `GET /api/client/overview`: dealers pending activation, enquiries awaiting reply, overdue dealer orders, direct orders to confirm |
| Brands | `GET /api/client/brands`: Alpha's 3 brands with product counts (no Royal brands) |
| Profile | `GET /api/client/profile` |
| Dealers | `GET /api/client/dealers?brandId=...`; on a pending dealer `POST /api/client/dealers/{id}/reminders`, then list again: `lastReminderAtUtc` is set. An active dealer gives 409. |
| Enquiries | `GET /api/client/enquiries?status=AwaitingClient`, `POST .../{id}/reply` with a short answer (400) and a full one, then `POST .../{id}/close` |
| Dealer orders | `GET /api/client/orders?route=Dealer`; on one awaiting the dealer `POST .../{id}/reminders` |
| Direct orders | `GET /api/client/orders?route=Direct&status=Placed`, `POST .../{id}/confirm` `{ "quantity": 2, "deliveryDays": 5, "total": 4500 }`; `POST .../{id}/status` `{ "status": "OutForDelivery" }` gives 409 until payment is recorded (Super Admin order console: status `PaymentDone`) |
| Notifications | `GET /api/client/notifications`: "Account created", the escalation and the login email notice; `POST .../{id}/acknowledge` |
| Requests to Admin | `GET /api/client/requests/kinds`, `POST /api/client/requests` `{ "kind": "contact-change-request", "note": "New sales number +91 98200 00000" }`; Super Admin sees it in `GET /api/notifications` |
| Isolation | Take an order or enquiry id of Royal (Super Admin lists) and call the client endpoint: 404 |

## Designer portal, in order

Sign in as `meera.design@sample.dekovino.local` (designer; work areas products and custom designs):

| Screen | Try |
|---|---|
| Work desk | `GET /api/designer/overview` |
| Request board | `GET /api/designer/design-requests?openOnly=true`: the living room request, In progress |
| Final image | `POST /api/files/uploads` `{ "purpose": "design-result", ... }`, PUT the file to the returned URL, then `PUT .../{id}/result` `{ "uploadKey": "..." }`: `isReadyToReturn` is true |
| Return | `POST .../{id}/return` (before attaching an image: 422) |
| Nudge | `POST .../{id}/nudge` on an open request |
| Assignment | As Super Admin, assign the bedroom request to Meera (`PUT /api/engagement/design-requests/{id}/designer`); she gets a notification, then `POST .../{id}/start` |
| Notifications | `GET /api/me/notifications` |

## Dealer app, in order

Sign in as Shree Laminates Mumbai: `POST /api/auth/login` `{ "mobile": "+919820011001", "password": "ChangeMe!Dev12345" }`.

| Screen | Try |
|---|---|
| First sign-in | The response has `passwordChangeRequired: true`; with that token `GET /api/dealer/orders` gives 403. `POST /api/auth/change-password` `{ "currentPassword": "ChangeMe!Dev12345", "newPassword": "<your own>" }` returns new tokens: **Authorize** with the new `accessToken`. Sign in with the new password from now on. |
| Access & brands | `GET /api/dealer/profile`: Bravia and Greenlam assigned, `activeBrandIds` empty, so `GET /api/dealer/orders` is empty. `PUT /api/dealer/brands/{brandId}` `{ "active": true }` for each. |
| Overview | `GET /api/dealer/overview` |
| Buy order requests | `GET /api/dealer/orders?stage=Requests`: the new order has no customer name, mobile or address yet. `POST .../{id}/confirm` `{ "quantity": 20, "deliveryDays": 3, "total": 5000 }` (without `total` on this unquoted order: 422) |
| Payment | As Super Admin, `POST /api/ordering/orders/{id}/status` `{ "status": "PaymentDone" }`; the dealer sees `order-paid` in `GET /api/me/notifications` |
| Pending fulfilment | `GET /api/dealer/orders?stage=Fulfilment`: contact details now show. `POST .../{id}/delivery-today` |
| Delivery challan | `POST /api/files/uploads` `{ "purpose": "delivery-challan", "fileName": "challan.pdf", "contentType": "application/pdf", "sizeBytes": ... }`, PUT the file to the returned URL, then `PUT .../{id}/challan` `{ "uploadKey": "..." }`: Delivered, with `challanUrl` |
| Completed orders | `GET /api/dealer/orders?stage=Completed` |

## Customer storefront and account, in order

The **Storefront** endpoints need no token.

| Screen | Try |
|---|---|
| Home | `GET /api/store/banners` (2 published), `GET /api/store/offers` (`IVORY10`, the Bravia range, `DOORSKIN5`) |
| Browse | `GET /api/store/categories`, `GET /api/store/brands` (Royale Touche is not active, so it's missing), `GET /api/store/catalogues` |
| Designs | `GET /api/store/products?finish=Suede`, `?search=BRV-1002`, `?sort=NameDescending`; the draft BRV-1003 never shows. `GET /api/store/products/filters` |
| Product page | `GET /api/store/products/{id}` for Walnut Grain: e-catalogue and related samples |
| Pincode | `GET /api/store/pincodes/400001` (served), `/560001` (not served) |
| Sign in | `POST /api/customer/auth/code` `{ "mobile": "+919876543210" }`, then `POST /api/customer/auth/verify` `{ "mobile": "+919876543210", "code": "123456", "acceptTerms": true }` (in Development every code is `123456`). **Authorize** with the `accessToken`. |
| Account | `PUT /api/customer/profile` `{ "name": "Riya Mehta" }`, `POST /api/customer/addresses` `{ "recipientName": "Riya Mehta", "recipientMobile": "+919876543210", "line": "12 Marine Drive", "pincode": "400001" }` |
| Wishlist | `PUT /api/customer/wishlist/{productId}`, `GET /api/customer/wishlist` |
| Cart | `PUT /api/customer/cart/{productId}` `{ "quantity": 12, "finish": "High gloss" }` for Ivory Gloss (BRV-1002), and `{ "quantity": 5 }` for Merino MER-3001 |
| Checkout | `POST /api/customer/checkout` `{ "address": { "recipientName": "Riya Mehta", "recipientMobile": "+919876543210", "line": "12 Marine Drive", "pincode": "400001" }, "acceptTerms": true }`: Ivory Gloss goes to Shree Laminates (dealer), Merino to Royal directly |
| Confirmation | As Shree (dealer app), `POST /api/dealer/orders/{id}/confirm` `{ "quantity": 10, "deliveryDays": 4, "total": 6000 }` (activate Bravia first). As Royal, `POST /api/client/orders/{id}/confirm` for the direct order |
| Make payment | `GET /api/customer/orders/{id}/payment?promoCode=IVORY10` (5400 to pay), then `POST /api/customer/orders/{id}/payment` `{ "promoCode": "IVORY10", "acceptTerms": true }` |
| Fake checkout | Sign `gatewayOrderId + "|" + gatewayPaymentId` (any id) with HMAC-SHA256 and the key `Payments:Fake:Secret` (`dev-only-fake-gateway-secret`), lower-case hex, then `POST /api/customer/payments/{paymentId}/verify` `{ "gatewayOrderId", "gatewayPaymentId", "signature" }`. The order is Payment done. `tests/Api/qa/steps.py` (`pay`) shows it in Python. |
| Enquiry | `POST /api/customer/enquiries` `{ "productId": "...", "question": "Is this available in 1 mm?", "contactConsent": true }`; Alpha sees it in `GET /api/client/enquiries` |
| Custom design | `POST /api/customer/packages/{id}/purchase` for "Professional custom design", verify the payment, then `POST /api/customer/design-requests` `{ "packageId": "...", "title": "Kitchen shutters" }` |

## What's loaded

- 10 product categories, 5 serviceable pincodes.
- 3 clients: Alpha (3 brands, 2 dealers, 5 products, 2 e-catalogues), Royal
  (2 brands, 1 dealer, 2 products) and Nova (pending activation, nothing else).
- 3 banners, 2 packages, 2 promo codes, 1 discounted range.
- 3 users, 2 designers, 2 dashboard grants.
- 6 orders in different states (quote pending, confirmed, out for delivery,
  delivered, and a direct order of each client waiting for confirmation), 3 design
  requests, 3 enquiries, 4 logged notices plus an "Account created" notice per client.
- Images and PDFs are generated and stored in local storage (the `.local-storage` folder, or RustFS under docker compose).

## A first pass, in order

| Area | Try |
|---|---|
| Overview | `GET /api/overview`: counts and the needs-attention list |
| Clients | `GET /api/partners/clients`, open one, `POST .../{id}/renew` on Nova, try `DELETE` on Alpha (409: it has dealers) |
| Dealers | `GET /api/partners/clients/{alphaId}/dealers`, `POST .../{id}/renew` on Gujarat Decor Hub |
| Brands | `GET /api/catalogue/clients/{alphaId}/brands`, activate Royale Touche, `GET /api/catalogue/brands/{id}/catalogues` |
| Products | `GET /api/catalogue/clients/{alphaId}/products?status=Published&sort=Newest` |
| Uploads | `POST /api/files/uploads` (purpose `product-image`), PUT the file to the returned URL, then create a product with `imageUploadKey` |
| Promotions | `GET /api/marketing/promo-codes`, `GET /api/marketing/discounted-ranges` |
| Packages | `GET /api/billing/packages` |
| Users | `GET /api/access/user-management/options`, `GET /api/access/user-management` |
| Designers | `GET /api/access/designers`, revoke and restore Kabir Rao |
| Dashboard access | `GET /api/access/dashboard-access` |
| Orders | `GET /api/ordering/orders?awaiting=Customer`, `PUT .../{id}/quote` on Neha Joshi's order, then `POST .../{id}/status` `{ "status": "Confirmed" }` |
| Payments | `GET /api/billing/queue?filter=QuotesPending` |
| Custom designs | `GET /api/engagement/design-requests?unassigned=true`, assign Meera to the wardrobe request |
| Enquiries | `GET /api/engagement/enquiries?openOnly=true` |
| Notifications | `GET /api/notifications/kinds`, `POST /api/notifications/requests` |

Errors come back as ProblemDetails with an `errorCode` and a `traceId`; the API
log line for the request has the same `traceId`.

## Please send back

Startup errors (the first lines of the stack trace), and for any failing request:
the endpoint, the request body, the response body and the log lines with its `traceId`.
