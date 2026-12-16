"""The client portal, the designer desk and the dealer app, walked with the Development sample data."""
from qa import data
from qa.framework import FUNCTIONAL, NEGATIVE, P1, P2, P3, SECURITY, VALIDATION, Suite
from qa.steps import notice_kinds, today, upload, upload_pdf, upload_png

# ====================================================================== Super Admin reads of sample records
ADM = Suite("ADM", "Super Admin: sample records", "Super Admin", "Super Admin: manage clients, dealers, brands, products")
S = ADM


@S.case("The sample clients are listed", priority=P1, needs=("tokens",), expected="Alpha and Royal are in GET /api/partners/clients")
def _(t):
    r = t.status(t.get("/api/partners/clients?pageSize=100", "admin"), 200)
    by_name = {c["name"]: c for c in r.items}
    t.ctx.alpha_client = next((c for c in r.items if c["name"].startswith("Alpha")), None)
    t.ctx.royal_client = next((c for c in r.items if c["name"].startswith("Royal")), None)
    t.check(t.ctx.alpha_client and t.ctx.royal_client, "both sample clients exist", list(by_name))


@S.case("Search finds a client by name", priority=P3, needs=("alpha_client",), expected="search=Alpha returns Alpha only")
def _(t):
    r = t.status(t.get("/api/partners/clients?search=Alpha", "admin"), 200)
    t.check([c["name"] for c in r.items] == [t.ctx.alpha_client["name"]], "only Alpha matches", [c["name"] for c in r.items])


@S.case("Paging returns the requested page size", priority=P3, needs=("tokens",), expected="pageSize=1 returns one row and hasNext")
def _(t):
    r = t.status(t.get("/api/partners/clients?pageSize=1&pageNumber=1", "admin"), 200)
    t.check(len(r.items) == 1 and r.field("pageSize") == 1 and r.field("hasNext") is True, "one row, more pages", r.json)


@S.case("A page size over the maximum is refused", kind=VALIDATION, priority=P3, needs=("tokens",), expected="pageSize=100000 and pageNumber=0 return 400 naming the field")
def _(t):
    r = t.status(t.get("/api/partners/clients?pageSize=100000", "admin"), 400)
    t.check("pageSize" in (r.field("errors", default={}) or {}), "the error names pageSize", r.json)
    t.status(t.get("/api/partners/clients?pageNumber=0", "admin"), 400)


@S.case("Client detail, dealers, brands, products and e-catalogues open", priority=P1, needs=("alpha_client",),
        expected="All Alpha detail endpoints return 200")
def _(t):
    cid = t.ctx.alpha_client["id"]
    t.status(t.get(f"/api/partners/clients/{cid}", "admin"), 200)
    dealers = t.status(t.get(f"/api/partners/clients/{cid}/dealers", "admin"), 200)
    for d in dealers.items[:1]:
        t.status(t.get(f"/api/partners/dealers/{d['id']}", "admin"), 200)
    brands = t.status(t.get(f"/api/catalogue/clients/{cid}/brands", "admin"), 200)
    for b in brands.items[:1]:
        t.status(t.get(f"/api/catalogue/brands/{b['id']}", "admin"), 200)
        t.status(t.get(f"/api/catalogue/brands/{b['id']}/catalogues", "admin"), 200)
    products = t.status(t.get(f"/api/catalogue/clients/{cid}/products", "admin"), 200)
    for p in products.items[:1]:
        t.status(t.get(f"/api/catalogue/products/{p['id']}", "admin"), 200)
    t.status(t.get(f"/api/catalogue/clients/{cid}/products/groups", "admin"), 200)
    cats = t.status(t.get(f"/api/catalogue/clients/{cid}/e-catalogues", "admin"), 200)
    for c in cats.items[:1]:
        t.status(t.get(f"/api/catalogue/e-catalogues/{c['id']}", "admin"), 200)
    orders = t.status(t.get("/api/ordering/orders?pageSize=100", "admin"), 200)
    for o in orders.items[:1]:
        t.status(t.get(f"/api/ordering/orders/{o['id']}", "admin"), 200)
    t.ctx.alpha_dealers, t.ctx.alpha_brands = dealers.items, brands.items


