## Additional feedback implementation · 24 November 2026

White slides 3–28 of the client review are implemented. Green-slide work is retained. Run the static `dist/` preview and use the existing persona switcher.

Shared partner records are migrated from existing Admin, Designer and Client demo stores on first use and saved under `dk-feedback-partners-v1` on mutation. Existing role keys are retained. Legacy products without explicit client ownership belong to the fictional Sample Surface Co. in management views; new products retain their chosen client. Older product bookmarks normalize that context without exposing another client's explicit record.

Catalogue PDFs (PDF only, 10 MB maximum) and dealer proof images (JPG/PNG/WebP, 12 MB maximum) persist in the existing IndexedDB asset store. Catalogue metadata, promotions and ranges use `dk-feedback-catalogues-v1`, `dk-feedback-offers-v1` and `dk-feedback-ranges-v1`. Browser-local reset events are visible in Admin through `dk-feedback-notifications-v1`; no email or real account change occurs. Entered setup passwords are validated and discarded.

Saving a Designer user in Admin applies that user's View/Edit/Add grants to the single Designer demo persona under `dk-designer-grants-v1`. Until explicit grants are saved, existing demo access is preserved. These are UI demonstration controls, not server-side authorization.

Validation: build Admin, Designer, Client and Dealer from their app directories. With `dist/` served at port 8765, run `NODE_PATH=client-ui/node_modules node tests/additional-feedback.cjs`. The acceptance test writes screenshots/results to the workspace outputs directory by default; set `DEKOVINO_EVIDENCE_DIR` to override. Existing brand/review tests now include the client navigation context and the current visualizer-link label.

# DEKOVINO frontend

## Dedicated Designer and Client demos · 17 November 2026

`designer-ui/` is the responsive in-house Designer workspace and builds to `dist/designer/`. It covers Admin-granted modules, custom-design handoff, catalogue and promotion maintenance, Client/Dealer records, enquiry/access visibility, and order nudges while explicitly denying user creation. See [Designer demo README](designer-ui/README.md).

`client-ui/` is the responsive Client company workspace and builds to `dist/client/`. It covers scoped Dealer activation, enquiry responses, Dealer-order monitoring, direct-order confirmation and simulated fulfilment, password recovery, and brand-verification notices. See [Client demo README](client-ui/README.md).

Both demos use fictional browser-local records and locally bundled Lucide icons. Authentication, email/SMS, payments, uploads, notifications, and fulfilment are simulations; no production service is connected.

## Dedicated Dealer demo · 17 November 2026

`dealer-ui/` is a dedicated responsive Dealer workspace. It covers assigned brand activation, availability and delivery-day confirmation, overdue requests, post-payment contact release, delivery scheduling, challan upload and completed orders using fictional browser-local records. `npm run build` writes `dist/dealer/`; **View as → Dealer** opens this build. See [Dealer demo README](dealer-ui/README.md). No real authentication, payment, notification, contact release or file upload service is connected.

## Isolated Admin shadcn demo · 14 November 2026

`admin-ui/` is a separate shadcn/Vite Admin design demo. `npm run build` from that folder writes `dist/admin/`; the Customer page's **View as → Admin** switcher opens it. It covers the documented Admin consoles with fictional browser-local records and simulated reminders. See [Admin demo README](admin-ui/README.md) and `../design/screens/admin-screen-specs.md` for scope, validation and gaps. Customer shopping logic remains separate. No shared production account or transaction service is connected.

## Demo persona switching · 14 November 2026

The customer page and the legacy role workspaces now have a compact **View as** control in the header. It links to Customer, Admin, Designer, Client, and Dealer demo views. The former Role previews navigation option and chooser screen have been removed; old `roles.html#roles` links open the Admin workspace. The control is presentation navigation, not authentication or a permission grant. The current customer page and legacy role workspaces still use separate browser-local records, so a customer order from the current page will not appear in the legacy Admin console. Customer shopping routes and saved local data remain in place when switching away and back.

## Navigation and shared design-system update · 12 November 2026

The current customer site now uses Home, Explore Products, E-Catalogues and Visualizer navigation, scoped listing tools, an immersive room visualizer with floating selectors and independent surface assignments, truthful promotion placements, and shared light/dark styles with semibold (600) as the maximum text weight. See [IMPLEMENTATION_REVIEW.md](IMPLEMENTATION_REVIEW.md) for the changes, content/service boundaries and repeatable validation. Customer sign-in and registration open in an accessible overlay and resume the current action without a separate authentication page. Earlier dated notes below are historical.

