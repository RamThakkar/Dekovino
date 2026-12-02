## 27 November 2026 — Simplified partner detail actions

- Kept Edit details as the visible primary action and grouped all secondary actions under More actions, with Access, Credentials and Record sections.
- Preserved renewal, revoke/restore, password setup/reset requests, login-email requests and the existing removal confirmation/linked-dealer guard. Applied consistently to Admin and Designer client/dealer details.
- Added keyboard menu navigation, Escape/outside dismissal and focus return, with responsive menu positioning and bundled Lucide icons.

## 27 November 2026 — Visible client demo password

- Added a visible Password (demo) field immediately beside the login email in Admin client details for every client record, using the prototype's Client@123 sample credential.
- The displayed sample is separate from setup/reset inputs, which continue to be discarded; no entered passwords are stored or exposed.

## 26 November 2026 — Complete prototype sample records

- Filled missing dealer/client dates, Brand IDs, contact details, codes, addresses and service areas with deterministic demo values; existing browser records are upgraded without replacing populated edits or uploaded proofs.
- Completed seeded promotion/range scopes, order amounts/brand/address details, brand dates/categories, enquiry catalogue names and design-request criteria. Added illustrative subscription records and exposed the existing supplied catalogue PDFs in the upload console.
- Filled missing management product metadata and provided labelled Customer demo dimensions/thickness/finish choices as a presentation layer; supplied catalogue rows and the 68-product inventory are unchanged.
- Corrected banner detail fields to show sequence, destination and expiry rather than product stock/finish fields; added a generic labelled sample proof for additional demo dealers.
- Verified 32 seeded sections have no missing-value labels or empty facts, legacy-edit preservation, responsive themes, product/cart/enquiry/auth flows, visualizer functions and existing cross-persona regressions.

## 26 November 2026 — Simplified dealer-directory client cards

- Reduced every client card in Admin and Designer dealer directories to the client name and available Brand ID(s). Removed Client ID, brand names, dealer counts and repeated association details from these cards.
- Kept search and navigation intact; unassigned placeholder IDs are omitted and missing IDs display Not assigned. Dealer counts remain in the selected client's dealer-list heading.

## 26 November 2026 — Shared management UI and demo completeness

- Added labelled mock ID-proof attachments for existing fictional dealers across Admin, Designer, Client and the Dealer account view, with preview/download and a migration that preserves uploaded files and edits.
- Replaced oversized partner-list CSV areas with shared, aligned 48px search/status/import/export controls and an on-demand CSV-format helper; applied to Client and Dealer management in both Admin and Designer.
- Refined shared tables with stable columns, visible grid lines, status badges, stacked brand metadata, consistent row actions and horizontal scrolling on narrow screens.
- Reused supplied category/brand/catalogue data and the existing Bravia PDF; added clearly marked, scoped demo catalogue/product choices where records are missing. Preview choices do not change the Customer catalogue.
- Verified all five browser comments, existing feedback flows, promotion interactions, and 65 related route/viewport combinations in light and dark mode.

## 25 November 2026 — Compact Client enquiry filter

- Moved Filter by Status above the enquiry list as a standalone control with a 220px dropdown and inline label on desktop, replacing the full-width panel toolbar.
- Kept 16px separation from the list, responsive mobile sizing, existing Lucide chevron and status-filter behavior.

## 25 November 2026 — Screenshot feedback completion

- Added a sortable Raised on column to Admin custom designs and View/Edit/Add dropdowns per user module, preserving View as a prerequisite for editing or adding.
- Added initial client password setup with confirmation and the existing reset flow; demo password inputs are validated and discarded.
- Added client/brand identity details and search across applicable partner and product directories; dealer tables in Admin and Designer sort names, IDs, status, access dates, brands and onboarding dates.
- Grouped Client, Product Category, Brand and Catalogue in Admin/Designer promotions, preserving dependent selections and resets.
- Shared dealer proof images now open in an enlarged preview across Admin, Designer and scoped Client records; Client remains read-only and reminders persist.
- Corrected Client enquiry-filter padding. Verified all ten screenshot comments, existing feedback regressions, promotion dropdowns, and responsive light/dark layouts at 390, 768 and 1440px; no browser page errors.

