# DEKOVINO navigation and design-system update

Implemented in the existing static application on 12 November 2026. No deployment performed.

## Architecture and preserved behavior

The customer application remains `dist/index.html` and `dist/customer.js`, with hash routing, shared Lucide `spaceIcons`, existing catalogue/range data, and browser-local cart, account, orders, enquiries and visualizations. There is no build step. The existing operational previews remain in `dist/roles.html`: Customer, Dealer, Client, Designer and Admin. Their demo identities and records remain separate from the customer application. The Python backend remains a separate, unwired foundation.

## Delivered changes

- Desktop and mobile navigation: Home → Explore Products → E-Catalogues → Visualizer. Account, pincode, search, cart and theme utilities retain their existing entry points. Mobile account access remains visible.
- Category → category-specific brands → scoped products/source ranges. Home is included in breadcrumbs. Existing hash routes and legacy category/brand aliases remain valid.
- Brand listings now have a search form, A–Z/Z–A sorting, data-derived multiple-choice filters, active filters, result counts and reset. Search/filter/sort values live in the URL and travel to details and back. Existing scroll restoration remains in use. Filters do not invent unavailable price, colour, date or finish metadata.
- Standalone E-Catalogues navigation, search, brand/category filters, cover cards and the supplied PDF's existing open/download actions. Unmapped samples remain explicitly separate from the PDF.
- Visualizer: immersive full-room canvas with floating room-type and image panels, a category/brand material browser, live search, style/finish/shortlist filters and independent surface hotspots. The selectors retain the same room/category/brand/product model. Defaults allow immediate public sample previews. Each room retains its own surface assignments on switching and refresh.
- Room application, composition download, wishlist/shortlist, selected-product details/cart, custom upload and prototype sign-in return are retained. Product-led entry preselects the supplied sample. Saving a room retains every assigned surface, and reopening restores the composition. Guest painting is public; saved-room, cart and upload actions preserve their prototype sign-in requirements.
- Promotions section immediately follows Explore Products. A featured carousel placement uses the same offer source. The user-requested sample Greenlam offer is explicitly marked Preview only, uses DEMO10, and opens the scoped brand listing. It is not redeemable. Verified production offers are still not supplied. The old laminate CTA is absent.
- New shared `design-system.css`: restrained responsive type scale; maximum weight 600 including native `strong`/`b`; existing Merriweather/Outfit faces retained; Latin heading ligatures disabled; warm light surfaces; layered charcoal dark surfaces; semantic action/foreground colours; common spacing, control, radius, border and focus tokens. Both customer and operational entries load the foundations.
- No new icon library. All added interface icons use the locally bundled Lucide library through `spaceIcons`.

## Content and service boundaries

1. The gallery now contains five illustrative photographs across four room types: the existing living room, two Bedroom scenes, Kitchen and Office. Each has an explicit room-image selection and a conceptual surface region. Four unassigned laminate textures remain available. These are conceptual sample applications, not calibrated product renders.
2. Public manufacturer source ranges are discovery records, not orderable SKUs or verified textures. Selecting a brand without mapped textures shows an unavailable preview state with a path to its product/range listing. “Unassigned samples” is a disclosed separate sample-library option, not a fabricated manufacturer.
3. The PDF library now contains the supplied Bravia Acrylic PDF and links to official Greenply PVC/WPC, Royale Touche Acrylic and Action TESA Product Gallery PDFs. The added covers are rendered from their actual first pages. Only the supplied local Bravia PDF advertises a direct download; the other cards open the original manufacturer files. No individual sample/product assignments were invented.
4. The sample Greenlam promotion was explicitly requested for this preview and is not a live brand offer. There are no verified production promotions. Future `dkData.promotions` records require `id`, active `status`, actual `categoryId` and `brandId`, `title`, and either valid mapped `productIds` or explicit `appliesToWholeBrand: true`. Optional description, code, image and start/expiry dates are supported. Expired/future offers, missing eligibility and invalid brand/product mappings are excluded. Eligibility is retained in destination listings. This is display/discovery support, not checkout redemption.
5. All existing customer registration, payments and dealer/designer handoffs remain browser-local demonstrations. Operational role records remain separate. This update does not establish production authentication, cross-device records, inventory, OTP, payment, real notifications, or admin-to-customer offer publication.
6. Chrome is available for browser verification. Safari and Firefox visual checks have not been performed. Source-linked external manufacturers were preserved from the existing verified dataset, not re-audited for availability in this change.

