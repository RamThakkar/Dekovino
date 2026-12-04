#!/usr/bin/env python3
"""
End-to-end smoke test of a running API with the Development sample data.

  python3 scripts/smoke-test.py http://127.0.0.1:5080

Signs in as the seed admin and the sample clients, calls every parameterless GET in the
OpenAPI document, then walks the main flows: uploads, the client portal, tenant
isolation, and background notification delivery. Collects every failure, prints them,
and exits 1 if there were any. Uses only the Python standard library.
"""
import json
import struct
import sys
import time
import urllib.error
import urllib.request
import zlib

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5080").rstrip("/")
PASSWORD = "ChangeMe!Dev12345"
failures = []
checks = 0


def call(method, path, token=None, body=None, raw=None, headers=None, url=None):
    """Returns (status, parsed JSON or text)."""
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(url or BASE + path, data=data, method=method)
    if body is not None:
        req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            status, payload = resp.status, resp.read()
    except urllib.error.HTTPError as err:
        status, payload = err.code, err.read()
    text = payload.decode("utf-8", "replace")
    try:
        return status, json.loads(text) if text else None
    except ValueError:
        return status, text


def expect(label, status, wanted, payload=None):
    global checks
    checks += 1
    wanted = wanted if isinstance(wanted, (list, tuple)) else [wanted]
    if status not in wanted:
        detail = json.dumps(payload)[:600] if not isinstance(payload, str) else payload[:600]
        failures.append(f"{label}: HTTP {status}, expected {wanted}. {detail}")
        print(f"FAIL {label}: {status} {detail}")
        return False
    print(f"ok   {label}: {status}")
    return True


def check(label, condition, detail=""):
    global checks
    checks += 1
    if not condition:
        failures.append(f"{label}: {detail}")
        print(f"FAIL {label}: {detail}")
    else:
        print(f"ok   {label}")
    return condition


def login(email):
    status, body = call("POST", "/api/auth/login", body={"email": email, "password": PASSWORD})
    expect(f"login {email}", status, 200, body)
    return body["accessToken"] if status == 200 else None


def items(payload):
    return payload.get("items", []) if isinstance(payload, dict) else []


def png():
    """A valid 1x1 PNG (the API checks the file signature)."""
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(b"\x00\xff\x00\x00")) + chunk(b"IEND", b""))


# ---------------------------------------------------------------- basics
expect("health live", *call("GET", "/health/live")[:1], 200)
status, openapi = call("GET", "/openapi/v1.json")
expect("openapi document", status, 200, openapi)
status, _ = call("GET", "/swagger/index.html")
expect("swagger ui", status, 200)
status, body = call("GET", "/api/partners/clients")
expect("anonymous call is rejected", status, 401, body)

admin = login("admin@dekovino.local")
alpha = login("alpha.admin@sample.dekovino.local")
royal = login("royal.admin@sample.dekovino.local")
meera = login("meera.design@sample.dekovino.local")
if not (admin and alpha and royal and meera):
    print("\nCannot sign in; stopping.")
    sys.exit(1)

expect("me (admin)", *call("GET", "/api/auth/me", admin)[:1], 200)

# ---------------------------------------------------------------- dealer first sign-in (temporary password)
DEALER_MOBILE = "+919820011001"  # Shree Laminates Mumbai (Alpha)
DEALER_PASSWORD = "Dealer!Smoke2026"
dealer = None
s, first = call("POST", "/api/auth/login", body={"mobile": DEALER_MOBILE, "password": PASSWORD})
if expect("dealer signs in with the temporary password", s, 200, first):
    check("first sign-in requires a password change", first.get("passwordChangeRequired") is True, json.dumps(first)[:300])
    temp = first["accessToken"]
    expect("the temporary token can't open the app", *call("GET", "/api/dealer/orders", temp)[:1], 403)
    s, me = call("GET", "/api/auth/me", temp)
    check("me shows the pending change and no permissions",
          s == 200 and me.get("passwordChangeRequired") is True and not me.get("permissions"), json.dumps(me)[:300])
    expect("a wrong current password is rejected", *call("POST", "/api/auth/change-password", temp,
           {"currentPassword": "Wrong!Password1", "newPassword": DEALER_PASSWORD})[:1], 400)
    s, changed = call("POST", "/api/auth/change-password", temp, {"currentPassword": PASSWORD, "newPassword": DEALER_PASSWORD})
    if expect("dealer changes the password", s, 200, changed):
        check("the new tokens are full tokens", changed.get("passwordChangeRequired") is False, json.dumps(changed)[:300])
        dealer = changed["accessToken"]
        expect("the earlier session was ended", *call("POST", "/api/auth/refresh", body={"refreshToken": first["refreshToken"]})[:1], 401)