@S.case("Admin adds a brand to an existing dealer", priority=P2, needs=("alpha_dealers", "alpha_brands"),
        expected="PUT /api/partners/dealers/{id} keeps the details and adds Greenlam")
def _(t):
    gujarat = next((d for d in t.ctx.alpha_dealers if d["name"] == "Gujarat Decor Hub"), None)
    greenlam = next((b for b in t.ctx.alpha_brands if b["name"] == "Greenlam"), None)
    t.check(gujarat and greenlam, "Gujarat Decor Hub and Greenlam exist")
    g = t.status(t.get(f"/api/partners/dealers/{gujarat['id']}", "admin"), 200).json
    body = {k: g[k] for k in ("name", "mobile", "email", "referenceCode", "address", "gst", "servicePincodes", "onboardedOn", "accessValidTill")}
    body.update(brandIds=[b["id"] for b in g["brands"]] + [greenlam["id"]], idProofUploadKey=None)
    r = t.status(t.put(f"/api/partners/dealers/{gujarat['id']}", "admin", body), 200)
    t.check(greenlam["id"] in [b["id"] for b in r.field("brands", default=[])], "Greenlam is now listed", r.json)


@S.case("Admin registers a brand with an uploaded thumbnail", priority=P1, needs=("alpha_client",),
        expected="Upload ticket, PUT to storage, brand created with a thumbnail URL that downloads")
def _(t):
    cats = t.status(t.get("/api/catalogue/categories", "admin"), 200).json
    key = upload_png(t, "admin", "brand-thumbnail", "thumbnail.png")
    day = today(t)
    r = t.status(t.post(f"/api/catalogue/clients/{t.ctx.alpha_client['id']}/brands", "admin", {
        "name": f"QA Thumbnail Brand {data.RUN}", "categoryIds": [cats[0]["id"]], "onboardedOn": data.iso(day),
        "accessValidTill": data.iso(data.plus(day, 365)), "thumbnailUploadKey": key}), 201)
    t.check(r.field("thumbnailUrl"), "the brand has a thumbnail URL", r.json)
    t.status(t.get(None, url=r.field("thumbnailUrl")), 200)


# ====================================================================== Client portal (Alpha)
CLP = Suite("CLP", "Client portal", "Client", "Client: overview, dealers, enquiries, orders, notifications, requests")
S = CLP


@S.case("Overview shows client metrics only", priority=P1, needs=("alpha_client",),
        expected="Metrics are listed; platform-only metrics are hidden")
def _(t):
    r = t.status(t.get("/api/client/overview", "alpha"), 200)
    keys = {m["key"] for m in r.field("metrics", default=[])}
    t.check(keys, "metrics are listed", r.json)
    t.check(not keys & {"clients-pending-activation", "open-design-requests"}, "no platform-only metrics", keys)


@S.case("The client sees only its own brands", kind=SECURITY, priority=P1, needs=("alpha_client",), expected="Every brand belongs to Alpha")
def _(t):
    r = t.status(t.get("/api/client/brands", "alpha"), 200)
    t.check(r.items and all(b["clientId"] == t.ctx.alpha_client["id"] for b in r.items), "only Alpha's brands", r.json)


@S.case("Profile shows the company", priority=P2, needs=("alpha_client",), expected="GET /api/client/profile is Alpha")
def _(t):
    r = t.status(t.get("/api/client/profile", "alpha"), 200)
    t.check(r.field("id") == t.ctx.alpha_client["id"], "the profile is Alpha's", r.json)


@S.case("Remind a dealer who hasn't activated", priority=P2, needs=("tokens",),
        expected="POST reminders returns 200 and the dealer shows the last reminder time")