## Validation

Run the static preview from `website`:

```sh
python3 -m http.server 4184 --directory dist
```

Browser regression script: `tests/customer_browser.cjs`. It requires Playwright and installed Chrome; set `DEKOVINO_TEST_URL` to override `http://localhost:4184/`. Run using a Node environment with Playwright available. All browser test records are isolated to the test browser context and not project data.

The suite checks navigation order, scoped search/sort/filter combinations, detail returns, PDF response, visualizer step sequence, unsupported textures, authentication return, session refresh, incompatible selections, semibold weight limits, responsive overflow across ten customer routes at 320/375/768/1024/1440/1920 in both themes, numeric text/action/boundary contrast, offer eligibility, and existing role screens. The separate backend suite is `python3 -m unittest discover -s tests -v`.

Final results: the complete customer/role browser suite passed with no page errors or measured horizontal overflow; the numeric contrast assertions passed; all six backend tests passed; JavaScript syntax and diff-whitespace checks passed. Visually reviewed the desktop homepage, dark category grid and mobile brand listing. These checks cover the local prototype and do not certify production services or cross-browser parity.

## Browser-comment refinement · 12 November 2026

The earlier two-column wizard presentation has been superseded by the user-requested CenturyPly Design Navigator interaction pattern: a viewport-filling room photograph, floating room and material selectors, independently editable surfaces, fullscreen/hide-controls actions, undo, per-surface clearing, reset, download and saved compositions. The DEKOVINO logo, colours, semantic themes, semibold maximum and Lucide-only icons remain authoritative. Mobile uses a material bottom sheet and a room-picker overlay.

Selected room images, their conceptual surface regions, saved previews, shared links and exported images now travel together. New photographs are stored locally for reliable previews. The additional catalogue sources and room-photo provenance are listed in `ASSET_SOURCES.md`.

`tests/browser_feedback.cjs` verifies the catalogue and sample-offer refinements. `tests/visualizer_studio.cjs` verifies the latest visualizer: independent surface assignments, live search/filter/shortlist combinations, room switching, refresh, undo/reset/clear, composition export, fullscreen, details, sign-in return, saved-composition reopening, mobile selectors and 320–1920px overflow/weight checks in both themes.

## Visualizer reference implementation · 12 November 2026

Inspected the public reference in Chrome at https://designnavigator.centuryply.com/visualiser/bedroom, including its desktop room rail/image selector, surface hotspots, material search/style/shortlist controls, download/fullscreen controls and mobile material sheet. Reimplemented those interaction patterns using the existing DEKOVINO code and assets. No CenturyPly logo, scene imagery, texture library or product records were copied.

The supported local routes include `#visualizer`, `#visualizer/bedroom`, other existing room-type IDs, product-led `#visualizer/607`, and saved-room links with room/composition context. Individual surfaces maintain separate products and finishes. The downloadable PNG uses the same 4:3 room crop, region geometry and sample blending as the interactive canvas. These are authored conceptual regions; they are not manufacturer-calibrated renderings or automatic image segmentation.

The public reference carries a much larger manufacturer texture/scene library. DEKOVINO continues to show only its four supplied, unassigned texture samples and five local illustrative room photos; selecting a manufacturer without verified textures yields an actionable empty state. The interaction implementation is ready for additional approved scene/texture data.

## Checkbox and radio alignment correction · 12 November 2026

Replaced competing block/flex consent-label styles with a shared two-column choice row in the customer entry and legacy role previews. Checkboxes/radios remain native controls at 20px, with an 8px text gap and alignment to the first text line. Wrapped text stays in its text column. Terms, address preferences, quantity confirmation, listing filters, admin catalogue confirmation and the legacy radio template use the shared layout. Semibold weights and existing required/checked/name attributes are preserved.

