# Room and catalogue sources

Added 12 November 2026 for the requested local preview refinements.

## Illustrative room photos

Room photos are illustrative environments, not manufacturer product claims. The existing living-room photograph remains unchanged. Local copies of these Unsplash images back the new room types:

- Bedroom corner: https://images.unsplash.com/photo-1556020685-ae41abfc9365?auto=format&fit=crop&w=1400&q=85
- Kitchen: https://images.unsplash.com/photo-1556912172-45b7abe8b7e1?auto=format&fit=crop&w=1400&q=85
- Office: https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=1400&q=85

The preview uses a 4:3 centre crop and independently editable conceptual surface regions for each room. The image export uses the same crop and region. Colour, perspective, pattern scale and finish are not calibrated.

- Garden bedroom: https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1600&h=1200&q=85

## Official catalogue PDFs

Original first pages were rendered at 800px for the local cover images. The original manufacturer PDFs open externally; copies of those PDFs are not bundled into the site. Each response was successfully fetched as a PDF during this change.

- Greenply PVC/WPC collection, 13 pages: https://www.greenply.com/flipbook/examples/example-assets/books/pvc-catalogue.pdf
- Royale Touche Acrylic collection, 39 pages: https://royaletouche.com/acrylic/wp-content/uploads/2014/12/Acrylic-Digital-Catalogue-Royale-Touche-1.pdf
- Action TESA Product Gallery: https://www.actiontesa.com/wp-content/uploads/2024/05/Product-Gallery.pdf

The supplied Bravia Acrylic catalogue and its existing cover remain available separately. No visualizer texture or unassigned sample has been attributed to these manufacturer catalogues.

## Sample promotion

The user requested sample promotional content. The Greenlam DEMO10 promotion is labelled Sample offer / Preview only on the homepage, featured slide and destination. It is not a live manufacturer offer and cannot change checkout pricing. Its link opens the existing Greenlam laminate range results.

## Additional room-image choices · 12 November 2026

- Classic upholstered bedroom: https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1600&h=1200&q=85
- Soft neutral living room: https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=1600&h=1200&q=85

Both are stored locally as illustrative room photos. Bedroom now has three distinct scenes; Living room has two. Each added scene has its own conceptual surface region(s).


## Supplied catalogue import · 21 November 2026

Source: https://drive.google.com/drive/folders/1pIKOUiOtrqNyxgg42B9s2EMdUHE3iktX (supplied by the project owner). The manifest in `shared/catalogue-source-files.json` records all 71 Drive IDs and original filenames. Originals are retained in `Catalogue & Design samples/drive-originals/`. `shared/import-catalogue.py` generates 68 sRGB preview textures and thumbnails, two unchanged original PDFs with first-page previews, and one catalogue artwork image. Artwork is excluded from the texture library. Existing sample IDs 104, 216, 607 and b-506 are preserved. Unknown brand/catalogue assignments, finishes, dimensions, stock and prices are not inferred from filenames.


## Designer request photography · 21 November 2026

The three Designer request cards now use local copies of the credited Unsplash room photographs already bundled with the project: soft neutral living room (`photo-1616486338812-3dadae4b4ace`), kitchen (`photo-1556912172-45b7abe8b7e1`) and garden bedroom (`photo-1611892440504-42a792e24d32`). Copies live in `designer-ui/public/assets/requests/` and are included in the Designer build. Every card labels these as illustrative Unsplash photos, not customer uploads. They replace the empty image-icon blocks; sample filenames remain visible as request context.

## 26 November 2026 — Fictional dealer proof attachments

`dist/assets/demo/dealer-proofs/` contains seven generated sample registration cards (SVG source and PNG preview) for the pre-existing fictional records DLR-001, DLR-018, DLR-067, DLR-081, DLR-176, DLR-188 and DLR-204. Created from local demo names and IDs in response to browser comment 1; no identity document or personal photograph was supplied or used. Each asset states SAMPLE ONLY / NOT A VALID ID DOCUMENT. These are document illustrations, not interface icons. Existing uploaded proof images take precedence.

Commercial dropdown data: supplied workbook sheet 1 rows 12, 14–15, 19–20, 28, 30–31, 37 and 43 specify fields rather than complete records. Existing catalogue-directory category/brand mappings, the supplied Bravia Acrylic PDF and Acralico PDFs are reused where applicable. Additional form-only choices are explicitly marked Demo; they do not enter the Customer catalogue.

## 26 November 2026 — Complete prototype metadata

The user's explicit request to populate missing prototype values authorizes the deterministic demo dates, identifiers, contact/address fields, order totals, promotion scopes and illustrative subscription entries in `shared/demo-records.ts` and the management views. They are sample data, not verified business records. `generic.svg` / `generic.png` in `dist/assets/demo/dealer-proofs/` provide a clearly labelled sample attachment for additional demo dealers.

Customer missing dimension, thickness and finish examples are labelled Demo and applied only to the displayed data. The stored supplied product catalogue and its 68 products are unchanged; provided values take precedence.