if not dealer:
    print("\nThe dealer cannot sign in; stopping.")
    sys.exit(1)

# ---------------------------------------------------------------- every parameterless GET
paths = openapi.get("paths", {}) if isinstance(openapi, dict) else {}
for path, ops in sorted(paths.items()):
    if "get" not in ops or "{" in path:
        continue
    if path.startswith("/api/client/"):
        s, b = call("GET", path, alpha)
        expect(f"GET {path} (client)", s, 200, b)
        expect(f"GET {path} (admin gets 403)", *call("GET", path, admin)[:1], 403)
    elif path.startswith("/api/designer/"):
        s, b = call("GET", path, meera)
        expect(f"GET {path} (designer)", s, 200, b)
        expect(f"GET {path} (client gets 403)", *call("GET", path, alpha)[:1], 403)
    elif path.startswith("/api/dealer/"):
        s, b = call("GET", path, dealer)
        expect(f"GET {path} (dealer)", s, 200, b)
        expect(f"GET {path} (client gets 403)", *call("GET", path, alpha)[:1], 403)
    else:
        s, b = call("GET", path, admin)
        expect(f"GET {path} (admin)", s, 200, b)
expect("client can't call admin endpoints", *call("GET", "/api/partners/clients", alpha)[:1], 403)
expect("dealer can't call admin endpoints", *call("GET", "/api/ordering/orders", dealer)[:1], 403)

# ---------------------------------------------------------------- admin details by id
_, clients = call("GET", "/api/partners/clients?pageSize=100", admin)
by_name = {c["name"]: c for c in items(clients)}
alpha_client = next((c for c in items(clients) if c["name"].startswith("Alpha")), None)
royal_client = next((c for c in items(clients) if c["name"].startswith("Royal")), None)
check("sample clients loaded", alpha_client and royal_client, f"clients: {list(by_name)}")
if alpha_client:
    cid = alpha_client["id"]
    expect("client detail", *call("GET", f"/api/partners/clients/{cid}", admin)[:1], 200)
    s, dealers = call("GET", f"/api/partners/clients/{cid}/dealers", admin)
    expect("client dealers", s, 200, dealers)
    for d in items(dealers)[:1]:
        expect("dealer detail", *call("GET", f"/api/partners/dealers/{d['id']}", admin)[:1], 200)
    s, brands = call("GET", f"/api/catalogue/clients/{cid}/brands", admin)
    expect("client brands", s, 200, brands)
    for b in items(brands)[:1]:
        expect("brand detail", *call("GET", f"/api/catalogue/brands/{b['id']}", admin)[:1], 200)
        expect("brand catalogues", *call("GET", f"/api/catalogue/brands/{b['id']}/catalogues", admin)[:1], 200)
    s, products = call("GET", f"/api/catalogue/clients/{cid}/products", admin)
    expect("client products", s, 200, products)
    for p in items(products)[:1]:
        expect("product detail", *call("GET", f"/api/catalogue/products/{p['id']}", admin)[:1], 200)
    expect("product groups", *call("GET", f"/api/catalogue/clients/{cid}/products/groups", admin)[:1], 200)
    expect("client e-catalogues", *call("GET", f"/api/catalogue/clients/{cid}/e-catalogues", admin)[:1], 200)
    s, orders = call("GET", "/api/ordering/orders?pageSize=100", admin)
    for o in items(orders)[:1]:
        expect("order detail", *call("GET", f"/api/ordering/orders/{o['id']}", admin)[:1], 200)

# ---------------------------------------------------------------- upload flow (presigned PUT, commit, download)
s, categories = call("GET", "/api/catalogue/categories", admin)
category_ids = [c["id"] for c in (categories if isinstance(categories, list) else items(categories))][:1]
image = png()
s, ticket = call("POST", "/api/files/uploads", admin,
                 {"purpose": "brand-thumbnail", "fileName": "smoke.png", "contentType": "image/png", "sizeBytes": len(image)})
