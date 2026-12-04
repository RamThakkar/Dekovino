#!/usr/bin/env python3
"""
End-to-end smoke test of a running API with the Development sample data.

  python3 scripts/smoke-test.py http://127.0.0.1:5080

Signs in as the seed admin and the sample clients, calls every parameterless GET in the
OpenAPI document, then walks the main flows: uploads, the client portal, tenant
isolation, and background notification delivery. Collects every failure, prints them,
and exits 1 if there were any. Uses only the Python standard library.
"""
import hashlib
import hmac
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
    """Returns (status, parsed JSON or text). Waits out the sign-in rate limit (429) instead of failing."""
    for _ in range(8):
        status, payload = send(method, path, token, body, raw, headers, url)
        if status != 429:
            return status, payload
        time.sleep(10)
    return status, payload


def send(method, path, token, body, raw, headers, url):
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

# ---------------------------------------------------------------- customer sign-in with a one-time code
CODE = "123456"  # Customers:Otp:FixedCode in Development
CUSTOMER_MOBILE = "+9198" + str(int(time.time()))[-8:]  # a new number each run
customer = None
s, sent = call("POST", "/api/customer/auth/code", body={"mobile": CUSTOMER_MOBILE})
if expect("customer asks for a sign-in code", s, 200, sent):
    expect("an invalid number is rejected", *call("POST", "/api/customer/auth/code", body={"mobile": "12"})[:1], 400)
    expect("a wrong code is rejected",
           *call("POST", "/api/customer/auth/verify", body={"mobile": CUSTOMER_MOBILE, "code": "000000"})[:1], 400)
    expect("a new customer must accept the terms",
           *call("POST", "/api/customer/auth/verify", body={"mobile": CUSTOMER_MOBILE, "code": CODE})[:1], 422)
    s, signed = call("POST", "/api/customer/auth/verify", body={"mobile": CUSTOMER_MOBILE, "code": CODE, "acceptTerms": True})
    if expect("customer registers with the code", s, 200, signed):
        check("registration: new, profile to complete", signed.get("isNewCustomer") is True and signed.get("profileComplete") is False,
              json.dumps(signed)[:300])
        customer = signed["accessToken"]
        expect("a used code can't be used again",
               *call("POST", "/api/customer/auth/verify", body={"mobile": CUSTOMER_MOBILE, "code": CODE, "acceptTerms": True})[:1], 400)
    call("POST", "/api/customer/auth/code", body={"mobile": CUSTOMER_MOBILE})
    s, again = call("POST", "/api/customer/auth/verify", body={"mobile": CUSTOMER_MOBILE, "code": CODE})
    check("a returning customer signs in", s == 200 and again.get("isNewCustomer") is False, f"{s} {json.dumps(again)[:300]}")
if not customer:
    print("\nThe customer cannot sign in; stopping.")
    sys.exit(1)
s, me = call("GET", "/api/auth/me", customer)
check("customer token: Customer role and customer permissions",
      s == 200 and "Customer" in me.get("roles", []) and "EndUser.Account.Manage" in me.get("permissions", [])
      and not any(p.startswith("SuperAdmin.") for p in me.get("permissions", [])), json.dumps(me)[:300])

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
    elif path.startswith("/api/store/"):
        s, b = call("GET", path)
        expect(f"GET {path} (guest)", s, 200, b)
    elif path.startswith("/api/customer/"):
        s, b = call("GET", path, customer)
        expect(f"GET {path} (customer)", s, 200, b)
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
expect("customer can't call admin endpoints", *call("GET", "/api/partners/clients", customer)[:1], 403)
expect("customer can't open the dealer app", *call("GET", "/api/dealer/orders", customer)[:1], 403)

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
    gujarat = next((d for d in items(dealers) if d["name"] == "Gujarat Decor Hub"), None)
    greenlam = next((b for b in items(brands) if b["name"] == "Greenlam"), None)
    if gujarat and greenlam:
        s, g = call("GET", f"/api/partners/dealers/{gujarat['id']}", admin)
        if s == 200:
            body = {k: g[k] for k in ("name", "mobile", "email", "referenceCode", "address", "gst", "servicePincodes", "onboardedOn", "accessValidTill")}
            body.update(brandIds=[b["id"] for b in g["brands"]] + [greenlam["id"]], idProofUploadKey=None)
            s, g2 = call("PUT", f"/api/partners/dealers/{gujarat['id']}", admin, body)
            check("admin adds a brand to an existing dealer", s == 200 and greenlam["id"] in [b["id"] for b in g2["brands"]], f"{s} {json.dumps(g2)[:300]}")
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