## Current customer prototype · 9 November 2026

`dist/index.html` is the redesigned customer site. It loads `customer.css`, `customer.js`, `mock-data.js`, and the shared Lucide `spaceIcons` helper in `icons.js`. Local Lora and Nunito Sans files, the supplied logo, sample images, room photograph, and Bravia PDF live under `dist/assets`. Run it with `python3 -m http.server 4173 --directory dist` from `website`.

The earlier multi-role local workflows remain at `dist/roles.html#roles`. They continue to use the legacy CSS and JavaScript stack and do not share customer records with the new prototype. See `../Deliverables/DEKOVINO-redesign-notes.md` for the new routes, interaction map, screenshot set, and unresolved service and data gaps. The historical notes below describe the prior frontend passes and should not be read as the current customer entry's architecture.

Run `python3 -m http.server 4173 --directory dist` from this directory. No installation or build step is needed.

## Scope
Responsive customer website: Home, Explore, Material Detail, Room Visualizer, Saved Designs, Selection and Catalogues. Search, combined filters, sorting, list/grid views, local wishlist, quantities, enquiry drafts, theme toggle and room-and-sample comparison board work in-browser. Four supplied design images are labelled by source reference; manufacturer specifications remain unverified. No fabricated product prices, IDs, dimensions, reviews, discounts or availability.

## Brand implementation
Brand guidelines v1: #1B6B4A action green, #1E3B30 Forest, #EAE0CE Sand, #F3F1EC Cream; Nunito Sans UI, Lora editorial; 4px spacing rhythm, 12px cards, pill buttons, 48px controls. Original supplied horizontal PNG is cropped only to remove transparent canvas; visible artwork proportions and colours are preserved with clear space in the header. Dark theme uses #5FC293 actions.

## Materials and limitations
Reviewed both Artifacts documents and the 24-page brand guide. References: Kyzo, IBO, Greenlam, Laminate Cloud, Royale Touche; Frikly homepage returned 403, so indexed category pages were reviewed. Four sample JPGs and a catalogue PDF are supplied in `Catalogue & Design samples`. The site uses optimized copies of those JPGs; their manufacturer metadata, finish, dimensions, availability and prices remain unverified. Approved room imagery, brand contacts, legal terms and service pricing are still needed. Interior image: https://images.unsplash.com/photo-1600210492486-724fe5c67fb0 (illustrative, not a product claim). Material previews use the supplied JPGs, with descriptive browsing names and original filename references. Google Fonts requires network access; local system font fallbacks remain usable.

Authentication/OTP, product APIs, inventory, dealer mapping, order management, payments, notifications, enquiry routing, secure room upload and professional visualization need backend integration. Local enquiry drafts are not transmitted. Admin, designer and client management described in requirements are separate operational applications and are not implemented as production dashboards here. The user's responsive requirement supersedes the spreadsheet's older 'No mobile web' note.

## Verification
Browser checked home at 390px, 689px and 1440px layouts; brand/image/font rendering; search narrowing to a single study; category filter; saved-design persistence; detail navigation; add-to-selection feedback; comparison table for two studies; enquiry form; room-board sample changes. Mobile hero spacing was refined after visual inspection. JavaScript syntax check passed. This is a frontend preview, not an end-to-end commerce service.

## Strict icon rule
Use Lucide exclusively for every interface icon and all future additions. Lucide v0.468.0 is bundled locally with its license. Shared SVG rendering preserves 2px strokes, sizes, spacing and accessible control labels. Dropdown chevrons are exported from the same Lucide definitions. No icon fonts are loaded. This explicit user instruction supersedes the original brand guide's suggested icon libraries. The supplied brand logo remains unchanged.

## Sample-led cleanup
Removed the repeated room promotion and redundant heading labels. Room and sample are displayed side by side, without a simulated wall overlay. Personal room upload is explicitly unavailable. The first visit to the new library preserves any old conceptual shortlist under `dk-legacy-shortlist`, starts a fresh selection and explains the change. Original sample files are retained unchanged; web copies are compressed.

## Client feedback update — 28 October 2026
Product detail pages now show the client-supplied size (8 × 4 ft / 2440 × 1220 mm), thickness (1.2 mm), Gloss (GL) finish, Matt (MT) and Suede (SF) alternatives, and original filename. Per-design edgeband availability was not supplied and remains to be confirmed. These details supersede the earlier unverified-specification notes above. No email was present in the workspace; the attached feedback supplied the specification values.