## 25 November 2026 — Promotion dropdown interaction

- Made dependent promo/range menus clickable with explicit prerequisite prompts instead of silently disabling Brand and Catalogue.
- Show matching catalogue choices and clear empty-state guidance while retaining client/category/brand scoping and dependent selection resets.

## 25 November 2026 — Shared dropdown icon spacing

- Routed every role-portal dropdown through a shared native select/Lucide control, including e-catalogues, client/dealer filters, promotions and request sorting.
- Standardized arrows to 18px, 14px edge inset and 48px reserved trailing space; preserved native keyboard behavior.
- Aligned the Admin native-select component to the same dimensions.
- Extracted the established Admin attachment/filename/Browse upload into a shared component for e-catalogues, catalogue images and dealer proof/CSV fields.
- Fixed the Customer visualizer surface-picker gutter and the mobile Dealer persona-switch arrow.
- Top-aligned form fields so upload helper text cannot stretch adjacent controls or misalign labels.

## 25 November 2026 — Compact workspace headings

- Standardized operational page titles across Admin, Designer, Client and Dealer to 26–32px with 1.25 line height and normal letter spacing.
- Preserved existing font families, semibold weight and section spacing.

## 24 November 2026 — Heading spacing cleanup

- Removed visible eyebrow labels consistently across the four role portals.
- Added a 24px gap below Admin secondary navigation for shared console headings.

## 24 November 2026 — Additional design-review feedback (white slides 3–28)

- Added client-first product/dealer navigation, e-catalogue PDF upload/download, Brand ID, available quantity and product discount fields.
- Added shared client/dealer forms, onboarding CSV without Brand, activation renewal, ordered client actions, local password setup/reset requests, persisted dealer proof images and cross-role visibility.
- Added Designer Discounted Range, dependent promotion eligibility, catalogue/product selection, fixed client Context and dealer import/export.
- Added View/Edit/Add module grants, role-aware controls, Dealer/Direct order tabs, expanded order facts/status, Raised on sorting, Client enquiry fields/filtering and password visibility controls.
- Kept existing catalogue storage, user edits, image bytes and the 4 Bravia / 64 unassigned sample split. Older product deep links retain their client context.
- Verification: all four role TypeScript checks and Vite builds; additional-feedback acceptance suite; brand-catalogue, review-feedback and visualizer_studio regressions. Review screenshots and the per-slide checklist accompany this change.
- This is a browser-local prototype update. No live authentication, message delivery or deployment was performed. Publishing remains a separate review step under the approved plan.

# Change log

## 23 November 2026 — Product headings and distinct thumbnails

- Removed trailing periods from Products landing, category/brand and design-library headings, including PVC Doors brands and Greenlam Laminates.
- Stopped applying shared brand/catalogue covers to every product. Range listings, related cards, detail pages, Wishlist, enquiry context and My space now use individually mapped images or named Product image pending placeholders; missing-image downloads are omitted.
- Preserved brand-level catalogue previews separately. Audited all 10 categories, 54 brand listings and 218 entries by image-content hashes: 94 distinct product images, 124 labelled pending entries, and no repeated product or brand thumbnails within the checked listings.
- Verified responsive light/dark layouts, pending/mapped image states, Wishlist retrieval, all 218 shared detail routes and existing product action regressions. Individual verified photos are still required for the 124 pending entries.

## 23 November 2026 — Consistent detail pages across all products

- Shared customer detail title utilities and action markup between individual designs and catalogue ranges: Wishlist/Share icons, secondary Visualize, pending finish status, quantity with primary Add to cart, and quieter enquiry/download actions.
- Enabled range quantity selection through sign-in and cart, and made saved catalogue ranges retrievable from Wishlist and counted in My space. Range quantity units remain subject to confirmation; image download appears only when a range image exists.
- Checked the shared hierarchy on all 218 current product/range routes. Verified range save/reopen/persistence, quantity/auth/cart/enquiry and 12 category/sample representatives at five widths in light/dark themes. Existing product-action and product-journey checks passed.