# ---------------------------------------------------------------- storefront (guest)
s, cats = call("GET", "/api/store/categories")
laminates = next((c for c in cats if c["slug"] == "laminates"), None) if s == 200 else None
check("storefront categories with counts", laminates and laminates["productCount"] >= 4 and laminates["brandCount"] >= 2, json.dumps(cats)[:300])
s, brands = call("GET", "/api/store/brands")
names = [b["name"] for b in brands] if s == 200 else []
check("only active brands are shown", "Bravia" in names and "Merino" in names and "Royale Touche" not in names
      and not any(n.startswith("Smoke Brand") for n in names), str(names))
check("featured brands (with an e-catalogue) come first",
      s == 200 and [b["catalogueCount"] > 0 for b in brands] == sorted([b["catalogueCount"] > 0 for b in brands], reverse=True), str(names))
s, products = call("GET", "/api/store/products?pageSize=100")
codes = {p["designCode"]: p for p in items(products)}
check("only published products are shown", {"BRV-1001", "BRV-1002", "MER-3001"} <= set(codes) and "BRV-1003" not in codes, str(sorted(codes)))
check("cards carry names, images and finishes",
      all(p["brand"]["name"] and p["category"]["name"] and p["imageUrl"] and p["thumbnailUrl"] for p in items(products)), "")
s, found = call("GET", "/api/store/products?search=BRV-1002")
check("search by design code", s == 200 and [p["designCode"] for p in items(found)] == ["BRV-1002"], json.dumps(found)[:300])
s, by_finish = call("GET", "/api/store/products?finish=Suede")
check("filter by finish", s == 200 and [p["designCode"] for p in items(by_finish)] == ["BRV-1001"], json.dumps(by_finish)[:300])
s, desc = call("GET", "/api/store/products?sort=NameDescending&pageSize=100")
check("sort Z to A", s == 200 and [p["name"] for p in items(desc)] == sorted([p["name"] for p in items(desc)], reverse=True), "")
s, filters = call("GET", "/api/store/products/filters?categoryId=" + (laminates["id"] if laminates else ""))
check("filter options", s == 200 and "Suede" in filters.get("finishes", []) and "Wood grains" in filters.get("groups", []), json.dumps(filters)[:300])
walnut = codes.get("BRV-1001")
if walnut:
    s, page = call("GET", f"/api/store/products/{walnut['id']}")
    check("product page: catalogue and related samples",
          s == 200 and page.get("catalogue") and page["catalogue"]["downloadUrl"] and len(page.get("related", [])) >= 1, json.dumps(page)[:300])
s, hidden = call("GET", "/api/store/products?search=BRV-1003")
check("a draft product can't be found", s == 200 and items(hidden) == [], json.dumps(hidden)[:300])
s, banners = call("GET", "/api/store/banners")
check("published banners in order", s == 200 and [b["name"] for b in banners] == ["Monsoon surfaces sale", "Try the room visualizer"],
      json.dumps(banners)[:300])