def _(t):
    r = t.status(t.get("/api/client/dealers?pageSize=100", "alpha"), 200)
    pending = next((d for d in r.items if d["status"] == "PendingActivation"), None)
    t.ctx.alpha_active_dealer = next((d for d in r.items if d["status"] == "Active"), None)
    t.check(pending, "a pending dealer exists", r.json)
    t.status(t.post(f"/api/client/dealers/{pending['id']}/reminders", "alpha"), 200)
    d = t.status(t.get(f"/api/client/dealers/{pending['id']}", "alpha"), 200)
    t.check(d.field("lastReminderAtUtc"), "the last reminder is shown", d.json)


@S.case("Reminding an active dealer is a conflict", kind=NEGATIVE, priority=P3, needs=("alpha_active_dealer",), expected="409")
def _(t):
    t.status(t.post(f"/api/client/dealers/{t.ctx.alpha_active_dealer['id']}/reminders", "alpha"), 409)


@S.case("Answer and close a customer enquiry", priority=P1, needs=("tokens",),
        expected="Marking in review 200 (twice, same result); a short answer gets 400; a full answer 200; closing 200")
def _(t):
    r = t.status(t.get("/api/client/enquiries?status=AwaitingClient", "alpha"), 200)
    t.check(r.items, "an enquiry is waiting", r.json)
    eid = r.items[0]["id"]
    t.status(t.get(f"/api/client/enquiries/{eid}", "alpha"), 200)
    v = t.status(t.post(f"/api/client/enquiries/{eid}/review", "alpha"), 200)
    t.check(v.field("status") == "InReview", "the enquiry is now In review", v.json)
    v = t.status(t.post(f"/api/client/enquiries/{eid}/review", "alpha"), 200)
    t.check(v.field("status") == "InReview", "marking it again changes nothing", v.json)
    r = t.status(t.get("/api/client/enquiries?status=InReview", "alpha"), 200)
    t.check(any(x["id"] == eid for x in r.items), "it is listed under In review", r.json)
    t.status(t.post(f"/api/client/enquiries/{eid}/reply", "alpha", {"answer": "Too short"}), 400)
    t.status(t.post(f"/api/client/enquiries/{eid}/reply", "alpha",
                    {"answer": "Yes, this finish suits kitchen shutters; keep 300 mm from the hob."}), 200)
    t.status(t.post(f"/api/client/enquiries/{eid}/close", "alpha"), 200)


@S.case("A confirmation beyond the delivery-day limit is refused", kind=VALIDATION, priority=P3, needs=("tokens",),
        expected="deliveryDays above Ordering:MaxDeliveryDays (30) returns 400")
def _(t):
    r = t.status(t.get("/api/client/orders?route=Direct&status=Placed", "alpha"), 200)
    if not r.items:
        t.skip("no direct order left to confirm")
    t.status(t.post(f"/api/client/orders/{r.items[0]['id']}/confirm", "alpha", {"quantity": 1, "deliveryDays": 31, "total": 100}), 400)


@S.case("Confirm a direct order, then fulfil it after payment", priority=P1, needs=("tokens",),
        expected="Confirm 200; fulfilling before payment 409; after the admin records payment, out for delivery 200")
def _(t):
    r = t.status(t.get("/api/client/orders?route=Direct&status=Placed", "alpha"), 200)
    t.check(r.items, "a direct order waits for confirmation", r.json)
    oid = r.items[0]["id"]
    t.status(t.get(f"/api/client/orders/{oid}", "alpha"), 200)
    c = t.status(t.post(f"/api/client/orders/{oid}/confirm", "alpha", {"quantity": 2, "deliveryDays": 5, "total": 4500}), 200)
    t.check(c.field("summary", "status") == "Confirmed", "the order is confirmed", c.json)
    t.status(t.post(f"/api/client/orders/{oid}/status", "alpha", {"status": "OutForDelivery", "note": None}), 409)
    t.status(t.post(f"/api/ordering/orders/{oid}/status", "admin", {"status": "PaymentDone", "note": "QA"}), 200)
    t.status(t.post(f"/api/client/orders/{oid}/status", "alpha", {"status": "OutForDelivery", "note": None}), 200)


