# DEKOVINO customer web flow audit

Reviewed against `Artifacts/Lamination ecommerce platform_User story.docx` and the live customer prototype on 9 November 2026. Scope: desktop and responsive web customer journey. The PDF catalogue and four supplied samples are separate sources; no manufacturer or catalogue assignment is implied.

| User story journey | Current web route and result | Status |
| --- | --- | --- |
| Discover category → brand/catalogue → design → texture | Home → Explore → separate Brands, Catalogues, or Designs. Brands support featured and A–Z order. Product page has finish selection. The catalogue card opens its supplied PDF and provides an honest path to the separate sample library when no design mapping exists. | Usable with content limits |
| Design → visualize, enquire, or add to cart | Product page keeps selected design and finish when opening the visualizer; enquiry records the sample ID and any known brand/catalogue; cart shows design, finish and quantity. Changing finish keeps quantity. | Implemented in prototype |
| Product-led room preview | Room image → selected design/finish → apply → download, share, wishlist, or cart. Custom room upload carries the product through the registration handoff. | Implemented in prototype |
| Platform-led room preview | Room image → brand → catalogue → design library → product/finish → apply → actions. Selecting the PDF without mapped designs explains the gap and offers “Use available samples” without claiming those samples belong to that catalogue. | Implemented in prototype |
| Saved room previews | Saved ideas show the conceptual overlay and reopen with the saved finish. | Implemented in prototype |
| Order → dealer confirmation → payment → delivery | Cart → delivery form → order request → simulated dealer quantity/days confirmation → simulated payment or COD → delivery timeline. | Simulated locally |
| Enquiry and custom room request | Enquiry is prefilled and trackable locally. Upload requires prototype registration; submitted room image, package, note, and sample are saved locally and shown in notifications. | Implemented in prototype; upload submission not browser-tested with a real file |

## Web UI changes

- Reduced the crowded desktop header to Home, Explore, and Visualizer. Account retains wishlist, notifications, orders and enquiries. The cart and theme switch stay visible.
- Changed the home discovery section to a material image and direct laminates entry. Catalogue cards now give a next step even when product mapping is missing.
- Made the visualizer a room preview beside a focused setup panel on desktop, and a single column on mobile. Product sample detail uses a labelled crop from the supplied image.
- Added a visible cart confirmation with a direct cart link. Checked the key routes at 390, 768, 850, 1024, and 1440 pixel widths without horizontal overflow.

## Content and service dependencies

1. Confirm each design's brand, catalogue, and texture data. The current four sample images cannot be truthfully assigned to the Bravia PDF.
2. Supply full-sheet and finish-specific photography, dimensions, thickness, edgeband information, stock, price, discounts, and delivery coverage.
3. Supply custom preview package amounts and validity. The UI currently says “Price on request.”
4. Connect registration, dealer confirmation, payment, delivery updates, notifications, enquiry responses, and file storage to real services. Current records live only in this browser; statuses are simulations.
5. Validate the custom room upload end to end with a user-approved test image and production storage before release.

## Verification

- JavaScript syntax check passed.
- In a fresh local browser origin, completed platform-led preview recovery, guest registration handoff, saved preview reopening, product quantity persistence, cart, simulated dealer confirmation, payment, and delivery tracking.
- Verified responsive visualizer and home layouts at web and mobile widths, with no horizontal overflow.

## Category → brand → products update · 11 November 2026

The primary browsing path is now Product Categories → category-specific brands → products mapped to that brand and category. The category index lists all ten requested material groups. Bravia appears under Laminates because its Acrylic catalogue is the only supplied brand catalogue; the other categories display a no-brands empty state. Bravia's Laminates product screen displays a no-products state and links to the supplied PDF, since none of the four laminate sample images has a verified Bravia assignment. Category and brand are retained in breadcrumbs and page titles. Legacy `#brands` and `#brand/bravia` links resolve to the new scoped screens.
