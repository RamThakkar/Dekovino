# Room hotspots (custom designs)

A customer who buys a design package sends a photo of their room. The designer marks the
areas that can change (a wall, a wardrobe door, a bed back) as **hotspots** and returns the
room. The customer then tries any design from the portal on each hotspot in the visualizer.

## Flow

1. **Customer** (storefront, Custom designs): buys a package and sends the room photo and a
   short brief (`POST /api/customer/design-requests`).
2. **Admin** assigns a designer (Custom designs console).
3. **Designer** (request board): Start design, then in **Room hotspots**:
   - *Add hotspot*, click the corners of the area, click the first corner (or *Finish*);
   - drag a corner to adjust it; name the area;
   - search and add suggested designs; one of them is the **designer's pick**;
   - *Save hotspots* (`PUT /api/designer/design-requests/{id}/hotspots`). The request is
     Ready to return; *Return to customer* notifies the customer.
   A finished picture (`design-result`) is optional; it is still needed for a request
   without a room photo.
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

On the design request (Engagement, `engagement.DesignRequests`), as JSON:

- `HotspotsJson`: id, name, outline (corners as fractions of the photo, 3 to 40), up to 8
  suggested product ids and the pick. Up to 20 hotspots.
- `LooksJson`: the customer's versions: name and the product on each hotspot. Up to 20.

Products must exist in the catalogue when saved. Privacy follows the final image: only the
assigned designer sees the hotspots before return; the customer sees them once returned;
the admin does not see a customer's room.

## Limits today

- The texture is laid flat on each area and blended with the photo's light (no perspective,
  no floors yet).
- Outlines are drawn by hand. AI-assisted outlining (click inside an area and the outline
  is suggested, for example with Segment Anything) can be added to the editor later without
  changing what is stored.