@S.case("Remind a dealer about an order", priority=P2, needs=("tokens",), expected="200")
def _(t):
    r = t.status(t.get("/api/client/orders?route=Dealer&awaiting=Dealer", "alpha"), 200)
    t.check(r.items, "a dealer order is waiting", r.json)
    t.status(t.post(f"/api/client/orders/{r.items[0]['id']}/reminders", "alpha"), 200)


@S.case("Notifications are listed and can be acknowledged", priority=P2, needs=("tokens",), expected="List 200 with items; acknowledge 200")
def _(t):
    r = t.status(t.get("/api/client/notifications", "alpha"), 200)
    t.check(r.items, "there are notifications", r.json)
    t.status(t.post(f"/api/client/notifications/{r.items[0]['id']}/acknowledge", "alpha"), 200)


@S.case("Send a request to the platform admin", priority=P2, needs=("tokens",), expected="Kinds listed; request created with 201")
def _(t):
    kinds = t.status(t.get("/api/client/requests/kinds", "alpha"), 200).json
    t.check(kinds, "request kinds are listed", kinds)
    t.status(t.post("/api/client/requests", "alpha", {"kind": "contact-change-request", "note": "New sales number +91 98200 00000"}), 201)


@S.case("An unknown request kind is refused", kind=VALIDATION, priority=P3, needs=("tokens",), expected="400")
def _(t):
    t.status(t.post("/api/client/requests", "alpha", {"kind": "free-money", "note": "QA"}), 400)


# ====================================================================== Tenant isolation
ISO = Suite("ISO", "Tenant isolation between clients", "Security", "Each client sees only its own data")
S = ISO


@S.case("Alpha can't read Royal's order", kind=SECURITY, priority=P1, needs=("tokens",), expected="404, as if it didn't exist")
def _(t):
    r = t.status(t.get("/api/client/orders?pageSize=100", "royal"), 200)
    t.check(r.items, "Royal has orders")
    t.status(t.get(f"/api/client/orders/{r.items[0]['id']}", "alpha"), 404)


@S.case("Alpha can't remind Royal's dealer", kind=SECURITY, priority=P1, needs=("tokens",), expected="404")
def _(t):
    r = t.status(t.get("/api/client/dealers", "royal"), 200)
    t.check(r.items, "Royal has dealers")
    t.status(t.post(f"/api/client/dealers/{r.items[0]['id']}/reminders", "alpha"), 404)
    t.status(t.get(f"/api/client/dealers/{r.items[0]['id']}", "alpha"), 404)


@S.case("Alpha's lists contain no Royal records", kind=SECURITY, priority=P1, needs=("alpha_client",),
        expected="Orders, dealers and brands listed for Alpha all belong to Alpha")
def _(t):
    alpha = t.ctx.alpha_client["id"]
    orders = t.status(t.get("/api/client/orders?pageSize=100", "alpha"), 200)
    t.check(all(o["client"]["id"] == alpha for o in orders.items), "orders are Alpha's", [o["client"] for o in orders.items])
    dealers = t.status(t.get("/api/client/dealers?pageSize=100", "alpha"), 200)
    t.check(all(d["clientId"] == alpha for d in dealers.items), "dealers are Alpha's")


@S.case("Alpha can't read Royal's enquiries", kind=SECURITY, priority=P1, needs=("tokens",), expected="404")
def _(t):
    r = t.status(t.get("/api/client/enquiries?pageSize=100", "royal"), 200)
    if not r.items:
        t.skip("Royal has no enquiries")
    t.status(t.get(f"/api/client/enquiries/{r.items[0]['id']}", "alpha"), 404)


# ====================================================================== Designer desk (Meera)
DSG = Suite("DSG", "Designer work desk", "Designer", "In-house designer: assigned custom design requests")
S = DSG


@S.case("Work desk shows the designer metrics", priority=P1, needs=("tokens",),
        expected="my-open-design-requests and my-designs-ready-to-return are listed")
