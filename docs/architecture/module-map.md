# Module map

Which backend module, endpoints and permission serve each frontend screen. Modules
are business areas, not personas: the Client and Dealer apps will call the same
modules with their own permissions. Status: **built**, *planned* (slice number).

All routes are under `/api` (`MapApiGroup`). Every list takes `pageNumber` and
`pageSize` (max 100) and returns `{ items, totalCount, pageNumber, pageSize, totalPages, hasPrevious, hasNext }`.
Errors are ProblemDetails with `errorCode` (see [overview](overview.md#api-conventions-shared-building-blocks-use-them-in-every-module)).

## Super Admin

| Screen | Module | Endpoints | Permission | Status |
|---|---|---|---|---|
| Sign in | Access | `POST /auth/login` (`email` or `mobile` + `password`), `/auth/refresh`, `/auth/logout`, `GET /auth/me` | none / signed in | **built** |
| Onboard clients | Partners | `POST /partners/clients`, `POST /partners/clients/import` | `SuperAdmin.Clients.Manage` | **built** |
| Manage clients | Partners | `GET /partners/clients?search&status`, `GET/PUT/DELETE /partners/clients/{id}`, `POST .../{id}/renew`, `.../revoke`, `.../restore`, `PUT .../{id}/password` | `SuperAdmin.Clients.Manage` | **built** |
| Dealer management | Partners | `GET/POST /partners/clients/{clientId}/dealers`, `POST .../dealers/import`, `GET/PUT/DELETE /partners/dealers/{id}`, `renew`, `revoke`, `restore`, `password` | `SuperAdmin.Dealers.Manage` | **built** |
| Brand Management | Catalogue | `GET/POST /catalogue/clients/{clientId}/brands`, `GET /catalogue/brands/{id}`, `POST /catalogue/brands/{id}/activate` | `SuperAdmin.Brands.Manage` | **built** (catalog list per brand: *slice 2*) |
| (categories used by brands, products, offers) | Catalogue | `GET /catalogue/categories`, `POST`, `PUT /{id}` | signed in / `SuperAdmin.Categories.Manage` | **built** |
| File uploads (ID proofs, thumbnails, images, PDFs) | Storage | `POST /files/uploads` | per purpose (`Storage:UploadPolicies`) | **built** |
| Serviceable pincodes | Serviceability | `/serviceability/pincodes` | `SuperAdmin.Pincodes.Manage` | **built** |
| Products, Banners, Upload e-catalogue | Catalogue | | | *slice 2* |
| Promo codes, Discounted range | Marketing | | | *slice 3* |
| Package prices | Billing | | | *slice 3* |
| User Management, Designer access, Dashboard access | Access | | | *slice 4* |
| Order console, Payments & subscriptions | Ordering, Billing | | | *slice 5* |
| Custom designs, Enquiries, Notifications, Overview | Engagement, Notifications | | | *slice 6* |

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

## Codes

Human codes come from database sequences, formatted by `Codes:<kind>`
(`client` → `CLI-0001`, `dealer` → `DLR-0001`, `brand` → `BRD-0001`). Primary keys are GUIDs.