if expect("upload ticket", s, 200, ticket):
    s, b = call(ticket["method"], None, raw=image, headers=ticket.get("headers") or {}, url=ticket["url"])
    expect("upload PUT to the ticket URL", s, [200, 204], b)
    if alpha_client and category_ids:
        today = time.strftime("%Y-%m-%d")
        s, brand = call("POST", f"/api/catalogue/clients/{alpha_client['id']}/brands", admin, {
            "name": f"Smoke Brand {int(time.time())}", "categoryIds": category_ids, "onboardedOn": today,
            "accessValidTill": f"{int(today[:4]) + 1}{today[4:]}", "thumbnailUploadKey": ticket["uploadKey"]})
        if expect("register brand with uploaded thumbnail", s, [200, 201], brand) and brand.get("thumbnailUrl"):
            s, img = call("GET", None, url=brand["thumbnailUrl"])
            expect("download the stored thumbnail", s, 200)

# ---------------------------------------------------------------- client portal (Alpha)
s, overview = call("GET", "/api/client/overview", alpha)
check("client overview has metrics", s == 200 and len(overview.get("metrics", [])) > 0, json.dumps(overview)[:300])
keys = {m["key"] for m in overview.get("metrics", [])} if s == 200 else set()
check("client overview hides platform-only metrics", not keys & {"clients-pending-activation", "open-design-requests"}, str(keys))

s, cbrands = call("GET", "/api/client/brands", alpha)
check("client sees only its brands", s == 200 and all(b["clientId"] == alpha_client["id"] for b in items(cbrands)), "")

s, cdealers = call("GET", "/api/client/dealers?pageSize=100", alpha)
expect("client dealers", s, 200, cdealers)
pending = next((d for d in items(cdealers) if d["status"] == "PendingActivation"), None)
active = next((d for d in items(cdealers) if d["status"] == "Active"), None)
if check("a pending dealer exists", pending is not None, json.dumps(items(cdealers))[:300]):
    expect("remind pending dealer", *call("POST", f"/api/client/dealers/{pending['id']}/reminders", alpha)[:1], 200)
    s, d = call("GET", f"/api/client/dealers/{pending['id']}", alpha)
    check("dealer shows the last reminder", s == 200 and d.get("lastReminderAtUtc"), json.dumps(d)[:300])
if active:
    expect("remind active dealer is a conflict", *call("POST", f"/api/client/dealers/{active['id']}/reminders", alpha)[:1], 409)

s, enquiries = call("GET", "/api/client/enquiries?status=AwaitingClient", alpha)
expect("client enquiries", s, 200, enquiries)
for e in items(enquiries)[:1]:
    expect("short answer is rejected", *call("POST", f"/api/client/enquiries/{e['id']}/reply", alpha, {"answer": "Too short"})[:1], 400)
    s, b = call("POST", f"/api/client/enquiries/{e['id']}/reply", alpha,
                {"answer": "Yes, this finish suits kitchen shutters; keep 300 mm from the hob."})
    expect("answer enquiry", s, 200, b)
    expect("close enquiry", *call("POST", f"/api/client/enquiries/{e['id']}/close", alpha)[:1], 200)

s, direct = call("GET", "/api/client/orders?route=Direct&status=Placed", alpha)
expect("direct orders to confirm", s, 200, direct)
placed = items(direct)[:1]
if check("a direct order waits for confirmation", placed, json.dumps(direct)[:300]):
    oid = placed[0]["id"]
    s, b = call("POST", f"/api/client/orders/{oid}/confirm", alpha, {"quantity": 2, "deliveryDays": 5, "total": 4500})
    check("confirm direct order", s == 200 and b["summary"]["status"] == "Confirmed", f"{s} {json.dumps(b)[:400]}")
    expect("fulfil before payment is a conflict",
           *call("POST", f"/api/client/orders/{oid}/status", alpha, {"status": "OutForDelivery", "note": None})[:1], 409)
    expect("admin records payment", *call("POST", f"/api/ordering/orders/{oid}/status", admin, {"status": "PaymentDone", "note": "Smoke"})[:1], 200)
    s, b = call("POST", f"/api/client/orders/{oid}/status", alpha, {"status": "OutForDelivery", "note": None})
    expect("client marks out for delivery", s, 200, b)