def _(t):
    me = t.status(t.get("/api/auth/me", "meera"), 200)
    t.ctx.meera_id = me.field("id")
    r = t.status(t.get("/api/designer/overview", "meera"), 200)
    keys = {m["key"] for m in r.field("metrics", default=[])}
    t.check({"my-open-design-requests", "my-designs-ready-to-return"} <= keys, "the designer metrics", keys)


@S.case("Only requests assigned to me are listed", kind=SECURITY, priority=P1, needs=("meera_id",), expected="Every request's designer is Meera")
def _(t):
    r = t.status(t.get("/api/designer/design-requests?openOnly=true", "meera"), 200)
    t.check(all((x.get("designer") or {}).get("id") == t.ctx.meera_id for x in r.items), "only Meera's requests", r.json)
    t.ctx.meera_open = r.items


@S.case("Return a finished design to the customer", priority=P1, needs=("meera_open",),
        expected="Returning without the image 422; upload and attach 200; nudge 200; return 200 Delivered; nudge after 409")
def _(t):
    req = next((x for x in t.ctx.meera_open if x["status"] == "InProgress"), None)
    t.check(req, "an in-progress request is assigned to Meera", t.ctx.meera_open)
    rid = req["id"]
    t.status(t.get(f"/api/designer/design-requests/{rid}", "meera"), 200)
    t.status(t.post(f"/api/designer/design-requests/{rid}/return", "meera"), 422)
    key = upload_png(t, "meera", "design-result", "final.png")
    r = t.status(t.put(f"/api/designer/design-requests/{rid}/result", "meera", {"uploadKey": key}), 200)
    t.check(r.field("isReadyToReturn") and r.field("resultImageUrl"), "ready to return, with the image", r.json)
    t.status(t.post(f"/api/designer/design-requests/{rid}/nudge", "meera"), 200)
    r = t.status(t.post(f"/api/designer/design-requests/{rid}/return", "meera"), 200)
    t.check(r.field("status") == "Delivered" and r.field("deliveredAtUtc"), "delivered", r.json)
    t.status(t.post(f"/api/designer/design-requests/{rid}/nudge", "meera"), 409)


@S.case("An upload key from someone else's upload can't be attached", kind=SECURITY, priority=P2, needs=("meera_open",),
        expected="A made-up upload key is refused (400, 404 or 422)")
def _(t):
    req = next((x for x in t.ctx.meera_open if x["status"] != "Delivered"), None)
    if not req:
        t.skip("no open request left")
    r = t.put(f"/api/designer/design-requests/{req['id']}/result", "meera", {"uploadKey": "tmp/someone-else/" + data.new_id() + ".png"})
    t.check(r.status in (400, 404, 409, 422), "the key is refused", r.status)


@S.case("Admin assigns a request; the designer starts it; admin reminds", priority=P1, needs=("meera_id",),
        expected="Assign 200, start 200, reminder 200")
def _(t):
    r = t.status(t.get("/api/engagement/design-requests?pageSize=100", "admin"), 200)
    unassigned = next((x for x in r.items if not x.get("designer")), None)
    t.ctx.other_designer_request = next((x for x in r.items if x.get("designer") and x["designer"]["id"] != t.ctx.meera_id), None)
    t.check(unassigned, "an unassigned request exists", r.json)
    t.status(t.put(f"/api/engagement/design-requests/{unassigned['id']}/designer", "admin", {"designerId": t.ctx.meera_id}), 200)
    t.status(t.post(f"/api/designer/design-requests/{unassigned['id']}/start", "meera"), 200)
    t.status(t.post(f"/api/engagement/design-requests/{unassigned['id']}/reminders", "admin"), 200)


@S.case("A designer can't open another designer's request", kind=SECURITY, priority=P1, needs=("other_designer_request",), expected="404")
def _(t):
    t.status(t.get(f"/api/designer/design-requests/{t.ctx.other_designer_request['id']}", "meera"), 404)


