# DEKOVINO Admin demo

Owner: Codex · Status: draft, for design review · Version: 1 · Date: 2026-11-14
Sources: `docs/user-flows/admin-user-flow.md`, `Artifacts/Lamination ecommerce Platform - For Designer.xlsx`, `Artifacts/Lamination ecommerce platform_User story.docx`, project brand tokens. The Customer application and Customer shadcn preview are separate.

## Run and preview

From `website/admin-ui`, run `npm install` if dependencies are not present, then `npm run dev` for an isolated preview. `npm run build` writes the production demo to `website/dist/admin/`. From `website`, run `python3 -m http.server 4185 --directory dist` and open `http://127.0.0.1:4185/admin/`. The existing Customer page's **View as → Admin** link points to this build.

This app reuses source copies of the project's installed shadcn/ui Button, Card, Badge, Field, Input, Native Select, Checkbox, Textarea, Separator, and Empty components. It uses the locally bundled Lucide SVG library through the shared `spaceIcons` adapter. The shadcn CLI's registry lookup was unavailable offline, so no registry component was downloaded or overwritten.

## Navigation

The sidebar lists Clients, Platform, Users, Dealers, Buy orders, and Payments & subscriptions. Users opens User Management at `#users` and retains the designer access-control page at `#designers`. Notifications is in the top bar; Overview is a separate home link. Platform, Users, and Clients expose their pages as distinct links across the content area, with a subcategory menu on mobile. Existing hashes such as `#offers`, `#clients`, `#designers`, and `#packages` remain valid.

Promo codes use the existing local offer records. Discounted range has a separate local product/catalogue list. Client onboarding and management share the same local Client records. Payments & subscriptions shows the current order billing queue, configured package prices, and the pending gateway, purchase-order, invoice, and email services. No payment or subscription record is invented for the preview.

## Demo coverage

| Admin source flow | Demo screen or action |
|---|---|
| ADMIN-FLOW-001 | Admin landing via the presentation-only View as switcher; no credential screen |
| ADMIN-FLOW-002 | Products & catalogues: list, detail, add/edit/remove and media filename inputs |
| ADMIN-FLOW-003 | Banners: sequence, expiry, upload filename, edit/remove |
| ADMIN-FLOW-004 | Separate Promo codes and Discounted range pages; local offer editing and discounted product/catalogue entries |
| ADMIN-FLOW-005 | Custom designs: status/detail and local Designer reminder |
| ADMIN-FLOW-006 | Designers: account record, module grants, revoke/renew and local reset reminder |
| ADMIN-FLOW-007 | Separate Client onboarding/import and management/export pages; validity, revoke/renew, simulated login mail |
| ADMIN-FLOW-008 | Enquiry monitoring and dashboard access grants |
| ADMIN-FLOW-009 | Dealers: records, served pincodes, CSV import/export, revoke/renew |
| ADMIN-FLOW-010 | Orders: status/TAT, Client escalation, Dealer and End User nudges |
| ADMIN-FLOW-011 | Package price and validity editing under Platform; separate payment/subscription scope page marks integrations pending |

All records are fictional and saved under `dk-admin-demo-v1` in the current browser. **Reset demo data** restores the starting scenario. No account, message, payment, invoice, public product update, or cross-device transaction is created. Client/Dealer CSV import accepts up to 50 rows and requires the editor's mandatory fields (`name`, `email`, `brands` for Clients; `name`, `client`, `brand`, `mobile`, `pincodes` for Dealers). Headers use the editor field keys.

User Management has a table listing and Add User form with generated `USR-###` IDs, role-specific IDs, and multi-module Custom access. The masked password is checked for a 12-character minimum and discarded after form submission; it is never stored in the demo record. Default permission presets remain unavailable until the role policy is defined.

Select any user row in the User Management table to open its dedicated detail screen (`#users?user=USR-###`). Rows also open with Enter or Space when focused. Edit User updates the browser-local record and its Custom module grants; the generated User ID stays fixed. Passwords are never shown on the detail screen or edited in the demo.

## Known limits

The current Customer page, this Admin demo, and the older Designer/Client/Dealer preview do not share a live backend. Switching personas changes the view but does not transfer records between those applications. Product/catalogue mappings, promotion calculation, exact TAT, status transitions, credential provisioning, secure media storage, and notification delivery remain unresolved in `docs/user-flows/requirements-traceability.md` (D01–D10). This is a design review artifact, not an authenticated Admin portal.