Quantity in sheets can be selected before adding a design; the stepper and input accept 1–999 and the cart preserves the chosen quantity. Repeated additions cannot exceed 999 per design. The room preview now applies the selected sample to a wall panel in the illustrative photograph. It is a conceptual application, with no claim of accurate pattern scale or finish. Catalogues includes three clearly labelled sample-copy entries pointing to the same supplied Bravia Acrylic PDF, with open/download links; these are not three distinct manufacturer catalogues. This supersedes the earlier sample-led cleanup description.

Validated in Chrome: quantity input and stepper, cart persistence, three PDF entries, successful PDF response, room material switching, no page errors, and no horizontal overflow on detail, catalogue and room pages at 390px. JavaScript syntax check passed.

## Flow and product review - 1 November 2026

Customer discovery now follows category → brand → catalogue → design → finish → actions. Only Laminates is available from supplied content. Bravia has one supplied Acrylic PDF; unassigned design images are deliberately kept in a separate, disclosed collection rather than falsely attributed to Bravia. Removed the obsolete parallel sample catalogue hierarchy and duplicate PDF entries.

Selected finishes persist locally and are retained as distinct selection lines, including independent quantity updates/removal. Enquiry drafts include design and selected finish and reuse previously entered local contact fields. Standalone room preview starts with a design-selection prompt; product-led previews retain product context. Corrected mobile header wrapping, nested-navigation active states, and multiplication signs incorrectly converted into close icons. Brand Lora / Nunito Sans and bundled Lucide are retained.

Browser checks: category → brand → catalogue → designs → detail; Matt finish added to selection and retained after reload; enquiry context and labelled fields; save/unsave; product room preview and standalone entry; search narrowing to one result; reset, alphabetical sort and list mode; cart removal/empty state. Inspected desktop and 390px mobile in light/dark; no horizontal overflow measured on mobile room preview and design list. JavaScript syntax passed. Test-created saved and cart entries removed afterwards.

Skills applied: Design Taste (hierarchy and rendered critique), UI/UX Pro Max (touch, form and state checks), Mengto No AI Design Slop (truthful catalogue content and removal of duplicate structures), Webapp Testing (inspect-first browser verification, using available browser Playwright locators).

This review does not implement backend authentication, live enquiries, order placement, dealer confirmation, payment, fulfilment or operational role portals. The preview exposes those limitations rather than simulating successful transactions. Full automated visual-gate and end-to-end service validation are not claimed.

## Spacing pass - 1 November 2026

Unified page gutters and vertical padding, heading-to-description gaps, compact breadcrumb rows, card padding and CTA separation, product actions, quantity controls, filter toolbar, empty states, room panels, enquiry forms and footer links. Fixed a tablet room-preview overlap caused by an aspect-ratio image exceeding its grid column. Route transitions now reset instantly to the top rather than leaving a new screen temporarily scrolled down.

Browser measured all 11 customer route variants at 390, 768 and 1440 widths with no page-width overflow. Visually reviewed brand cards before/after, desktop and mobile product details, mobile enquiry dialog/design library, tablet room preview before/after, desktop home and mobile footer/selection. No transaction data changed in this pass.

## All-role local workflow previews - 1 November 2026

`dist/workflows.js` and `dist/workflows.css` extend the customer UI with local Customer, Dealer, Client, Designer and Admin previews. Start at `#roles`. These are explicitly not secure multi-user portals and require no credentials. Records remain in the current browser. Accepted quotes stop at a payment-integration boundary; a separate TEST record permits delivery testing without claiming payment. Product catalogue mappings remain unassigned until explicitly confirmed. See `../Deliverables/DEKOVINO-role-workflow-handoff.md` for scope, test results, skills and production gaps.

## Brand discovery and PDF separation

Added a manually controlled four-surface-style carousel with a grid alternative, a separate brand/collection route, independently filtered product exploration, and a dedicated PDF library. Brand thumbnails are shown only for confirmed catalogue/style mappings; the supplied data identifies one brand, Bravia, and provides no approved brand logo assets. No additional brands or manufacturer associations were invented. Filters are encoded in the hash URL; product detail includes a return-to-results link, with session scroll/carousel restoration. Direct filtered-page loading was corrected to avoid legacy routes redirecting to categories.