`tests/control_alignment.cjs` checks rendered control/text geometry across customer routes at 320, 375, 768, 847 and 1440px in both themes, admin confirmation rows at three widths, label-click toggling, required consent, and page overflow.

## Product view journey · 12 November 2026

After reviewing the CenturyPly Walnut Grove product and collection pages, the user approved applying their product-detail journey to DEKOVINO. Both supplied sample and source-linked range pages now show a large zoomable image, product identity and available specifications, a primary Enquire Now action, share and appropriate secondary actions, related entries, and breadcrumbs back to the preserved category/brand listing state. Supplied samples also offer a genuine same-image detail crop, local image download, finish, quantity, visualizer, wishlist and cart. Source-linked ranges keep the original manufacturer listing and do not imply an orderable DEKOVINO SKU.

The enquiry sheet includes the selected product, sample finish where applicable, name, mobile, email, state, city, question and explicit contact consent. Prototype sign-in return still applies. Submission records the enquiry locally and does not contact a dealer. Product size, thickness, finish-specific photos, price and stock are shown as pending where no verified data exists; CenturyPly specifications were not copied. `tests/product_journey.cjs` covers the sample and range journeys, enquiry storage, image zoom/crop, 320–1440px layouts and both themes.

## In-place authentication overlay · 12 November 2026

Customer sign-in/registration now uses the shared accessible overlay instead of navigating to a separate page. Guest account links and protected cart, enquiry, range-enquiry, checkout, reorder, saved-room and upload actions open the modal over the current page. The URL, product finish/quantity, visualizer composition and unfinished checkout fields remain in place. Successful sign-in resumes the requested action once; closing by X, Escape or backdrop cancels the pending action. Legacy `#auth` links remain supported as an overlay entry over the last page or Home on a fresh visit.

The existing local OTP and browser-only account behavior are unchanged. Desktop uses a centered dialog; mobile uses a scrollable bottom sheet. Modal focus is trapped and restored, background content is inert, scrolling is locked while open, and homepage carousel rerenders pause while any dialog is open.

Validation: `tests/auth_overlay.cjs` passed in-place URL, focus, cancellation/no-replay, invalid OTP, cart quantity/finish, range enquiry, checkout draft/submission, saved-room, carousel pause, legacy entry and 320–1440px theme checks. Product journey and visualizer studio regressions also passed. Existing browser assertions now wait for the overlay rather than an authentication route change.

## Client-feedback implementation · 12 November 2026

- Laminates lists Greenlam first and Bravia last. Other category ordering remains stable.
- Sort labels use plain “A to Z” / “Z to A”. Shared dropdowns reserve a trailing Lucide icon slot; compact studio selectors use the same spacing tokens. The chevron remains centered and does not overlap text.
- Sample cards explicitly say Add to cart. Manufacturer-range cards and range detail pages now also offer Add to cart. Range cart lines reference the existing category/brand/range record, persist through reload, support quantity changes, and return to the correct range detail. They do not invent a SKU, price, texture or manufacturer finish: finish, exact design, availability and pricing require confirmation. The preview texture library remains the four supplied samples. All checkout/order records remain local demonstrations.
- A first landing-page visit in each browser session opens registration with an explicit Continue as Guest action. Guest access does not create an account or replay a cancelled protected action. Registered sessions and later landing visits are not repeatedly interrupted.
- Registration requires mobile number and six-digit address pincode; OTP was removed. Name and terms retain their existing requirements; full street address and email are optional. Pincode is saved to the local profile/delivery preference. No claim of mobile verification is made.
- Bedroom has three selectable images; Living room has two. Existing independent room/surface assignments are retained.

`tests/client_feedback.cjs` covers the requested ordering, labels, icon/text clearance, landing guest entry, required-field validation, range cart persistence/navigation, all bedroom-image selections and 320–1440px layouts in both themes. Existing registration and workflow tests now use mobile/pincode and the explicit registration submit button.