@S.case("The designer is notified and can acknowledge", priority=P2, needs=("meera_id",),
        expected="At least two notices (assignment, reminder); acknowledge 200; another user gets 404")
def _(t):
    r = t.status(t.get("/api/me/notifications", "meera"), 200)
    t.check(len(r.items) >= 2, "assignment and reminder notices", r.json)
    nid = r.items[0]["id"]
    t.status(t.post(f"/api/me/notifications/{nid}/acknowledge", "meera"), 200)
    t.status(t.post(f"/api/me/notifications/{nid}/acknowledge", "alpha"), 404)


# ====================================================================== Dealer app (Shree Laminates)
DLR = Suite("DLR", "Dealer app", "Dealer", "Dealer: activate brands, respond to orders, deliver with a challan")
S = DLR


@S.case("Profile: brands assigned, none active yet", priority=P1, needs=("tokens",), expected="brands listed, activeBrandIds empty")
def _(t):
    t.need("dealer_first")
    r = t.status(t.get("/api/dealer/profile", "dealer"), 200)
    t.ctx.dealer_brands = r.field("brands", default=[])
    t.check(t.ctx.dealer_brands and r.field("activeBrandIds") == [], "brands assigned, none active", r.json)


@S.case("No orders reach the dealer before a brand is active", priority=P1, needs=("dealer_brands",), expected="An empty order list")
def _(t):
    r = t.status(t.get("/api/dealer/orders", "dealer"), 200)
    t.check(r.items == [], "no orders", r.json)


@S.case("Dealer activates the assigned brands", priority=P1, needs=("dealer_brands",), expected="Every assigned brand becomes active")
def _(t):
    profile = None
    for b in t.ctx.dealer_brands:
        profile = t.status(t.put(f"/api/dealer/brands/{b['id']}", "dealer", {"active": True}), 200)
    t.check(sorted(profile.field("activeBrandIds", default=[])) == sorted(b["id"] for b in t.ctx.dealer_brands), "all active", profile.json)


@S.case("A brand that isn't assigned can't be activated", kind=NEGATIVE, priority=P2, needs=("dealer_brands",), expected="422")
def _(t):
    t.status(t.put(f"/api/dealer/brands/{data.UNKNOWN_ID}", "dealer", {"active": True}), 422)


@S.case("Overview shows the dealer metrics", priority=P2, needs=("dealer_brands",),
        expected="need-response, to-fulfil, completed, overdue-responses; at least one needs a response")
def _(t):
    r = t.status(t.get("/api/dealer/overview", "dealer"), 200)
    metrics = {m["key"]: m["value"] for m in r.field("metrics", default=[])}
    t.check(set(metrics) == {"dealer-need-response", "dealer-to-fulfil", "dealer-completed", "dealer-overdue-responses"}, "the four metrics", metrics)
    t.check(metrics.get("dealer-need-response", 0) >= 1, "an order needs a response", metrics)


@S.case("Requests list holds placed and confirmed orders only", priority=P2, needs=("dealer_brands",), expected="Statuses are Placed or Confirmed")
def _(t):
    r = t.status(t.get("/api/dealer/orders?stage=Requests", "dealer"), 200)
    t.check(r.items and all(o["status"] in ("Placed", "Confirmed") for o in r.items), "requests only", r.json)
    t.ctx.dealer_new_order = next((o for o in r.items if o["status"] == "Placed"), None)


@S.case("Customer contact details stay hidden until payment", kind=SECURITY, priority=P1, needs=("dealer_new_order",),
        expected="No customer name, mobile or address before the order is paid")
def _(t):
    o = t.ctx.dealer_new_order
    t.check(o.get("customerName") is None, "no name in the list", o)
    d = t.status(t.get(f"/api/dealer/orders/{o['id']}", "dealer"), 200)
    t.check(d.field("customerMobile") is None and d.field("deliveryAddress") is None, "no mobile or address", d.json)


@S.case("Dealer confirms availability; admin records payment; dealer is told", priority=P1, needs=("dealer_new_order",),
        expected="Delivery before payment 409; confirm without a price 422; confirm 200; payment 200; order-paid notice")
