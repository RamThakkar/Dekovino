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
| Brand Management | Catalogue | `GET/POST /catalogue/clients/{clientId}/brands`, `GET /catalogue/brands/{id}`, `POST /catalogue/brands/{id}/activate`, `GET /catalogue/brands/{id}/catalogues` | `SuperAdmin.Brands.Manage` | **built** |
| (categories used by brands, products, offers) | Catalogue | `GET /catalogue/categories`, `POST`, `PUT /{id}` | signed in / `SuperAdmin.Categories.Manage` | **built** |
| File uploads (ID proofs, thumbnails, images, PDFs) | Storage | `POST /files/uploads` | per purpose (`Storage:UploadPolicies`) | **built** |
| Serviceable pincodes | Serviceability | `/serviceability/pincodes` | `SuperAdmin.Pincodes.Manage` | **built** |
| Products | Catalogue | `GET/POST /catalogue/clients/{clientId}/products?categoryId&brandId&catalogueId&status&group&search&sort`, `GET .../products/groups`, `GET/PUT/DELETE /catalogue/products/{id}` | `SuperAdmin.Products.Manage` | **built** |
| Banners | Catalogue | `GET/POST /catalogue/banners?status&search`, `GET/PUT/DELETE /catalogue/banners/{id}` | `SuperAdmin.Banners.Manage` | **built** |
| Upload e-catalogue | Catalogue | `GET/POST /catalogue/clients/{clientId}/e-catalogues?categoryId&brandId`, `GET /catalogue/e-catalogues/{id}` | `SuperAdmin.Catalogues.Manage` | **built** |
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

## Codes

Human codes come from database sequences, formatted by `Codes:<kind>`
(`client` → `CLI-0001`, `dealer` → `DLR-0001`, `brand` → `BRD-0001`, `product` → `PRD-00001`, `banner` → `BAN-0001`, `e-catalogue` → `CAT-0001`). Primary keys are GUIDs.
