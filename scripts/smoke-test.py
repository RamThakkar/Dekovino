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
    else:
        s, b = call("GET", path, admin)
        expect(f"GET {path} (admin)", s, 200, b)
expect("client can't call admin endpoints", *call("GET", "/api/partners/clients", alpha)[:1], 403)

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