def _(t):
    o = t.ctx.dealer_new_order
    oid = o["id"]
    t.status(t.post(f"/api/dealer/orders/{oid}/delivery-today", "dealer"), 409)
    t.status(t.post(f"/api/dealer/orders/{oid}/confirm", "dealer", {"quantity": o["quantity"], "deliveryDays": 3}), 422)
    r = t.status(t.post(f"/api/dealer/orders/{oid}/confirm", "dealer", {"quantity": o["quantity"], "deliveryDays": 3, "total": 5000}), 200)
    t.check(r.field("summary", "status") == "Confirmed" and r.field("summary", "deliveryDays") == 3, "confirmed for 3 days", r.json)
    t.status(t.post(f"/api/ordering/orders/{oid}/status", "admin", {"status": "PaymentDone", "note": "QA"}), 200)
    t.check("order-paid" in notice_kinds(t, "dealer", oid), "the dealer is told the order is paid")
    t.ctx.dealer_paid_order = oid


@S.case("Contact details are released after payment", priority=P1, needs=("dealer_paid_order",),
        expected="The order is in Fulfilment with name, mobile and address")
def _(t):
    oid = t.ctx.dealer_paid_order
    f = t.status(t.get("/api/dealer/orders?stage=Fulfilment", "dealer"), 200)
    t.check(any(o["id"] == oid for o in f.items), "in pending fulfilment", f.json)
    d = t.status(t.get(f"/api/dealer/orders/{oid}", "dealer"), 200)
    t.check(d.field("summary", "customerName") and d.field("customerMobile") and d.field("deliveryAddress"), "contact details shown", d.json)


@S.case("Only a dealer can upload a delivery challan", kind=SECURITY, priority=P2, needs=("tokens",), expected="A client gets 403")
def _(t):
    t.status(t.post("/api/files/uploads", "alpha", {"purpose": "delivery-challan", "fileName": "challan.pdf",
                                                    "contentType": "application/pdf", "sizeBytes": 100}), 403)


@S.case("Deliver today, then upload the challan to complete", priority=P1, needs=("dealer_paid_order",),
        expected="Challan before dispatch 409; delivery-today 200 OutForDelivery; challan 200 Delivered; challan downloads")
def _(t):
    oid = t.ctx.dealer_paid_order
    key = upload_pdf(t, "dealer", "delivery-challan", "challan.pdf")
    t.status(t.put(f"/api/dealer/orders/{oid}/challan", "dealer", {"uploadKey": key}), 409)
    r = t.status(t.post(f"/api/dealer/orders/{oid}/delivery-today", "dealer"), 200)
    t.check(r.field("summary", "status") == "OutForDelivery", "out for delivery", r.json)
    r = t.status(t.put(f"/api/dealer/orders/{oid}/challan", "dealer", {"uploadKey": key}), 200)
    t.check(r.field("summary", "status") == "Delivered" and r.field("challanUrl"), "delivered with a challan", r.json)
    t.status(t.get(None, url=r.field("challanUrl")), 200)
    done = t.status(t.get("/api/dealer/orders?stage=Completed", "dealer"), 200)
    t.check(any(o["id"] == oid for o in done.items), "in completed orders", done.json)


@S.case("A dealer can't open another dealer's order", kind=SECURITY, priority=P1, needs=("royal_client",), expected="404")
def _(t):
    r = t.status(t.get("/api/ordering/orders?pageSize=100", "admin"), 200)
    other = next((o for o in r.items if o["route"] == "Dealer" and o["client"]["id"] == t.ctx.royal_client["id"]), None)
    t.check(other, "Royal has a dealer order")
    t.status(t.get(f"/api/dealer/orders/{other['id']}", "dealer"), 404)


@S.case("A client account isn't a dealer", kind=SECURITY, priority=P2, needs=("tokens",), expected="GET /api/dealer/profile as a client gives 403")
def _(t):
    t.status(t.get("/api/dealer/profile", "alpha"), 403)
