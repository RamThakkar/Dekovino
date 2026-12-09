# Room hotspots and the scene library

The visualizer has two kinds of rooms with areas the designer marked (hotspots):

| | Sample rooms (scene library) | A customer's own room |
|---|---|---|
| Photo from | the designer (any room photo) | the customer, with a paid design package |
| Who sees it | **every storefront visitor**, guests included, once published | **only that customer** |
| Where the designer works | Designer app → **Scene library** | Designer app → **Design requests** → the request |
| Publish | **Publish**: the room is on the storefront at once | **Publish to customer**: the customer gets a **WhatsApp message and an email** |
| Customer's saved designs | in their browser | in their account (versions) |

The designer has full control: there is no approval step. Areas are drawn the same way in
both places.

## Drawing areas (both kinds)

1. **Add area**, then click the corners of the surface on the photo. Click the first corner
   again (or **Finish**) to close it. **Undo corner** removes the last click.
2. Drag a corner to adjust it.
3. Give the area a **name** ("Upper cabinet 1") and, if you like, a **surface type** ("Upper
   cabinet"). Any type can be typed; types used before, and common ones, are offered.
4. Optional: search and add **suggested designs**; one of them is the **designer's pick**,
   painted on the area when the customer opens the room.
5. **Save draft** keeps the work without showing it; **Publish** (or **Publish to customer**)
   shows it.

## Scene library (sample rooms for everyone)

1. Designer app → **Scene library** → **New room**: the room photo (JPG, PNG or WebP, up to
   12 MB), a name ("Kitchen 01") and a room type ("Kitchen"; any type, used to group rooms).
2. Draw the areas, then **Publish**. The room appears first in the storefront visualizer
   under its room type (a new type gets its own tab), before the built-in sample rooms.
3. A published room can be edited: saving updates it on the storefront at once. It must keep
   at least one area. **Unpublish** takes it off (it stays as a draft); **Delete room**
   removes it and its photo.

On each area the customer chooses: **Suggested** (the designer's picks) or **All** designs,
and can filter by style and finish or search.

API: `/api/designer/scenes` (designer, permission `Designer.Scenes.Edit`) and
`GET /api/store/scenes` (anyone). Upload purpose `scene-image` (public). Codes `SCN-0001`.

## A customer's own room

1. **Customer** (storefront, Custom designs): buys a package and sends the room photo and a
   short brief (`POST /api/customer/design-requests`).
2. **Admin** assigns a designer (Custom designs console).
3. **Designer** (Design requests): **Start design**, draw the areas, then **Publish to
   customer** (`POST /api/designer/design-requests/{id}/publish`). This saves the areas,
   returns the request (Delivered) and sends the customer a WhatsApp message and an email
   (notice kind `design-ready`). A request without a photo is returned with a finished image
   instead (*Return to customer*).
4. **Customer** (visualizer, *My rooms*): the room opens with the designer's picks. The
   *Suggested* tab lists the designer's suggestions for the selected area; every other design
   on the portal can be tried too. *Save room* stores a version in the account
   (`PUT /api/customer/design-requests/{id}/looks`); Saved visualizations lists the picks
   and every version. *Download* saves a picture of the room.

## What it looks like

The designer's editor (request board → Room hotspots): the numbered areas on the customer's
photo, the selected area's suggestions and the designer's pick.

![Designer hotspot editor](images/hotspots-designer-editor.png)

The customer's visualizer (My rooms): the designer's suggestions for the selected area, and
the designs painted on the photo.

![Customer visualizer, My rooms](images/hotspots-customer-visualizer.png)

(Sample data: a stock kitchen photo and demo swatches.)

## What is stored

On the design request (Engagement, `engagement.DesignRequests`) and the scene
(`engagement.RoomScenes`), as JSON:

- `HotspotsJson`: id, name, optional surface type (up to 50 characters), outline (corners as
  fractions of the photo, 3 to 40), up to 8 suggested product ids and the pick. Up to 20
  areas.
- `LooksJson` (design requests only): the customer's versions: name and the product on each
  hotspot. Up to 20.

Products must exist in the catalogue when saved. A customer's room follows the final
image's privacy: only the assigned designer sees it before it is published; the customer
sees it once published; the admin does not see a customer's room. A scene's photo is public
once the scene is published (`scene-image` upload policy).

## Limits today

- The texture is laid flat on each area and blended with the photo's light (no perspective,
  no floors yet).
- Outlines are drawn by hand. AI-assisted outlining (click inside an area and the outline
  is suggested, for example with Segment Anything) can be added to the editor later without
  changing what is stored.