## 23 November 2026 — Discoverable saved ideas and My space

- Restored desktop Wishlist and Notifications header shortcuts; added Wishlist, Saved visualizations, Orders and Enquiries directly to the account dropdown.
- Renamed the mobile Account destination to My space and grouped the hub into Saved ideas, Your activity, and Account & support, with saved counts, image previews, and actual latest activity statuses.
- Moved profile details to a dedicated Account details page, retaining guest sign-in and existing browser-local records.
- Added dismissible save confirmations linking directly to Wishlist or Saved visualizations, including saved-room actions resumed after sign-in; saving products retains browsing position and keyboard focus.
- Verified guest/signed-in retrieval, saved-room/auth flows, account details, feedback, keyboard navigation and 12 light/dark responsive layouts from 320–1440px. Product-action regression checks also passed.

## 23 November 2026 — Customer product detail actions

- Grouped quantity with a filled Add to cart primary action; kept Visualize secondary and enquiry/download as labelled text actions. Clarified that price and availability are confirmed before payment.
- Moved Wishlist beside Share as matching 44px Lucide icon controls, with saved state, accessible labels, tooltips, persistence and keyboard focus.
- Replaced the finish dropdown with a status when finish details are pending; retained selection for supplied finish options and reduced the product title scale.
- Verified wishlist, quantity/cart, enquiry context, finish selection, visualizer/download links and light/dark layouts at 320–1440px.

## 23 November 2026 — Product spacing and dark primary actions

- Consolidated shared Product styling into one component spacing system across category/brand navigation, filters, gallery/list views, forms, details, confirmations, pagination and quick view.
- Replaced browser-default dropdown arrows with bundled Lucide chevrons, fixed right gutters and centred alignment; standardized icon-only targets to 44px and fields to 48px.
- Added workspace-width responsive filter layouts so labels do not collide with chevrons at intermediate desktop widths.
- Applied the approved deep-green (#176b50), white-label primary-button treatment in dark mode across Customer, Admin, Designer, Client and Dealer, with one shared stylesheet and explicit hover styling. Lighter green text/status accents remain separate.
- Added Product geometry and all-persona dark-primary regression checks.

## 23 November 2026 — Category card previews

- Added representative local images to all ten product category cards in Designer and Admin, reusing the existing Customer category imagery.
- Verified all images decode and checked light/dark layouts at mobile, tablet and desktop widths.

## 23 November 2026 — Category and brand product management

- Designer and Admin now manage products through Category → Brand → Products, with category/brand validation, scoped filters and contextual Back navigation.
- Assigned the four confirmed existing samples (104, 216, 607, B 506) to Bravia without duplication. Customer Laminates displays Bravia first and Supplied samples second; the fresh catalogue remains 68 products (4 + 64).
- Migrated existing browser data without resetting edits, uploaded images, statuses or explicit alternative brand mappings. Updated Customer brand filtering and visualiser sample scopes.
- Kept Client and Dealer unchanged and saved a pre-change rollback checkpoint.

## 21 November 2026 — Design review feedback

- Imported 68 supplied material samples, two catalogue PDFs and cover artwork; shared catalogue and banner management across Customer, Admin and Designer.
- Refined Designer Work desk, grouped navigation, material gallery, request padding/step alignment, illustrative room imagery and contextual Back navigation.
- Automatically mark Client enquiries Answered after valid replies; simplified Client and Dealer notification navigation and linked Dealer alerts to the corresponding orders.
- Standardised account menus and white logos in dark mode across all personas; improved responsive sidebar labels and notification focus states.
- Preserved rollback snapshots and recorded a complete feedback register in the parent project's docs/validation folder.
- Verified the browser feedback regression suite, 36 module routes at three viewport widths, all-persona theme switching and four React production builds.
- Recorded the owner's standing preference to publish approved website changes to the existing main link and include that link after each update.

Product specifications and production service integrations remain subject to client confirmation; the published application remains a prototype.