s, offers = call("GET", "/api/store/offers")
check("offers: valid promo codes and ranges", s == 200 and {"IVORY10", "Bravia acrylic range"} <= {o["name"] for o in offers}, json.dumps(offers)[:300])
s, packages = call("GET", "/api/store/packages")
check("active packages", s == 200 and {"Room visualization", "Professional custom design"} <= {p["name"] for p in packages}, json.dumps(packages)[:300])
s, pin = call("GET", "/api/store/pincodes/400001")
check("a serviceable pincode", s == 200 and pin.get("isServiceable") is True, json.dumps(pin)[:200])
s, pin = call("GET", "/api/store/pincodes/560001")
check("a pincode not served", s == 200 and pin.get("isServiceable") is False, json.dumps(pin)[:200])
expect("an invalid pincode", *call("GET", "/api/store/pincodes/12")[:1], 400)

# ---------------------------------------------------------------- customer account
s, prof = call("GET", "/api/customer/profile", customer)
check("new profile: mobile, terms, nothing else", s == 200 and prof["mobile"] == CUSTOMER_MOBILE and prof["profileComplete"] is False
      and prof["termsVersion"], json.dumps(prof)[:300])
expect("a name is required", *call("PUT", "/api/customer/profile", customer, {"name": "", "email": None})[:1], 400)
s, prof = call("PUT", "/api/customer/profile", customer, {"name": "Riya Mehta", "email": "Riya@Example.com"})
check("profile completed", s == 200 and prof["profileComplete"] is True and prof["email"] == "riya@example.com", json.dumps(prof)[:300])
s, staff_list = call("GET", "/api/access/users?search=Riya%20Mehta&pageSize=100", admin)
check("customers never appear in Access Management", s == 200 and prof["userId"] not in [u["id"] for u in items(staff_list)], json.dumps(staff_list)[:300])
expect("a customer's access can't be opened in Access Management", *call("GET", f"/api/access/users/{prof['userId']}/access", admin)[:1], 404)
home = {"label": "Home", "recipientName": "Riya Mehta", "recipientMobile": CUSTOMER_MOBILE, "line": "12 Marine Drive",
        "city": "Mumbai", "state": "Maharashtra", "pincode": "400001"}
s, prof = call("POST", "/api/customer/addresses", customer, home)
check("first address is the default", s == 200 and len(prof["addresses"]) == 1 and prof["addresses"][0]["isDefault"], json.dumps(prof)[:300])
s, prof = call("POST", "/api/customer/addresses", customer,
               dict(home, label="Office", line="5 Hill Road", pincode="400050", recipientName="Arun Mehta", isDefault=True))
default = next((a for a in prof.get("addresses", []) if a["isDefault"]), None) if s == 200 else None
check("a new default address", default and default["label"] == "Office" and len(prof["addresses"]) == 2, json.dumps(prof)[:300])
expect("an address needs a valid pincode", *call("POST", "/api/customer/addresses", customer, dict(home, pincode="12"))[:1], 400)
if default:
    s, prof = call("DELETE", f"/api/customer/addresses/{default['id']}", customer)
    check("removing the default makes the other one default",
          s == 200 and len(prof["addresses"]) == 1 and prof["addresses"][0]["isDefault"], json.dumps(prof)[:300])
if walnut:
    s, wish = call("PUT", f"/api/customer/wishlist/{walnut['id']}", customer)
    check("save a design", s == 200 and [w["designCode"] for w in wish] == ["BRV-1001"] and wish[0]["isAvailable"], json.dumps(wish)[:300])
    s, wish = call("DELETE", f"/api/customer/wishlist/{walnut['id']}", customer)
    check("remove it again", s == 200 and wish == [], json.dumps(wish)[:300])
expect("an unknown design can't be saved", *call("PUT", "/api/customer/wishlist/00000000-0000-0000-0000-000000000001", customer)[:1], 404)
expect("staff are not customers", *call("GET", "/api/customer/profile", admin)[:1], 403)

# ---------------------------------------------------------------- customer cart, checkout, payment
FAKE_GATEWAY_SECRET = "dev-only-fake-gateway-secret"  # Payments:Fake:Secret in Development