s, dorders = call("GET", "/api/client/orders?route=Dealer&awaiting=Dealer", alpha)
expect("dealer orders awaiting the dealer", s, 200, dorders)
for o in items(dorders)[:1]:
    expect("remind dealer about order", *call("POST", f"/api/client/orders/{o['id']}/reminders", alpha)[:1], 200)

s, notices = call("GET", "/api/client/notifications", alpha)
check("client has notifications", s == 200 and len(items(notices)) > 0, json.dumps(notices)[:300])
for n in items(notices)[:1]:
    expect("acknowledge notification", *call("POST", f"/api/client/notifications/{n['id']}/acknowledge", alpha)[:1], 200)
expect("client request to admin",
       *call("POST", "/api/client/requests", alpha, {"kind": "contact-change-request", "note": "New sales number +91 98200 00000"})[:1], 201)
expect("profile", *call("GET", "/api/client/profile", alpha)[:1], 200)

# ---------------------------------------------------------------- tenant isolation
s, royal_orders = call("GET", "/api/client/orders?pageSize=100", royal)
for o in items(royal_orders)[:1]:
    expect("Alpha can't read Royal's order", *call("GET", f"/api/client/orders/{o['id']}", alpha)[:1], 404)
s, royal_dealers = call("GET", "/api/client/dealers", royal)
for d in items(royal_dealers)[:1]:
    expect("Alpha can't remind Royal's dealer", *call("POST", f"/api/client/dealers/{d['id']}/reminders", alpha)[:1], 404)

# ---------------------------------------------------------------- designer portal (Meera)
s, me = call("GET", "/api/auth/me", meera)
meera_id = me.get("id") if isinstance(me, dict) else None
s, desk = call("GET", "/api/designer/overview", meera)
desk_keys = {m["key"] for m in desk.get("metrics", [])} if s == 200 else set()
check("work desk has the designer metrics", {"my-open-design-requests", "my-designs-ready-to-return"} <= desk_keys, str(desk_keys))
s, mine = call("GET", "/api/designer/design-requests?openOnly=true", meera)
expect("my design requests", s, 200, mine)
check("only my requests are listed", all((r.get("designer") or {}).get("id") == meera_id for r in items(mine)), json.dumps(items(mine))[:300])
in_progress = next((r for r in items(mine) if r["status"] == "InProgress"), None)
if check("an in-progress request is assigned to me", in_progress is not None, json.dumps(items(mine))[:300]):
    rid = in_progress["id"]
    expect("return without the final image is refused", *call("POST", f"/api/designer/design-requests/{rid}/return", meera)[:1], 422)
    s, ticket = call("POST", "/api/files/uploads", meera,
                     {"purpose": "design-result", "fileName": "final.png", "contentType": "image/png", "sizeBytes": len(image)})
    if expect("design result upload ticket", s, 200, ticket):
        s, _ = call(ticket["method"], None, raw=image, headers=ticket.get("headers") or {}, url=ticket["url"])
        expect("upload the final image", s, [200, 204])
        s, b = call("PUT", f"/api/designer/design-requests/{rid}/result", meera, {"uploadKey": ticket["uploadKey"]})
        check("attached: ready to return", s == 200 and b.get("isReadyToReturn") and b.get("resultImageUrl"), f"{s} {json.dumps(b)[:300]}")
        expect("nudge the customer", *call("POST", f"/api/designer/design-requests/{rid}/nudge", meera)[:1], 200)
        s, b = call("POST", f"/api/designer/design-requests/{rid}/return", meera)
        check("returned to the customer", s == 200 and b.get("status") == "Delivered" and b.get("deliveredAtUtc"), f"{s} {json.dumps(b)[:300]}")
        expect("nudge after delivery is a conflict", *call("POST", f"/api/designer/design-requests/{rid}/nudge", meera)[:1], 409)