Browser checked carousel movement, grid alternative, style narrowing to one design, product return preserving style, and all new sections at 390px without page-width overflow. Bravia PDFs expose separate open/download links and link back to filtered designs. Brand typography and Lucide-only icons remain unchanged. Product-discovery styles are an explicit interim interpretation pending the client's confirmed grouping and additional brand assets.

## Inspo-led visual refinement - 2 November 2026

Used Inspo recommend/search/get_screen to study catalogue composition. No Starbucks capture was available in the archive. Artek (https://artek.fi, captured 4 May 2026) informed image prominence and quieter navigation; its identity, fonts, imagery and palette were not copied. The client's Starbucks-inspired evergreen/mint direction and DEKOVINO Lora/Nunito typography remain authoritative.

Added a material-led mint discovery introduction, clearer active section navigation, tighter filter/card geometry, consistent photographic framing and mobile layouts. Home surface-style links now pass the chosen style in the URL instead of losing that context. Product exploration and PDF downloads stay separate. Only existing project imagery was used.

Verified style → filtered design → product → return-to-filtered-results in-browser. Checked home, brands, filtered designs, PDF library and collections at 390px without page-width overflow. Reviewed desktop discovery and mobile carousel screenshots. Syntax and whitespace checks passed. Skills applied: UI/UX Pro Max and Mengto No AI Design Slop, with browser verification. No production-service integration or new brand metadata is claimed.

## Delegated discovery decisions

Selected four consumer-facing surface-style groups (Woodgrains, Stone & marble, Solid colours, Abstract & fabric) and five curated brand references in every group: Greenlam, Merino, Royale Touche, Stylam and Milano by Merino. These are displayed as readable brand-name thumbnail tiles, not invented official logos. The same discovery shortlist is reused across groups, with explicit guidance to confirm each manufacturer's range; this is not a claim that every brand supplies every selected style. Official source URLs are stored in curated-brands.js. Supplied sample images remain unassigned and are never presented as these manufacturers' products. Bravia remains the supplied PDF brand. Product and PDF discovery remain separate.

## Dummy services and priority workflow completion — 2 November 2026

The user selected mock/dummy services. `dist/mock-completion.js` now extends the browser preview with:

- A fictional scenario loader in Admin → Platform management, preserving existing records. It creates two client/dealer/designer identities and assigned orders, an enquiry and a room request.
- Dummy customer OTP (`123456`), role identity selection, first-access password confirmation (passwords are neither stored nor transmitted), active/expiry checks, assigned order/enquiry/designer request views, and per-dealer activation.
- Explicit simulated payment failure/success. Success continues the same order through delivery scheduling and completion with required challan reference/file. No payment gateway or external notification is invoked.
- Admin order ownership assignment; additional fictional contact/company/GST/access-expiry fields and CSV export; editable product metadata and full-sheet/sample uploads.
- Dummy percentage/fixed/clearance quote reductions with original and final amounts. BOGO/free-shipping/bundle offers are recorded as informational terms, not automatically priced.
- Simulated paid room packages with expiry; a keyboard-operable rectangular hotspot editor, illustrative material overlay, returned visualization and customer notification.

Verified in the browser: payment failure retains unpaid status; simulated success → delivery scheduling → uploaded challan → Completed on the same order; first-access onboarding; generated JPEG visualization; client A cannot open client B's order; mobile designer/management/order pages at 390px have no horizontal overflow. No console errors observed during the final review. JavaScript syntax and whitespace checks pass.

`backend/server.py` is a separate, **unwired** SQLite/API foundation with hashed-password sessions, CSRF, scoped records, revocation and payment boundary checks. Six backend tests pass (`python3 -m unittest discover -s tests -v`). These tests do not turn the static preview into a secure production application. The deployed static site's records remain local to each browser; no cross-device database, real OTP, email/SMS, live payments, verified manufacturer inventory or background TAT worker is connected. Local TAT monitoring requires an open page. Full promotion eligibility rules, arbitrary catalogue/product CRUD and production access administration remain beyond this dummy implementation.

## Inspo workspace refinement — 3 November 2026

Used Inspo `recommend`, `search_screens` and `get_screen` for Branch Furniture (https://branchfurniture.ca/, archive captured 27 May 2026). Borrowed restrained hierarchy and useful whitespace as composition principles; retained DEKOVINO's existing green/mint tokens, Lora/Nunito typography, assets and Lucide renderer. Replaced stretched management card rows with individually collapsible sections, kept open state in the session, arranged larger data forms into responsive columns, clarified active workspace navigation including detail routes, and normalized section-heading typography and range controls. No transactional behavior changed.

## Client typography and catalogue feedback — 3 November 2026

Reduced shared UI weights from bold/extra-bold to semibold (600), retained regular (400) reading text and Lora display headings, and removed negative heading letter spacing. Applied the same hierarchy to navigation, buttons, cards, labels, filters, operational screens and footer. Brand font families, colours and Lucide-only icons are preserved.

Replaced the generic PDF symbol panel with a cover-led responsive catalogue feature, rendering the actual supplied PDF's first-page artwork (excluding blank margins). Verified its 40-page count with PDF metadata; no publication date or product associations were inferred. Open/download links use the original supplied PDF, and related-design links retain context. Fixed legacy initial routing that redirected a direct `#catalogues` visit to brands before the discovery layer loaded.

Used UI Typography and PDF skills, plus Inspo furniture-reference search for restrained editorial composition. Browser checked 10 customer/workspace routes at 390px with no horizontal overflow; verified the PDF library at 768px, desktop and dark mode. Cover loads at 800px; no browser console errors observed. JavaScript syntax and diff whitespace checks pass.


## Design-review feedback · 21 November 2026

The active Customer app and Admin/Designer portals now use the shared catalogue in `shared/catalogue-store.js` and `shared/CatalogueConsole.tsx`. The Customer ESM copy is `dist/catalogue-store.js`; keep it synchronized when editing the shared store. All three portals read the generated `dist/catalogue-seed.json`. Product/banner metadata uses `dk-shared-catalogue-v1`; uploaded image bytes use IndexedDB `dk-catalogue-assets`. Other persona records keep their existing storage keys. Changes synchronize within this browser origin, including open tabs; no production synchronization is implied.

The user-supplied Drive folder imports 68 surface samples, two PDFs and one artwork file. Rebuild assets with `python3 shared/import-catalogue.py` from this directory. That importer uses macOS `sips` and requires network access only for missing originals.

Designer Products and Banners support shared CRUD, draft/publication and persisted images. Requests use Ready to return, followed by Return to customer. The Designer bell opens actionable notifications. Client replies automatically mark enquiries Answered. Contextual return controls cover all five implemented personas.

Regression: `NODE_PATH=client-ui/node_modules node tests/review-feedback.cjs` with `dist` served on port 8765 (or set `DEKOVINO_TEST_URL`). Existing studio regression: `NODE_PATH=client-ui/node_modules DEKOVINO_TEST_URL=http://127.0.0.1:8765/ node tests/visualizer_studio.cjs`. Build Admin, Designer, Client and Dealer from their respective app directories.


## Category and brand product management · 23 November 2026

Designer and Admin Products open Category → Brand → Products. The shared catalogue seed carries category/brand directory metadata, and add/edit forms validate the association. Scoped list preferences and URL navigation preserve context. Four confirmed sample IDs (104, 216, 607, b-506) map to Bravia; the remaining 64 supplied samples remain unassigned. The existing catalogue storage key is retained with a one-time mapping revision, preserving user edits, uploads and explicit alternative mappings. Customer Laminates browsing shows Bravia first, Supplied samples second. These samples are not assigned to the Acrylic PDF without further confirmation.

`tests/brand-catalogue.cjs` covers the hierarchy, shared create/reassign/remove, image rendering, visualiser scopes and legacy-data migration. The pre-change archive is in the parent project's Deliverables/checkpoints/pre-brand-products-2026-11-23 directory.


## Shared controls and primary actions · 23 November 2026

Catalogue dropdowns use the native select element inside a shared Lucide ChevronDown wrapper: 48px field height, 14px chevron inset and 48px reserved trailing padding. The consolidated catalogue stylesheet sets 44px icon targets and consistent 8/12/16/24px spacing throughout the management journey. Workspace container queries stack filters when the available content width is narrower than the viewport suggests.

`shared/primary-buttons.css` is imported by all four React portals and copied to `dist/primary-buttons.css` for Customer. Keep these copies identical. Dark primary buttons use #176b50 with white text; accents retain their existing theme tokens. `tests/product-spacing.cjs` checks control geometry, text clearance, interactive layouts, native keyboard behaviour and primary colors across personas.