def pay(session, token, signature=None):
    """The fake gateway's checkout: sign order|payment like the gateway would, then verify with Billing."""
    payment_id = "pay_smoke_" + session["paymentId"][:8]
    sig = signature or hmac.new(FAKE_GATEWAY_SECRET.encode(), f"{session['gatewayOrderId']}|{payment_id}".encode(), hashlib.sha256).hexdigest()
    return call("POST", f"/api/customer/payments/{session['paymentId']}/verify", token,
                {"gatewayOrderId": session["gatewayOrderId"], "gatewayPaymentId": payment_id, "signature": sig})


def notice_kinds(token, related_id):
    s, n = call("GET", "/api/me/notifications?pageSize=100", token)
    return {x["kind"] for x in items(n) if x.get("relatedId") == related_id} if s == 200 else set()


ivory, merino = codes.get("BRV-1002"), codes.get("MER-3001")
if check("designs for the cart", ivory and merino, str(sorted(codes))):
    expect("a finish the design doesn't have is refused",
           *call("PUT", f"/api/customer/cart/{ivory['id']}", customer, {"quantity": 12, "finish": "Velvet"})[:1], 422)
    expect("a design that isn't for sale can't be added",
           *call("PUT", "/api/customer/cart/00000000-0000-0000-0000-000000000001", customer, {"quantity": 1, "finish": None})[:1], 404)
    call("PUT", f"/api/customer/cart/{ivory['id']}", customer, {"quantity": 12, "finish": "High gloss"})
    s, cart = call("PUT", f"/api/customer/cart/{merino['id']}", customer, {"quantity": 5, "finish": None})
    check("cart: 2 designs, 17 sheets", s == 200 and cart["designCount"] == 2 and cart["itemCount"] == 17, json.dumps(cart)[:300])

    deliver = {"recipientName": "Riya Mehta", "recipientMobile": CUSTOMER_MOBILE, "line": "12 Marine Drive", "city": "Mumbai",
               "state": "Maharashtra", "pincode": "400001"}
    expect("checkout needs the terms", *call("POST", "/api/customer/checkout", customer, {"address": deliver, "acceptTerms": False})[:1], 400)
    expect("checkout to a pincode not served is refused",
           *call("POST", "/api/customer/checkout", customer, {"address": dict(deliver, pincode="560001"), "acceptTerms": True})[:1], 422)
    s, placed = call("POST", "/api/customer/checkout", customer, {"address": deliver, "acceptTerms": True})
    by_code = {o["designCode"]: o for o in placed} if s == 200 and isinstance(placed, list) else {}
    dealer_order, direct_order = by_code.get("BRV-1002"), by_code.get("MER-3001")
    check("checkout: one order per design", dealer_order and direct_order, f"{s} {json.dumps(placed)[:400]}")
    check("routed to the dealer serving the pincode", dealer_order and dealer_order["route"] == "Dealer" and dealer_order["awaiting"] == "Dealer"
          and dealer_order["finish"] == "High gloss", json.dumps(dealer_order)[:300])
    check("no dealer serves it: a direct order", direct_order and direct_order["route"] == "Direct" and direct_order["awaiting"] == "Client",
          json.dumps(direct_order)[:300])
    s, cart = call("GET", "/api/customer/cart", customer)
    check("the cart is empty after checkout", s == 200 and cart["designCount"] == 0, json.dumps(cart)[:200])
    expect("an empty cart can't be checked out", *call("POST", "/api/customer/checkout", customer, {"address": deliver, "acceptTerms": True})[:1], 422)
    s, mine = call("GET", "/api/customer/orders", customer)
    check("my orders", s == 200 and {o["code"] for o in items(mine)} >= {o["code"] for o in placed or []}, json.dumps(mine)[:300])

    if dealer_order:
        oid = dealer_order["id"]
        expect("payment before confirmation is refused", *call("GET", f"/api/customer/orders/{oid}/payment", customer)[:1], 409)
        check("the dealer gets the order request", "order-request" in notice_kinds(dealer, oid), "")
        s, b = call("POST", f"/api/dealer/orders/{oid}/confirm", dealer, {"quantity": 10, "deliveryDays": 4, "total": 6000})
        expect("the dealer confirms 10 of 12 sheets", s, 200, b)
        s, o = call("GET", f"/api/customer/orders/{oid}", customer)
        check("make payment: confirmed quantity and days", s == 200 and o["status"] == "Confirmed" and o["awaiting"] == "Customer"
              and o["confirmedQuantity"] == 10 and o["deliveryDays"] == 4 and o["total"] == 6000, json.dumps(o)[:300])
        check("the customer is told in the app", "order-confirmed" in notice_kinds(customer, oid), "")
        s, quote = call("GET", f"/api/customer/orders/{oid}/payment", customer)
        check("payment quote lists the promo code", s == 200 and quote["payable"] == 6000 and "IVORY10" in [x["code"] for x in quote["offers"]],
              json.dumps(quote)[:300])
        s, quote = call("GET", f"/api/customer/orders/{oid}/payment?promoCode=ivory10", customer)
        check("promo code takes 10% off", s == 200 and quote["discount"] == 600 and quote["payable"] == 5400, json.dumps(quote)[:300])
        expect("another product's code doesn't apply", *call("GET", f"/api/customer/orders/{oid}/payment?promoCode=DOORSKIN5", customer)[:1], 422)
        expect("paying needs the terms", *call("POST", f"/api/customer/orders/{oid}/payment", customer, {"promoCode": "IVORY10", "acceptTerms": False})[:1], 400)
        s, session = call("POST", f"/api/customer/orders/{oid}/payment", customer, {"promoCode": "IVORY10", "acceptTerms": True})
        if expect("open the online payment", s, 200, session):
            check("payment for the payable amount", session["amount"] == 5400 and session["gateway"] == "Fake", json.dumps(session)[:300])
            expect("a forged checkout is refused", *pay(session, customer, signature="0" * 64)[:1], 400)
            s, paid = pay(session, customer)
            check("payment verified", s == 200 and paid["status"] == "Paid", f"{s} {json.dumps(paid)[:300]}")
            s, o = call("GET", f"/api/customer/orders/{oid}", customer)
            check("order paid with the code", s == 200 and o["status"] == "PaymentDone" and o["amountPaid"] == 5400 and o["promoCode"] == "IVORY10"
                  and o["discountAmount"] == 600, json.dumps(o)[:300])
            s, again = pay(session, customer)
            check("verifying again changes nothing", s == 200 and again["status"] == "Paid", json.dumps(again)[:200])
            expect("a paid order can't be paid again",
                   *call("POST", f"/api/customer/orders/{oid}/payment", customer, {"promoCode": None, "acceptTerms": True})[:1], 409)
            check("the dealer is told it's paid", "order-paid" in notice_kinds(dealer, oid), "")
            check("the customer gets the payment receipt", "payment-received" in notice_kinds(customer, oid), "")
            s, dview = call("GET", f"/api/dealer/orders/{oid}", dealer)
            check("the dealer now sees the delivery address", s == 200 and dview.get("deliveryAddress"), json.dumps(dview)[:300])
            s, listed = call("GET", "/api/billing/payments?search=" + session["code"], admin)
            check("admin sees the payment", s == 200 and [p["status"] for p in items(listed)] == ["Paid"], json.dumps(listed)[:300])
    if direct_order:
        did = direct_order["id"]
        s, b = call("POST", f"/api/client/orders/{did}/confirm", royal, {"quantity": 5, "deliveryDays": 6, "total": 4000})
        expect("the company confirms the direct order", s, 200, b)
        s, o = call("GET", f"/api/customer/orders/{did}", customer)
        check("the customer sees it confirmed", s == 200 and o["status"] == "Confirmed" and o["awaiting"] == "Customer", json.dumps(o)[:300])
    expect("webhooks need the gateway's signature",
           *call("POST", "/api/payments/webhook", raw=b'{"eventId":"x"}', headers={"Content-Type": "application/json"})[:1], 401)
    s, others = call("GET", "/api/ordering/orders?pageSize=1", admin)
    for o in items(others)[:1]:
        if o["id"] not in {x["id"] for x in placed or []}:
            expect("a customer can't open someone else's order", *call("GET", f"/api/customer/orders/{o['id']}", customer)[:1], 404)