s, all_designs = call("GET", "/api/engagement/design-requests?pageSize=100", admin)
unassigned = next((r for r in items(all_designs) if not r.get("designer")), None)
someone_else = next((r for r in items(all_designs) if r.get("designer") and r["designer"]["id"] != meera_id), None)
if unassigned and meera_id:
    s, b = call("PUT", f"/api/engagement/design-requests/{unassigned['id']}/designer", admin, {"designerId": meera_id})
    expect("admin assigns a request to Meera", s, 200, b)
    expect("Meera starts it", *call("POST", f"/api/designer/design-requests/{unassigned['id']}/start", meera)[:1], 200)
    expect("admin reminds the designer", *call("POST", f"/api/engagement/design-requests/{unassigned['id']}/reminders", admin)[:1], 200)
if someone_else:
    expect("Meera can't open another designer's request",
           *call("GET", f"/api/designer/design-requests/{someone_else['id']}", meera)[:1], 404)
s, my_notices = call("GET", "/api/me/notifications", meera)
check("Meera has notifications (assignments, reminder)", s == 200 and len(items(my_notices)) >= 2, json.dumps(my_notices)[:300])
for n in items(my_notices)[:1]:
    expect("acknowledge my notification", *call("POST", f"/api/me/notifications/{n['id']}/acknowledge", meera)[:1], 200)
    expect("someone else can't acknowledge it", *call("POST", f"/api/me/notifications/{n['id']}/acknowledge", alpha)[:1], 404)

# ---------------------------------------------------------------- dealer app (Shree Laminates)
s, profile = call("GET", "/api/dealer/profile", dealer)
assigned = profile.get("brands", []) if s == 200 else []
check("dealer profile: brands assigned, none active yet", assigned and profile.get("activeBrandIds") == [], json.dumps(profile)[:300])
s, before = call("GET", "/api/dealer/orders", dealer)
check("no orders reach the dealer before a brand is active", s == 200 and items(before) == [], json.dumps(before)[:300])
for b in assigned:
    s, profile = call("PUT", f"/api/dealer/brands/{b['id']}", dealer, {"active": True})
    expect(f"activate brand {b['name']}", s, 200, profile)
check("all assigned brands are active",
      sorted(profile.get("activeBrandIds", [])) == sorted(b["id"] for b in assigned), json.dumps(profile)[:300])
expect("a brand not assigned can't be activated",
       *call("PUT", "/api/dealer/brands/00000000-0000-0000-0000-000000000001", dealer, {"active": True})[:1], 422)

s, dview = call("GET", "/api/dealer/overview", dealer)
dmetrics = {m["key"]: m["value"] for m in dview.get("metrics", [])} if s == 200 else {}
check("dealer overview has the dealer metrics",
      set(dmetrics) == {"dealer-need-response", "dealer-to-fulfil", "dealer-completed", "dealer-overdue-responses"}
      and dmetrics["dealer-need-response"] >= 1, json.dumps(dview)[:300])

s, requests = call("GET", "/api/dealer/orders?stage=Requests", dealer)
check("requests: placed and confirmed orders only",
      s == 200 and items(requests) and all(o["status"] in ("Placed", "Confirmed") for o in items(requests)), json.dumps(requests)[:300])