# ---------------------------------------------------------------- customer enquiries, packages, custom designs, requests
if walnut:
    expect("an enquiry needs consent",
           *call("POST", "/api/customer/enquiries", customer, {"productId": walnut["id"], "question": "Is this available in 1 mm?", "contactConsent": False})[:1], 400)
    s, enq = call("POST", "/api/customer/enquiries", customer,
                  {"productId": walnut["id"], "question": "Is this available in 1 mm thickness?", "contactConsent": True})
    check("enquiry raised, prefilled", s == 200 and enq["status"] == "AwaitingClient" and enq["customerName"] == "Riya Mehta"
          and "BRV-1001" in enq["subject"], f"{s} {json.dumps(enq)[:300]}")
    s, mine = call("GET", "/api/customer/enquiries", customer)
    check("my enquiries", s == 200 and len(mine) == 1, json.dumps(mine)[:200])
    if s == 200 and mine:
        s, client_view = call("GET", "/api/client/enquiries?pageSize=100", alpha)
        check("the company sees the enquiry", s == 200 and mine[0]["code"] in [e["code"] for e in items(client_view)], "")
pro = next((p for p in packages if p["name"] == "Professional custom design"), None) if isinstance(packages, list) else None
if pro:
    design = {"packageId": pro["id"], "title": "Kitchen shutters", "brief": "Warm wood tones, matte finish.", "referenceImageUploadKey": None}
    expect("a custom design needs the package", *call("POST", "/api/customer/design-requests", customer, design)[:1], 409)
    s, session = call("POST", f"/api/customer/packages/{pro['id']}/purchase", customer)
    if expect("buy the package", s, 200, session):
        check("package price", session["amount"] == pro["price"], json.dumps(session)[:200])
        s, paid = pay(session, customer)
        check("package paid", s == 200 and paid["status"] == "Paid", f"{s} {json.dumps(paid)[:200]}")
        s, bought = call("GET", "/api/customer/packages", customer)
        check("the package can be used", s == 200 and len(bought) == 1 and bought[0]["isUsable"], json.dumps(bought)[:300])
        s, room = call("POST", "/api/files/uploads", customer,
                       {"purpose": "design-reference", "fileName": "my-kitchen.png", "contentType": "image/png", "sizeBytes": len(image)})
        if expect("room photo upload ticket", s, 200, room):
            expect("upload the room photo", *call(room["method"], None, raw=image, headers=room.get("headers") or {}, url=room["url"])[:1], [200, 204])
            design["referenceImageUploadKey"] = room["uploadKey"]
        s, req = call("POST", "/api/customer/design-requests", customer, design)
        check("custom design raised", s == 200 and req["status"] == "New" and req["customerName"] == "Riya Mehta", f"{s} {json.dumps(req)[:300]}")
        rid = req.get("id") if s == 200 else None
        s, bought = call("GET", "/api/customer/packages", customer)
        check("the package is used up", s == 200 and not bought[0]["isUsable"], json.dumps(bought)[:300])
        expect("a used package can't be used again",
               *call("POST", "/api/customer/design-requests", customer, dict(design, referenceImageUploadKey=None))[:1], 409)
        s, mine = call("GET", "/api/customer/design-requests", customer)
        check("my design requests", s == 200 and len(mine) == 1, json.dumps(mine)[:200])
        if rid:
            # The room photo and the final design are private to the customer and the assigned designer.
            s, own = call("GET", f"/api/customer/design-requests/{rid}", customer)
            check("the customer sees their own photo", s == 200 and own.get("referenceImageUrl"), json.dumps(own)[:300])
            if s == 200 and own.get("referenceImageUrl"):
                expect("the customer can open their photo", *call("GET", None, url=own["referenceImageUrl"])[:1], 200)
            s, staff = call("GET", f"/api/engagement/design-requests/{rid}", admin)
            check("admin sees that a photo exists, not the photo", s == 200 and staff["hasReferenceImage"] and staff["referenceImageUrl"] is None,
                  json.dumps(staff)[:300])
            if meera_id:
                expect("admin assigns the customer's request to Meera",
                       *call("PUT", f"/api/engagement/design-requests/{rid}/designer", admin, {"designerId": meera_id})[:1], 200)
                s, board = call("GET", f"/api/designer/design-requests/{rid}", meera)
                check("the assigned designer sees the photo", s == 200 and board.get("referenceImageUrl"), json.dumps(board)[:300])
                s, console = call("GET", f"/api/engagement/design-requests/{rid}", meera)
                check("as the assigned designer, Meera sees it in the console too", s == 200 and console["referenceImageUrl"] is not None,
                      json.dumps(console)[:300])
                expect("Meera starts it", *call("POST", f"/api/designer/design-requests/{rid}/start", meera)[:1], 200)
                s, final = call("POST", "/api/files/uploads", meera,
                                {"purpose": "design-result", "fileName": "kitchen-final.png", "contentType": "image/png", "sizeBytes": len(image)})
                if expect("final visualisation ticket", s, 200, final):
                    call(final["method"], None, raw=image, headers=final.get("headers") or {}, url=final["url"])
                    expect("attach the final visualisation",
                           *call("PUT", f"/api/designer/design-requests/{rid}/result", meera, {"uploadKey": final["uploadKey"]})[:1], 200)
                    s, own = call("GET", f"/api/customer/design-requests/{rid}", customer)
                    check("the customer doesn't see it before it is returned", s == 200 and own["hasResultImage"] and own["resultImageUrl"] is None,
                          json.dumps(own)[:300])
                    expect("Meera returns it", *call("POST", f"/api/designer/design-requests/{rid}/return", meera)[:1], 200)
                    s, own = call("GET", f"/api/customer/design-requests/{rid}", customer)
                    check("returned: it reaches the customer", s == 200 and own["status"] == "Delivered" and own.get("resultImageUrl"),
                          json.dumps(own)[:300])
                    if s == 200 and own.get("resultImageUrl"):
                        expect("the customer can open the design", *call("GET", None, url=own["resultImageUrl"])[:1], 200)
                    check("the customer is told it's ready", "design-ready" in notice_kinds(customer, rid), "")
                    s, staff = call("GET", f"/api/engagement/design-requests/{rid}", admin)
                    check("admin never sees the customer's design", s == 200 and staff["resultImageUrl"] is None and staff["referenceImageUrl"] is None,
                          json.dumps(staff)[:300])
            other_mobile = "+9197" + str(int(time.time()))[-8:]
            call("POST", "/api/customer/auth/code", body={"mobile": other_mobile})
            s, other = call("POST", "/api/customer/auth/verify", body={"mobile": other_mobile, "code": CODE, "acceptTerms": True})
            if expect("a second customer signs up", s, 200, other):
                expect("another customer can't open the request",
                       *call("GET", f"/api/customer/design-requests/{rid}", other["accessToken"])[:1], 404)
                s, theirs = call("GET", "/api/customer/design-requests", other["accessToken"])
                check("and doesn't see it in their list", s == 200 and theirs == [], json.dumps(theirs)[:200])
s, fb = call("POST", "/api/customer/requests/feedback", customer, {"topic": "Checkout", "note": "Smooth, but show delivery dates earlier."})
expect("share feedback", s, 200, fb)
expect("data protection request", *call("POST", "/api/customer/requests/data", customer, {"kind": "Copy", "note": None})[:1], 200)
s, admin_fb = call("GET", "/api/notifications?kind=customer-feedback", admin)
check("Admin sees the feedback", s == 200 and len(items(admin_fb)) >= 1, json.dumps(admin_fb)[:200])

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