new_order = next((o for o in items(requests) if o["status"] == "Placed"), None)
if check("a new order needs a response", new_order is not None, json.dumps(items(requests))[:300]):
    oid = new_order["id"]
    check("customer name hidden before payment", new_order.get("customerName") is None, json.dumps(new_order)[:300])
    s, d = call("GET", f"/api/dealer/orders/{oid}", dealer)
    check("contact details hidden before payment",
          s == 200 and d.get("customerMobile") is None and d.get("deliveryAddress") is None, f"{s} {json.dumps(d)[:300]}")
    expect("delivery before payment is a conflict", *call("POST", f"/api/dealer/orders/{oid}/delivery-today", dealer)[:1], 409)
    expect("confirm without a price on an unquoted order is refused",
           *call("POST", f"/api/dealer/orders/{oid}/confirm", dealer, {"quantity": new_order["quantity"], "deliveryDays": 3})[:1], 422)
    s, b = call("POST", f"/api/dealer/orders/{oid}/confirm", dealer,
                {"quantity": new_order["quantity"], "deliveryDays": 3, "total": 5000})
    check("dealer confirms availability", s == 200 and b["summary"]["status"] == "Confirmed" and b["summary"]["deliveryDays"] == 3,
          f"{s} {json.dumps(b)[:300]}")
    expect("admin records the customer's payment",
           *call("POST", f"/api/ordering/orders/{oid}/status", admin, {"status": "PaymentDone", "note": "Smoke"})[:1], 200)
    s, dnotices = call("GET", "/api/me/notifications", dealer)
    check("dealer is told the order is paid", s == 200 and any(n["kind"] == "order-paid" and n["relatedId"] == oid for n in items(dnotices)),
          json.dumps(dnotices)[:300])

    s, fulfil = call("GET", "/api/dealer/orders?stage=Fulfilment", dealer)
    check("paid order is in pending fulfilment", s == 200 and any(o["id"] == oid for o in items(fulfil)), json.dumps(fulfil)[:300])
    s, d = call("GET", f"/api/dealer/orders/{oid}", dealer)
    check("contact details released after payment",
          s == 200 and d["summary"].get("customerName") and d.get("customerMobile") and d.get("deliveryAddress"), f"{s} {json.dumps(d)[:300]}")

    challan = b"%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n"
    challan_request = {"purpose": "delivery-challan", "fileName": "challan.pdf", "contentType": "application/pdf", "sizeBytes": len(challan)}
    expect("a client can't upload a delivery challan", *call("POST", "/api/files/uploads", alpha, challan_request)[:1], 403)
    s, ticket = call("POST", "/api/files/uploads", dealer, challan_request)
    if expect("delivery challan upload ticket", s, 200, ticket):
        s, _ = call(ticket["method"], None, raw=challan, headers=ticket.get("headers") or {}, url=ticket["url"])
        expect("upload the challan", s, [200, 204])
        expect("challan before going out for delivery is a conflict",
               *call("PUT", f"/api/dealer/orders/{oid}/challan", dealer, {"uploadKey": ticket["uploadKey"]})[:1], 409)
        s, b = call("POST", f"/api/dealer/orders/{oid}/delivery-today", dealer)
        check("delivered today: out for delivery", s == 200 and b["summary"]["status"] == "OutForDelivery", f"{s} {json.dumps(b)[:300]}")
        s, b = call("PUT", f"/api/dealer/orders/{oid}/challan", dealer, {"uploadKey": ticket["uploadKey"]})
        check("challan uploaded: delivered", s == 200 and b["summary"]["status"] == "Delivered" and b.get("challanUrl"),
              f"{s} {json.dumps(b)[:300]}")
        if s == 200 and b.get("challanUrl"):
            expect("download the challan", *call("GET", None, url=b["challanUrl"])[:1], 200)
    s, done = call("GET", "/api/dealer/orders?stage=Completed", dealer)
    check("the order is in completed orders", s == 200 and any(o["id"] == oid for o in items(done)), json.dumps(done)[:300])

s, all_orders = call("GET", "/api/ordering/orders?pageSize=100", admin)
royal_dealer_order = next((o for o in items(all_orders) if o["route"] == "Dealer" and royal_client
                           and o["client"]["id"] == royal_client["id"]), None)
if royal_dealer_order:
    expect("dealer can't open another dealer's order",
           *call("GET", f"/api/dealer/orders/{royal_dealer_order['id']}", dealer)[:1], 404)
expect("a client account isn't a dealer", *call("GET", "/api/dealer/profile", alpha)[:1], 403)

# ---------------------------------------------------------------- background delivery
expect("register push device", *call("POST", "/api/me/push-devices", alpha, {"token": "ExponentPushToken[smoke]", "platform": "android"})[:1], 204)
deadline = time.time() + 30
states = []
while time.time() < deadline:
    s, admin_notices = call("GET", "/api/notifications?kind=dealer-activation-reminder", admin)
    notice = next(iter(items(admin_notices)), None)
    if notice:
        s, deliveries = call("GET", f"/api/notifications/{notice['id']}/deliveries", admin)
        states = [d["state"] for d in deliveries] if isinstance(deliveries, list) else []
        if states and all(x == "Sent" for x in states):
            break
    time.sleep(2)
check("reminder messages were delivered in the background", states and all(x == "Sent" for x in states), f"states: {states}")

print(f"\n{checks} checks, {len(failures)} failed")
for f in failures:
    print(" -", f)
sys.exit(1 if failures else 0)
