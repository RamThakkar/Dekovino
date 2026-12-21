"""The storefront (guests) and the end-user journey: account, cart, checkout, payment, enquiries, custom designs."""
import re

from qa import data
from qa.framework import FUNCTIONAL, NEGATIVE, P1, P2, P3, SECURITY, VALIDATION, Suite
from qa.steps import notice_kinds, pay, upload_png, webhook

# ====================================================================== Storefront
STO = Suite("STO", "Storefront for guests", "End user", "End user: browse categories, brands, products, offers and packages")
S = STO


@S.case("Categories show brand and product counts", priority=P1, expected="Laminates has at least 4 products and 2 brands")
def _(t):
    r = t.status(t.get("/api/store/categories"), 200)
    laminates = next((c for c in r.json if c["slug"] == "laminates"), None)
    t.check(laminates and laminates["productCount"] >= 4 and laminates["brandCount"] >= 2, "counts for laminates", r.json)
    t.ctx.laminates = laminates


@S.case("Only active brands are shown, featured first", priority=P1,
        expected="Bravia and Merino shown, Royale Touche (inactive) hidden; brands with an e-catalogue first")
def _(t):
    r = t.status(t.get("/api/store/brands"), 200)
    names = [b["name"] for b in r.json]
    t.check("Bravia" in names and "Merino" in names and "Royale Touche" not in names, "active brands only", names)
    t.check(not any(n.startswith("QA ") for n in names), "brands not yet activated are hidden", names)
    featured = [b["catalogueCount"] > 0 for b in r.json]
    t.check(featured == sorted(featured, reverse=True), "featured brands first", names)


@S.case("Brands can be filtered by category and searched", priority=P3, needs=("laminates",), expected="200 with matching brands only")
def _(t):
    r = t.status(t.get(f"/api/store/brands?categoryId={t.ctx.laminates['id']}"), 200)
    t.check(all(t.ctx.laminates["id"] in b["categoryIds"] for b in r.json), "every brand sells laminates", r.json)
    r = t.status(t.get("/api/store/brands?search=Brav"), 200)
    t.check([b["name"] for b in r.json] == ["Bravia"], "search finds Bravia", r.json)


@S.case("A category lists only brands that have something to browse in it", priority=P2,
        expected="Every brand listed under a category has a published product or an e-catalogue there; the category's brand count matches the list")
def _(t):
    cats = t.status(t.get("/api/store/categories"), 200).json
    for c in cats:
        brands = t.status(t.get(f"/api/store/brands?categoryId={c['id']}"), 200).json
        t.check(all(b["productCount"] + b["catalogueCount"] > 0 for b in brands), f"{c['name']}: no empty brands", brands)
        t.check(c["brandCount"] == len(brands), f"{c['name']}: brandCount matches the list", [c["brandCount"], len(brands)])


@S.case("Only published products are shown", priority=P1, expected="BRV-1001, BRV-1002 and MER-3001 shown; draft BRV-1003 hidden")
def _(t):
    r = t.status(t.get("/api/store/products?pageSize=100"), 200)
    codes = {p["designCode"]: p for p in r.items}
    t.check({"BRV-1001", "BRV-1002", "MER-3001"} <= set(codes) and "BRV-1003" not in codes, "published only", sorted(codes))
    t.check(all(p["brand"]["name"] and p["category"]["name"] and p["imageUrl"] and p["thumbnailUrl"] for p in r.items),
            "cards carry names and images")
    t.ctx.store_products = codes


@S.case("Search by design code", priority=P2, expected="search=BRV-1002 returns exactly that design")
def _(t):
    r = t.status(t.get("/api/store/products?search=BRV-1002"), 200)
    t.check([p["designCode"] for p in r.items] == ["BRV-1002"], "one match", r.json)


@S.case("Filter by finish", priority=P2, expected="finish=Suede returns BRV-1001 only")
def _(t):
    r = t.status(t.get("/api/store/products?finish=Suede"), 200)
    t.check([p["designCode"] for p in r.items] == ["BRV-1001"], "one match", r.json)


@S.case("Discounted designs only", priority=P3, expected="discountedOnly=true returns designs with a discount")
def _(t):
    r = t.status(t.get("/api/store/products?discountedOnly=true&pageSize=100"), 200)
    t.check(r.items and all(p["discountType"] for p in r.items), "every design has a discount", r.json)


@S.case("Sort Z to A", priority=P3, expected="Names in descending order")
def _(t):
    r = t.status(t.get("/api/store/products?sort=NameDescending&pageSize=100"), 200)
    names = [p["name"] for p in r.items]
    t.check(names == sorted(names, reverse=True), "descending", names)


@S.case("An unknown sort value is refused", kind=VALIDATION, priority=P3, expected="400")
def _(t):
    t.status(t.get("/api/store/products?sort=Sideways"), 400)


@S.case("Filter options for a category", priority=P2, needs=("laminates",), expected="Suede among finishes, Wood grains among groups")
def _(t):
    r = t.status(t.get(f"/api/store/products/filters?categoryId={t.ctx.laminates['id']}"), 200)
    t.check("Suede" in r.field("finishes", default=[]) and "Wood grains" in r.field("groups", default=[]), "options listed", r.json)


@S.case("Product page with its catalogue and related designs", priority=P1, needs=("store_products",),
        expected="BRV-1001 has a downloadable catalogue and at least one related design")
def _(t):
    walnut = t.ctx.store_products["BRV-1001"]
    r = t.status(t.get(f"/api/store/products/{walnut['id']}"), 200)
    t.check(r.field("catalogue", "downloadUrl") and len(r.field("related", default=[])) >= 1, "catalogue and related", r.json)


@S.case("A draft product can't be found or opened", kind=SECURITY, priority=P1, needs=("alpha_client",),
        expected="Search for BRV-1003 is empty and its page gives 404")
def _(t):
    r = t.status(t.get("/api/store/products?search=BRV-1003"), 200)
    t.check(r.items == [], "no match", r.json)
    admin = t.status(t.get(f"/api/catalogue/clients/{t.ctx.alpha_client['id']}/products?search=BRV-1003", "admin"), 200)
    t.check(admin.items, "the draft exists for the admin")
    t.status(t.get(f"/api/store/products/{admin.items[0]['id']}"), 404)


@S.case("E-catalogues can be listed", priority=P3, expected="Bravia Acrylic Collection is listed with a download link")
def _(t):
    r = t.status(t.get("/api/store/catalogues"), 200)
    t.check(any(c["name"] == "Bravia Acrylic Collection" and c["downloadUrl"] for c in r.json), "catalogue listed", r.json)


@S.case("Published banners in sequence", priority=P2, expected="Monsoon surfaces sale, then Try the room visualizer; drafts hidden")
def _(t):
    r = t.status(t.get("/api/store/banners"), 200)
    t.check([b["name"] for b in r.json] == ["Monsoon surfaces sale", "Try the room visualizer"], "the two published banners", r.json)


@S.case("Offers list valid promo codes and ranges", priority=P2, expected="IVORY10 and Bravia acrylic range are listed")
def _(t):
    r = t.status(t.get("/api/store/offers"), 200)
    t.check({"IVORY10", "Bravia acrylic range"} <= {o["name"] for o in r.json}, "offers listed", r.json)


@S.case("Active packages are listed", priority=P2, expected="Room visualization and Professional custom design")
def _(t):
    r = t.status(t.get("/api/store/packages"), 200)
    t.check({"Room visualization", "Professional custom design"} <= {p["name"] for p in r.json}, "packages listed", r.json)
    t.ctx.store_packages = r.json


@S.case("Pincode check: served, not served, invalid", priority=P1,
        expected="400001 serviceable; 560001 not serviceable; 12 gives 400")
def _(t):
    r = t.status(t.get("/api/store/pincodes/400001"), 200)
    t.check(r.field("isServiceable") is True, "400001 is served", r.json)
    r = t.status(t.get("/api/store/pincodes/560001"), 200)
    t.check(r.field("isServiceable") is False, "560001 is not served", r.json)
    t.status(t.get("/api/store/pincodes/12"), 400)


# ====================================================================== Customer account
CUS = Suite("CUS", "Customer account", "End user", "End user: profile, addresses, wishlist")
S = CUS


@S.case("A new profile has only the mobile and the terms", priority=P1, needs=("customer_mobile",),
        expected="mobile set, profileComplete = false, terms version recorded")
def _(t):
    r = t.status(t.get("/api/customer/profile", "customer"), 200)
    t.check(r.field("mobile") == t.ctx.customer_mobile and r.field("profileComplete") is False and r.field("termsVersion"), "new profile", r.json)


@S.case("A name is required", kind=VALIDATION, priority=P2, needs=("customer_mobile",), expected="400")
def _(t):
    t.status(t.put("/api/customer/profile", "customer", {"name": "", "email": None}), 400)


@S.case("An invalid email is refused", kind=VALIDATION, priority=P3, needs=("customer_mobile",), expected="400")
def _(t):
    t.status(t.put("/api/customer/profile", "customer", {"name": "Riya Mehta", "email": "not-an-email"}), 400)


@S.case("Complete the profile", priority=P1, needs=("customer_mobile",), expected="200; profileComplete = true; email lower-cased")
def _(t):
    r = t.status(t.put("/api/customer/profile", "customer", {"name": "Riya Mehta", "email": "Riya@Example.com"}), 200)
    t.check(r.field("profileComplete") is True and r.field("email") == "riya@example.com", "profile complete", r.json)
    t.ctx.customer_user_id = r.field("userId")


@S.case("Customers never appear in Access Management", kind=SECURITY, priority=P1, needs=("customer_user_id",),
        expected="Not in the staff user list; their access page gives 404")
def _(t):
    r = t.status(t.get("/api/access/users?search=Riya%20Mehta&pageSize=100", "admin"), 200)
    t.check(t.ctx.customer_user_id not in [u["id"] for u in r.items], "not listed", r.json)
    t.status(t.get(f"/api/access/users/{t.ctx.customer_user_id}/access", "admin"), 404)


@S.case("Add addresses; the newest default wins", priority=P1, needs=("customer_user_id",),
        expected="First address is the default; a second one marked default takes over")
def _(t):
    home = {"label": "Home", "recipientName": "Riya Mehta", "recipientMobile": t.ctx.customer_mobile, "line": "12 Marine Drive",
            "city": "Mumbai", "state": "Maharashtra", "pincode": "400001"}
    r = t.status(t.post("/api/customer/addresses", "customer", home), 200)
    t.check(len(r.field("addresses", default=[])) == 1 and r.field("addresses", 0, "isDefault"), "first is default", r.json)
    r = t.status(t.post("/api/customer/addresses", "customer",
                        dict(home, label="Office", line="5 Hill Road", pincode="400050", recipientName="Arun Mehta", isDefault=True)), 200)
    default = next((a for a in r.field("addresses", default=[]) if a["isDefault"]), None)
    t.check(default and default["label"] == "Office" and len(r.field("addresses")) == 2, "Office is the default", r.json)
    t.ctx.home, t.ctx.office = home, default


@S.case("An address needs a valid pincode", kind=VALIDATION, priority=P2, needs=("home",), expected="400")
def _(t):
    t.status(t.post("/api/customer/addresses", "customer", dict(t.ctx.home, pincode="12")), 400)


@S.case("Edit an address", priority=P2, needs=("office",), expected="PUT changes the line and keeps it the default")
def _(t):
    o = t.ctx.office
    body = {k: o[k] for k in ("label", "recipientName", "recipientMobile", "line", "city", "state", "pincode")}
    r = t.status(t.put(f"/api/customer/addresses/{o['id']}", "customer", dict(body, line="7 Hill Road", isDefault=True)), 200)
    edited = next((a for a in r.field("addresses", default=[]) if a["id"] == o["id"]), {})
    t.check(edited.get("line") == "7 Hill Road" and edited.get("isDefault"), "the line changed", r.json)


@S.case("The same address is not saved twice", priority=P2, needs=("office",),
        expected="Adding the home address again (other case, extra spaces) keeps two addresses; editing another one into it gives 422")
def _(t):
    home = t.ctx.home
    again = dict(home, label="Flat", line="  12  marine DRIVE ", recipientName="RIYA MEHTA", isDefault=False)
    r = t.status(t.post("/api/customer/addresses", "customer", again), 200)
    t.check(len(r.field("addresses", default=[])) == 2, "still two addresses", r.json)
    o = t.ctx.office
    clash = {k: home[k] for k in ("recipientName", "recipientMobile", "line", "city", "state", "pincode")}
    t.status(t.put(f"/api/customer/addresses/{o['id']}", "customer", dict(clash, label=o["label"], isDefault=True)), 422)


@S.case("Removing the default makes the other address the default", priority=P2, needs=("office",),
        expected="One address left, and it is the default")
def _(t):
    r = t.status(t.delete(f"/api/customer/addresses/{t.ctx.office['id']}", "customer"), 200)
    t.check(len(r.field("addresses", default=[])) == 1 and r.field("addresses", 0, "isDefault"), "the other is default", r.json)


@S.case("Another customer's address can't be changed", kind=SECURITY, priority=P1, needs=("home",), expected="404")
def _(t):
    mine = t.status(t.get("/api/customer/profile", "customer"), 200).field("addresses", default=[])
    t.check(mine, "the customer has an address")
    t.status(t.delete(f"/api/customer/addresses/{mine[0]['id']}", "customer2"), 404)


@S.case("Save and remove a design in the wishlist", priority=P2, needs=("store_products", "customer_mobile"),
        expected="PUT adds BRV-1001 (available); GET lists it; DELETE empties the list")
def _(t):
    walnut = t.ctx.store_products["BRV-1001"]
    r = t.status(t.put(f"/api/customer/wishlist/{walnut['id']}", "customer"), 200)
    t.check([w["designCode"] for w in r.json] == ["BRV-1001"] and r.json[0]["isAvailable"], "saved", r.json)
    r = t.status(t.get("/api/customer/wishlist", "customer"), 200)
    t.check(len(r.json) == 1, "listed", r.json)
    r = t.status(t.delete(f"/api/customer/wishlist/{walnut['id']}", "customer"), 200)
    t.check(r.json == [], "removed", r.json)


@S.case("An unknown design can't be saved", kind=NEGATIVE, priority=P3, needs=("customer_mobile",), expected="404")
def _(t):
    t.status(t.put(f"/api/customer/wishlist/{data.UNKNOWN_ID}", "customer"), 404)


@S.case("Staff are not customers", kind=SECURITY, priority=P1, needs=("tokens",), expected="GET /api/customer/profile as admin gives 403")
def _(t):
    t.status(t.get("/api/customer/profile", "admin"), 403)


# ====================================================================== Cart, checkout and payment
CHK = Suite("CHK", "Cart, checkout and payment", "End user", "End user: cart, checkout, order confirmation, online payment")
S = CHK


@S.case("The cart refuses a finish the design doesn't have", kind=NEGATIVE, priority=P2, needs=("store_products", "customer_mobile"),
        expected="422")
def _(t):
    t.status(t.put(f"/api/customer/cart/{t.ctx.store_products['BRV-1002']['id']}", "customer", {"quantity": 12, "finish": "Velvet"}), 422)


@S.case("A design that isn't for sale can't be added", kind=NEGATIVE, priority=P3, needs=("customer_mobile",), expected="404")
def _(t):
    t.status(t.put(f"/api/customer/cart/{data.UNKNOWN_ID}", "customer", {"quantity": 1, "finish": None}), 404)


@S.case("A quantity of zero is refused", kind=VALIDATION, priority=P3, needs=("store_products", "customer_mobile"), expected="400")
def _(t):
    t.status(t.put(f"/api/customer/cart/{t.ctx.store_products['MER-3001']['id']}", "customer", {"quantity": 0, "finish": None}), 400)


@S.case("Add, change and remove cart lines", priority=P1, needs=("store_products", "customer_mobile"),
        expected="Two designs and 17 sheets; removing a line updates the totals; the line can be added back")
def _(t):
    ivory, merino, walnut = (t.ctx.store_products[c] for c in ("BRV-1002", "MER-3001", "BRV-1001"))
    t.status(t.put(f"/api/customer/cart/{walnut['id']}", "customer", {"quantity": 3, "finish": "Matte"}), 200)
    r = t.status(t.delete(f"/api/customer/cart/{walnut['id']}", "customer"), 200)
    t.check(r.field("designCount") == 0, "the removed line is gone", r.json)
    t.status(t.put(f"/api/customer/cart/{ivory['id']}", "customer", {"quantity": 12, "finish": "High gloss"}), 200)
    r = t.status(t.put(f"/api/customer/cart/{merino['id']}", "customer", {"quantity": 5, "finish": None}), 200)
    t.check(r.field("designCount") == 2 and r.field("itemCount") == 17, "2 designs, 17 sheets", r.json)
    r = t.status(t.get("/api/customer/cart", "customer"), 200)
    t.check(r.field("itemCount") == 17, "GET shows the same cart", r.json)
    t.ctx.cart_ready = True


def delivery(t):
    return {"recipientName": "Riya Mehta", "recipientMobile": t.ctx.customer_mobile, "line": "12 Marine Drive", "city": "Mumbai",
            "state": "Maharashtra", "pincode": "400001"}


@S.case("Checkout needs the terms", kind=VALIDATION, priority=P2, needs=("cart_ready",), expected="400")
def _(t):
    t.status(t.post("/api/customer/checkout", "customer", {"address": delivery(t), "acceptTerms": False}), 400)


@S.case("Checkout places one order per design, routed by pincode", priority=P1, needs=("cart_ready",),
        expected="BRV-1002 goes to the dealer serving 400001; MER-3001 (no dealer there) becomes a direct order; the cart empties")
def _(t):
    r = t.status(t.post("/api/customer/checkout", "customer", {"address": delivery(t), "acceptTerms": True}), 200)
    by_code = {o["designCode"]: o for o in r.json} if isinstance(r.json, list) else {}
    dealer_order, direct_order = by_code.get("BRV-1002"), by_code.get("MER-3001")
    t.check(dealer_order and direct_order, "two orders", r.json)
    t.check(dealer_order["route"] == "Dealer" and dealer_order["awaiting"] == "Dealer" and dealer_order["finish"] == "High gloss",
            "the dealer order", dealer_order)
    t.check(direct_order["route"] == "Direct" and direct_order["awaiting"] == "Client", "the direct order", direct_order)
    t.ctx.placed, t.ctx.dealer_order, t.ctx.direct_order = r.json, dealer_order, direct_order
    cart = t.status(t.get("/api/customer/cart", "customer"), 200)
    t.check(cart.field("designCount") == 0, "the cart is empty", cart.json)


@S.case("An empty cart can't be checked out", kind=NEGATIVE, priority=P2, needs=("placed",), expected="422")
def _(t):
    t.status(t.post("/api/customer/checkout", "customer", {"address": delivery(t), "acceptTerms": True}), 422)


@S.case("My orders list the new orders", priority=P1, needs=("placed",), expected="Both order codes are listed; detail opens")
def _(t):
    r = t.status(t.get("/api/customer/orders", "customer"), 200)
    t.check({o["code"] for o in r.items} >= {o["code"] for o in t.ctx.placed}, "both listed", r.json)
    t.status(t.get(f"/api/customer/orders/{t.ctx.dealer_order['id']}", "customer"), 200)


@S.case("Payment can't start before the order is confirmed", kind=NEGATIVE, priority=P1, needs=("dealer_order",), expected="409")
def _(t):
    t.status(t.get(f"/api/customer/orders/{t.ctx.dealer_order['id']}/payment", "customer"), 409)


@S.case("The dealer confirms part of the quantity; the customer is told", priority=P1, needs=("dealer_order",),
        expected="Dealer gets the order request; confirms 10 of 12; the customer sees Confirmed, awaiting the customer")
def _(t):
    oid = t.ctx.dealer_order["id"]
    t.check("order-request" in notice_kinds(t, "dealer", oid), "the dealer got the order request")
    t.status(t.post(f"/api/dealer/orders/{oid}/confirm", "dealer", {"quantity": 10, "deliveryDays": 4, "total": 6000}), 200)
    o = t.status(t.get(f"/api/customer/orders/{oid}", "customer"), 200)
    t.check(o.field("status") == "Confirmed" and o.field("awaiting") == "Customer" and o.field("confirmedQuantity") == 10
            and o.field("deliveryDays") == 4 and o.field("total") == 6000, "confirmed quantity, days and total", o.json)
    t.check("order-confirmed" in notice_kinds(t, "customer", oid), "the customer is told")
    t.check(o.field("needsReconfirmation") is False and bool(o.field("confirmationExpiresAtUtc")),
            "a fresh confirmation shows until when the stock is kept and is not waiting to be confirmed again", o.json)
    t.ctx.dealer_order_confirmed = True


@S.case("Payment quote and promo codes", priority=P1, needs=("dealer_order_confirmed",),
        expected="6000 payable with IVORY10 offered; ivory10 takes 600 off; another product's code gives 422")
def _(t):
    oid = t.ctx.dealer_order["id"]
    q = t.status(t.get(f"/api/customer/orders/{oid}/payment", "customer"), 200)
    t.check(q.field("payable") == 6000 and "IVORY10" in [x["code"] for x in q.field("offers", default=[])], "the quote", q.json)
    q = t.status(t.get(f"/api/customer/orders/{oid}/payment?promoCode=ivory10", "customer"), 200)
    t.check(q.field("discount") == 600 and q.field("payable") == 5400, "10% off, case-insensitive code", q.json)
    t.status(t.get(f"/api/customer/orders/{oid}/payment?promoCode=DOORSKIN5", "customer"), 422)
    t.status(t.get(f"/api/customer/orders/{oid}/payment?promoCode=NOSUCHCODE", "customer"), 422)


@S.case("Paying needs the terms", kind=VALIDATION, priority=P2, needs=("dealer_order_confirmed",), expected="400")
def _(t):
    t.status(t.post(f"/api/customer/orders/{t.ctx.dealer_order['id']}/payment", "customer", {"promoCode": "IVORY10", "acceptTerms": False}), 400)


@S.case("Open the online payment for the discounted amount", priority=P1, needs=("dealer_order_confirmed",),
        expected="A Fake gateway session for 5400; a second tap opens a second session (kept for the double-payment case)")
def _(t):
    r = t.status(t.post(f"/api/customer/orders/{t.ctx.dealer_order['id']}/payment", "customer", {"promoCode": "IVORY10", "acceptTerms": True}), 200)
    t.check(r.field("amount") == 5400 and r.field("gateway") == "Fake", "the session", r.json)
    t.ctx.order_session = r.json
    again = t.status(t.post(f"/api/customer/orders/{t.ctx.dealer_order['id']}/payment", "customer", {"promoCode": "IVORY10", "acceptTerms": True}), 200)
    t.check(again.field("paymentId") != r.field("paymentId"), "a second session", again.json)
    t.ctx.second_session = again.json


@S.case("A forged gateway signature is refused", kind=SECURITY, priority=P1, needs=("order_session",), expected="400; the payment stays unpaid")
def _(t):
    t.status(pay(t, "customer", t.ctx.order_session, signature="0" * 64), 400)
    p = t.status(t.get(f"/api/customer/payments/{t.ctx.order_session['paymentId']}", "customer"), 200)
    t.check(p.field("status") != "Paid", "not paid", p.json)


@S.case("Another customer can't see or verify my payment", kind=SECURITY, priority=P1, needs=("order_session",), expected="404 for both")
def _(t):
    t.status(t.get(f"/api/customer/payments/{t.ctx.order_session['paymentId']}", "customer2"), 404)
    t.status(pay(t, "customer2", t.ctx.order_session), 404)


@S.case("A signed payment is verified and the order is paid", priority=P1, needs=("order_session",),
        expected="Payment Paid; order PaymentDone with 5400 paid, IVORY10 and a 600 discount")
def _(t):
    r = t.status(pay(t, "customer", t.ctx.order_session), 200)
    t.check(r.field("status") == "Paid", "paid", r.json)
    o = t.status(t.get(f"/api/customer/orders/{t.ctx.dealer_order['id']}", "customer"), 200)
    t.check(o.field("status") == "PaymentDone" and o.field("amountPaid") == 5400 and o.field("promoCode") == "IVORY10"
            and o.field("discountAmount") == 600, "the order is paid with the code", o.json)
    t.ctx.order_paid = True


@S.case("Verifying again changes nothing", priority=P2, needs=("order_paid",), expected="200 Paid, idempotent")
def _(t):
    r = t.status(pay(t, "customer", t.ctx.order_session), 200)
    t.check(r.field("status") == "Paid", "still paid", r.json)


@S.case("A paid order can't be paid again", kind=NEGATIVE, priority=P1, needs=("order_paid",), expected="409")
def _(t):
    t.status(t.post(f"/api/customer/orders/{t.ctx.dealer_order['id']}/payment", "customer", {"promoCode": None, "acceptTerms": True}), 409)


@S.case("Payment notices and the admin payment list", priority=P1, needs=("order_paid",),
        expected="Dealer: order-paid and the address; customer: payment-received; admin sees the payment as Paid")
def _(t):
    oid = t.ctx.dealer_order["id"]
    t.check("order-paid" in notice_kinds(t, "dealer", oid), "the dealer is told")
    t.check("payment-received" in notice_kinds(t, "customer", oid), "the customer gets a receipt")
    d = t.status(t.get(f"/api/dealer/orders/{oid}", "dealer"), 200)
    t.check(d.field("deliveryAddress"), "the dealer sees the address", d.json)
    p = t.status(t.get("/api/billing/payments?search=" + t.ctx.order_session["code"], "admin"), 200)
    t.check([x["status"] for x in p.items] == ["Paid"], "the admin sees it", p.json)


@S.case("The company confirms the direct order", priority=P1, needs=("direct_order",),
        expected="Royal confirms 5 sheets; the customer sees Confirmed, awaiting the customer")
def _(t):
    did = t.ctx.direct_order["id"]
    t.status(t.post(f"/api/client/orders/{did}/confirm", "royal", {"quantity": 5, "deliveryDays": 6, "total": 4000}), 200)
    o = t.status(t.get(f"/api/customer/orders/{did}", "customer"), 200)
    t.check(o.field("status") == "Confirmed" and o.field("awaiting") == "Customer", "confirmed", o.json)


@S.case("Gateway webhooks need the gateway's signature", kind=SECURITY, priority=P1, expected="401 without a valid signature")
def _(t):
    t.status(t.post("/api/payments/webhook", raw=b'{"eventId":"x"}', headers={"Content-Type": "application/json"}), 401)


@S.case("A customer can't open someone else's order", kind=SECURITY, priority=P1, needs=("placed",), expected="404")
def _(t):
    r = t.status(t.get("/api/ordering/orders?pageSize=100", "admin"), 200)
    mine = {o["id"] for o in t.ctx.placed}
    other = next((o for o in r.items if o["id"] not in mine), None)
    t.check(other, "another order exists")
    t.status(t.get(f"/api/customer/orders/{other['id']}", "customer"), 404)
    t.status(t.get(f"/api/customer/orders/{t.ctx.dealer_order['id']}", "customer2"), 404)


def invoice_of(t, as_, related_id):
    r = t.status(t.get(f"/api/customer/invoices?relatedId={related_id}", as_), 200)
    return r.items[0] if r.items else None


def tax_adds_up(invoice):
    """Taxable + GST = total; CGST and SGST within the seller's state (24), IGST otherwise."""
    gst = invoice["cgst"] + invoice["sgst"] + invoice["igst"]
    if round(invoice["taxableValue"] + gst, 2) != round(invoice["total"], 2):
        return False
    if abs(invoice["taxableValue"] * 0.18 - gst) > 0.02:
        return False
    return (invoice["igst"] == 0 and invoice["cgst"] > 0) if invoice["placeOfSupply"] == "24" else (invoice["cgst"] == 0 and invoice["igst"] > 0)


@S.case("The paid order has a tax invoice", priority=P1, needs=("order_paid",),
        expected="One invoice DKV/yy-yy/nnnnnn for 5400 (GST included) from IONS Technograph LLP; the tax split adds up; the customer is told")
def _(t):
    oid = t.ctx.dealer_order["id"]
    i = invoice_of(t, "customer", oid)
    t.check(i, "an invoice for the order")
    t.check(re.fullmatch(r"DKV/\d\d-\d\d/\d{6}", i["number"]), "the GST number format (16 characters)", i["number"])
    t.check(i["total"] == 5400 and i["kind"] == "Consumer" and i["purpose"] == "order" and i["reference"] == t.ctx.dealer_order["code"],
            "the amount paid, to the customer", i)
    t.check(tax_adds_up(i), "taxable value + GST = total, split by the place of supply", i)
    t.check("invoice-issued" in notice_kinds(t, "customer", oid), "the customer is told the invoice is ready")
    t.ctx.order_invoice = i


@S.case("Download the invoice as a PDF", priority=P1, needs=("order_invoice",), expected="200 application/pdf, a PDF file named after the number")
def _(t):
    i = t.ctx.order_invoice
    r = t.status(t.get(f"/api/customer/invoices/{i['id']}/pdf", "customer"), 200)
    t.check(r.headers.get("content-type", "").startswith("application/pdf"), "a PDF", r.headers)
    t.check("%PDF" in str(r.json), "PDF content", r.json)
    t.check(i["number"].replace("/", "-") in r.headers.get("content-disposition", ""), "named after the invoice", r.headers)


@S.case("Another customer can't see or download my invoice", kind=SECURITY, priority=P1, needs=("order_invoice",), expected="Not listed; 404")
def _(t):
    t.check(invoice_of(t, "customer2", t.ctx.dealer_order["id"]) is None, "not listed for another customer")
    t.status(t.get(f"/api/customer/invoices/{t.ctx.order_invoice['id']}/pdf", "customer2"), 404)


@S.case("A GST invoice for a business needs a valid GSTIN, name and address", kind=VALIDATION, priority=P1, needs=("direct_order",),
        expected="400 with field errors for a bad GSTIN, a missing business name, and a state that isn't listed")
def _(t):
    did = t.ctx.direct_order["id"]
    bad = {"stateCode": "99", "companyName": "", "gstin": "27AAPFU0939F1ZX", "billingAddress": "4 Link Road, Mumbai 400053"}
    r = t.status(t.post(f"/api/customer/orders/{did}/payment", "customer", {"promoCode": None, "acceptTerms": True, "invoice": bad}), 400)
    errors = {k.lower() for k in (r.field("errors") or {})}
    t.check({"invoice.gstin", "invoice.companyname", "invoice.statecode"} <= errors, "field errors for each", r.json)


@S.case("Pay with a GST invoice for a business in another state", priority=P1, needs=("direct_order",),
        expected="Paid; a Business invoice to the company with its GSTIN, place of supply Maharashtra (27), IGST only; remembered for next time")
def _(t):
    did = t.ctx.direct_order["id"]
    business = {"stateCode": "27", "companyName": "QA Interiors LLP", "gstin": "27aapfu0939f1zv", "billingAddress": "4 Link Road, Andheri West, Mumbai 400053"}
    s = t.status(t.post(f"/api/customer/orders/{did}/payment", "customer", {"promoCode": None, "acceptTerms": True, "invoice": business}), 200)
    t.check(t.status(pay(t, "customer", s.json), 200).field("status") == "Paid", "paid")
    i = invoice_of(t, "customer", did)
    t.check(i and i["kind"] == "Business" and i["buyerGstin"] == "27AAPFU0939F1ZV" and i["buyerCompany"] == "QA Interiors LLP", "made out to the business", i)
    t.check(i["placeOfSupply"] == "27" and i["igst"] > 0 and i["cgst"] == 0 and tax_adds_up(i), "IGST for another state", i)
    p = t.status(t.get("/api/customer/invoices/preferences", "customer"), 200)
    t.check(p.field("gstin") == "27AAPFU0939F1ZV" and p.field("companyName") == "QA Interiors LLP" and p.field("stateCode") == "27",
            "the business is remembered", p.json)
    t.ctx.business_invoice = i


@S.case("Paying the same order twice refunds the second payment", priority=P1, needs=("order_paid", "second_session"),
        expected="The second checkout is verified as Refunded (given back automatically); the order keeps one payment and one invoice")
def _(t):
    oid = t.ctx.dealer_order["id"]
    r = t.status(pay(t, "customer", t.ctx.second_session), 200)
    t.check(r.field("status") == "Refunded" and "refunded automatically" in (r.field("failureReason") or ""), "refunded", r.json)
    o = t.status(t.get(f"/api/customer/orders/{oid}", "customer"), 200)
    t.check(o.field("amountPaid") == 5400 and o.field("status") == "PaymentDone", "the order is paid once", o.json)
    i = t.status(t.get(f"/api/customer/invoices?relatedId={oid}", "customer"), 200)
    t.check(len(i.items) == 1, "one invoice", i.json)
    p = t.status(t.get("/api/billing/payments?search=" + t.ctx.second_session["code"], "admin"), 200)
    t.check([x["status"] for x in p.items] == ["Refunded"], "the admin sees it refunded", p.json)
    t.status(pay(t, "customer", t.ctx.second_session), 200)
    again = t.status(t.get(f"/api/customer/payments/{t.ctx.second_session['paymentId']}", "customer"), 200)
    t.check(again.field("status") == "Refunded", "verifying again keeps it refunded", again.json)


# ====================================================================== Enquiries, packages, custom designs, requests
CED = Suite("CED", "Enquiries, packages and custom designs", "End user",
            "End user: enquiries, design packages, custom design requests; photo privacy")
S = CED


@S.case("An enquiry needs consent to be contacted", kind=VALIDATION, priority=P2, needs=("store_products", "customer_user_id"), expected="400")
def _(t):
    t.status(t.post("/api/customer/enquiries", "customer", {"productId": t.ctx.store_products["BRV-1001"]["id"],
                                                           "question": "Is this available in 1 mm?", "contactConsent": False}), 400)


@S.case("An enquiry question is at most 2000 characters", kind=VALIDATION, priority=P2, needs=("store_products", "customer_user_id"), expected="400")
def _(t):
    t.status(t.post("/api/customer/enquiries", "customer", {"productId": t.ctx.store_products["BRV-1001"]["id"],
                                                           "question": "a" * 2001, "contactConsent": True}), 400)


@S.case("Raise an enquiry about a design", priority=P1, needs=("store_products", "customer_user_id"),
        expected="200 AwaitingClient, prefilled with the customer's name and the design code; the company sees it")
def _(t):
    r = t.status(t.post("/api/customer/enquiries", "customer", {"productId": t.ctx.store_products["BRV-1001"]["id"],
                                                               "question": "Is this available in 1 mm thickness?", "contactConsent": True}), 200)
    t.check(r.field("status") == "AwaitingClient" and r.field("customerName") == "Riya Mehta" and "BRV-1001" in (r.field("subject") or ""),
            "prefilled enquiry", r.json)
    mine = t.status(t.get("/api/customer/enquiries", "customer"), 200)
    t.check(len(mine.json) == 1, "one enquiry", mine.json)
    t.status(t.get(f"/api/customer/enquiries/{r.field('id')}", "customer"), 200)
    t.status(t.get(f"/api/customer/enquiries/{r.field('id')}", "customer2"), 404)
    company = t.status(t.get("/api/client/enquiries?pageSize=100", "alpha"), 200)
    t.check(r.field("code") in [e["code"] for e in company.items], "Alpha sees it", company.json)


@S.case("A custom design needs a package", kind=NEGATIVE, priority=P1, needs=("store_packages", "customer_user_id"), expected="409")
def _(t):
    pro = next(p for p in t.ctx.store_packages if p["name"] == "Professional custom design")
    t.ctx.pro_package = pro
    t.status(t.post("/api/customer/design-requests", "customer",
                    {"packageId": pro["id"], "title": "Kitchen shutters", "brief": "Warm wood tones.", "referenceImageUploadKey": None}), 409)


@S.case("Buy a design package", priority=P1, needs=("pro_package",), expected="Session for the package price; paid; usable")
def _(t):
    pro = t.ctx.pro_package
    s = t.status(t.post(f"/api/customer/packages/{pro['id']}/purchase", "customer"), 200)
    t.check(s.field("amount") == pro["price"], "the package price", s.json)
    t.check(t.status(pay(t, "customer", s.json), 200).field("status") == "Paid", "paid")
    b = t.status(t.get("/api/customer/packages", "customer"), 200)
    t.check(len(b.json) == 1 and b.json[0]["isUsable"], "usable", b.json)
    t.ctx.package_bought = True


@S.case("Raise a custom design with a room photo", priority=P1, needs=("package_bought",),
        expected="Photo uploaded; request New with the customer's name; the package is used up and can't be reused (409)")
def _(t):
    key = upload_png(t, "customer", "design-reference", "my-kitchen.png")
    design = {"packageId": t.ctx.pro_package["id"], "title": "Kitchen shutters", "brief": "Warm wood tones, matte finish.",
              "referenceImageUploadKey": key}
    r = t.status(t.post("/api/customer/design-requests", "customer", design), 200)
    t.check(r.field("status") == "New" and r.field("customerName") == "Riya Mehta", "the request", r.json)
    t.ctx.design_id = r.field("id")
    b = t.status(t.get("/api/customer/packages", "customer"), 200)
    t.check(not b.json[0]["isUsable"], "used up", b.json)
    t.status(t.post("/api/customer/design-requests", "customer", dict(design, referenceImageUploadKey=None)), 409)
    mine = t.status(t.get("/api/customer/design-requests", "customer"), 200)
    t.check(len(mine.json) == 1, "listed", mine.json)


@S.case("Privacy: the customer sees their own room photo", kind=SECURITY, priority=P1, needs=("design_id",),
        expected="A photo link that downloads")
def _(t):
    r = t.status(t.get(f"/api/customer/design-requests/{t.ctx.design_id}", "customer"), 200)
    t.check(r.field("referenceImageUrl"), "a photo link", r.json)
    t.status(t.get(None, url=r.field("referenceImageUrl")), 200)


@S.case("Privacy: the admin sees that a photo exists, not the photo", kind=SECURITY, priority=P1, needs=("design_id",),
        expected="hasReferenceImage = true, referenceImageUrl = null")
def _(t):
    r = t.status(t.get(f"/api/engagement/design-requests/{t.ctx.design_id}", "admin"), 200)
    t.check(r.field("hasReferenceImage") and r.field("referenceImageUrl") is None, "no link for the admin", r.json)


@S.case("Privacy: the assigned designer sees the photo", kind=SECURITY, priority=P1, needs=("design_id", "meera_id"),
        expected="After assignment, Meera gets the link on her desk and in the console")
def _(t):
    rid = t.ctx.design_id
    t.status(t.put(f"/api/engagement/design-requests/{rid}/designer", "admin", {"designerId": t.ctx.meera_id}), 200)
    t.check(t.status(t.get(f"/api/designer/design-requests/{rid}", "meera"), 200).field("referenceImageUrl"), "on the desk")
    t.check(t.status(t.get(f"/api/engagement/design-requests/{rid}", "meera"), 200).field("referenceImageUrl"), "in the console")
    t.ctx.design_assigned = True


@S.case("Privacy: the result reaches the customer only when returned", kind=SECURITY, priority=P1, needs=("design_assigned", "store_products"),
        expected="Before return: hasResultImage but no link; after return: Delivered with a link; design-ready notice")
def _(t):
    rid = t.ctx.design_id
    t.status(t.post(f"/api/designer/design-requests/{rid}/start", "meera"), 200)
    # The hotspots on the customer's photo: the room is ready to return with them alone.
    walnut, oak = t.ctx.store_products["BRV-1001"]["id"], t.ctx.store_products["BRV-1002"]["id"]
    square = [{"x": 0.2, "y": 0.2}, {"x": 0.5, "y": 0.2}, {"x": 0.5, "y": 0.6}, {"x": 0.2, "y": 0.6}]
    hotspots = [{"id": "wall", "name": "Feature wall", "points": square, "suggestedProductIds": [walnut, oak], "pickProductId": walnut},
                {"id": "shutter", "name": "Top shutters", "points": square[:3], "suggestedProductIds": [], "pickProductId": None}]
    t.status(t.put(f"/api/designer/design-requests/{rid}/hotspots", "meera", {"hotspots": [dict(hotspots[0], points=square[:2])]}), 422)
    r = t.status(t.put(f"/api/designer/design-requests/{rid}/hotspots", "meera", {"hotspots": hotspots}), 200)
    t.check(r.field("isReadyToReturn") and len(r.field("hotspots")) == 2, "ready with hotspots", r.json)
    hidden = t.status(t.get(f"/api/customer/design-requests/{rid}", "customer"), 200)
    t.check(hidden.field("hotspots") == [], "hidden until returned", hidden.json)
    t.ctx.hotspots_set = True
    key = upload_png(t, "meera", "design-result", "kitchen-final.png")
    t.status(t.put(f"/api/designer/design-requests/{rid}/result", "meera", {"uploadKey": key}), 200)
    before = t.status(t.get(f"/api/customer/design-requests/{rid}", "customer"), 200)
    t.check(before.field("hasResultImage") and before.field("resultImageUrl") is None, "not yet visible", before.json)
    t.status(t.post(f"/api/designer/design-requests/{rid}/return", "meera"), 200)
    after = t.status(t.get(f"/api/customer/design-requests/{rid}", "customer"), 200)
    t.check(after.field("status") == "Delivered" and after.field("resultImageUrl"), "visible after return", after.json)
    t.status(t.get(None, url=after.field("resultImageUrl")), 200)
    t.check("design-ready" in notice_kinds(t, "customer", rid), "the customer is told")
    t.check(delivery_channels(t, after.field("code")) >= {"Email", "WhatsApp"}, "by email and WhatsApp")
    t.ctx.design_returned = True


@S.case("The customer saves versions of the returned room", priority=P1, needs=("hotspots_set", "design_returned"),
        expected="The customer sees the hotspots; a version with a design on a hotspot saves; an unknown hotspot is 422")
def _(t):
    rid = t.ctx.design_id
    r = t.status(t.get(f"/api/customer/design-requests/{rid}", "customer"), 200)
    t.check([h["id"] for h in r.field("hotspots")] == ["wall", "shutter"], "hotspots visible", r.json)
    oak = t.ctx.store_products["BRV-1002"]["id"]
    look = {"id": "v1", "name": "Warm walnut", "assignments": {"wall": oak}, "savedAtUtc": "2026-01-01T00:00:00Z"}
    saved = t.status(t.put(f"/api/customer/design-requests/{rid}/looks", "customer", {"looks": [look]}), 200)
    t.check(saved.field("looks")[0]["assignments"] == {"wall": oak}, "the version is saved", saved.json)
    t.status(t.put(f"/api/customer/design-requests/{rid}/looks", "customer", {"looks": [dict(look, assignments={"floor": oak})]}), 422)
    t.status(t.put(f"/api/customer/design-requests/{rid}/looks", "customer2", {"looks": [look]}), 404)


@S.case("Privacy: the admin never sees the customer's photo or design", kind=SECURITY, priority=P1, needs=("design_returned",),
        expected="Both links are null for the admin")
def _(t):
    r = t.status(t.get(f"/api/engagement/design-requests/{t.ctx.design_id}", "admin"), 200)
    t.check(r.field("resultImageUrl") is None and r.field("referenceImageUrl") is None, "no links", r.json)


@S.case("Privacy: another customer can't open or list the request", kind=SECURITY, priority=P1, needs=("design_id",),
        expected="404 for the request; an empty list")
def _(t):
    t.status(t.get(f"/api/customer/design-requests/{t.ctx.design_id}", "customer2"), 404)
    r = t.status(t.get("/api/customer/design-requests", "customer2"), 200)
    t.check(r.json == [], "nothing listed", r.json)


def delivery_channels(t, code):
    """The channels the design-ready notice about request `code` was queued on (admin view)."""
    r = t.status(t.get(f"/api/notifications?kind=design-ready&search={code}&pageSize=10", "admin"), 200)
    t.check(r.items, f"a design-ready notice for {code}", r.json)
    d = t.status(t.get(f"/api/notifications/{r.items[0]['id']}/deliveries", "admin"), 200)
    return {x["channel"] for x in d.json}


def captured(session, event_id):
    return {"eventId": event_id, "type": 0, "gatewayOrderId": session["gatewayOrderId"], "gatewayPaymentId": "pay_hook_" + event_id,
            "amountMinor": int(round(session["amount"] * 100)), "currency": session["currency"], "method": 1,
            "occurredAtUtc": "2026-01-01T00:00:00Z"}


@S.case("A signed gateway webhook completes a payment", priority=P1, needs=("store_packages",),
        expected="A second customer buys a package; the signed Captured event returns 204; the payment is Paid and the package usable")
def _(t):
    t.need("tokens")
    room = next(p for p in t.ctx.store_packages if p["name"] == "Room visualization")
    s = t.status(t.post(f"/api/customer/packages/{room['id']}/purchase", "customer2"), 200)
    t.status(webhook(t, captured(s.json, "evt_qa_" + data.RUN)), 204)
    p = t.status(t.get(f"/api/customer/payments/{s.field('paymentId')}", "customer2"), 200)
    t.check(p.field("status") == "Paid", "paid by the webhook", p.json)
    b = t.status(t.get("/api/customer/packages", "customer2"), 200)
    t.check(len(b.json) == 1 and b.json[0]["isUsable"], "the package is usable", b.json)
    t.ctx.hook_session = s.json


@S.case("A repeated webhook changes nothing", priority=P2, needs=("hook_session",),
        expected="The same event again returns 204; still one package")
def _(t):
    t.status(webhook(t, captured(t.ctx.hook_session, "evt_qa_" + data.RUN)), 204)
    b = t.status(t.get("/api/customer/packages", "customer2"), 200)
    t.check(len(b.json) == 1, "one package", b.json)


@S.case("A webhook body changed after signing is refused", kind=SECURITY, priority=P1, needs=("hook_session",),
        expected="401 when the signature doesn't match the body")
def _(t):
    import hashlib, hmac, json
    event = captured(t.ctx.hook_session, "evt_qa_tamper_" + data.RUN)
    signature = hmac.new(t.config["fakeGatewaySecret"].encode(), json.dumps(event).encode(), hashlib.sha256).hexdigest()
    event["amountMinor"] = 1
    t.status(t.post("/api/payments/webhook", raw=json.dumps(event).encode(),
                    headers={"Content-Type": "application/json", "X-Fake-Signature": signature}), 401)


@S.case("Share feedback; the admin sees it", priority=P2, needs=("customer_user_id",), expected="200; a customer-feedback notice for the admin")
def _(t):
    t.status(t.post("/api/customer/requests/feedback", "customer", {"topic": "Checkout", "note": "Smooth, but show delivery dates earlier."}), 200)
    r = t.status(t.get("/api/notifications?kind=customer-feedback", "admin"), 200)
    t.check(r.items, "the admin sees it", r.json)


@S.case("Ask for a copy of my data", priority=P2, needs=("customer_user_id",), expected="200")
def _(t):
    t.status(t.post("/api/customer/requests/data", "customer", {"kind": "Copy", "note": None}), 200)


@S.case("Download my data as a file", priority=P2, needs=("customer_user_id",), expected="200 JSON with the profile section and the export time")
def _(t):
    r = t.status(t.get("/api/customer/requests/data/export", "customer"), 200)
    t.check({"profile", "exportedAtUtc"} <= set(r.json), "has the profile and the export time", r.json)
    t.status(t.get("/api/customer/requests/data/export", "admin"), 403)


@S.case("An unknown data request kind is refused", kind=VALIDATION, priority=P3, needs=("customer_user_id",), expected="400")
def _(t):
    t.status(t.post("/api/customer/requests/data", "customer", {"kind": "Sell", "note": None}), 400)


@S.case("Publish to customer saves the areas and returns the room in one step", priority=P1, needs=("design_returned", "store_products"),
        expected="A second paid request: an empty publish is refused (422); publishing makes it Delivered with the areas and "
                 "their surface type; the customer is told by email and WhatsApp")
def _(t):
    pro = t.ctx.pro_package
    t.status(pay(t, "customer", t.status(t.post(f"/api/customer/packages/{pro['id']}/purchase", "customer"), 200).json), 200)
    key = upload_png(t, "customer", "design-reference", "my-bedroom.png")
    r = t.status(t.post("/api/customer/design-requests", "customer",
                        {"packageId": pro["id"], "title": "Bedroom wardrobe", "brief": None, "referenceImageUploadKey": key}), 200)
    rid, code = r.field("id"), r.field("code")
    t.status(t.put(f"/api/engagement/design-requests/{rid}/designer", "admin", {"designerId": t.ctx.meera_id}), 200)
    t.status(t.post(f"/api/designer/design-requests/{rid}/start", "meera"), 200)
    t.status(t.post(f"/api/designer/design-requests/{rid}/publish", "meera", {"hotspots": []}), 422)
    walnut = t.ctx.store_products["BRV-1001"]["id"]
    area = {"id": "door", "name": "Wardrobe door", "surfaceType": "Wardrobe", "pickProductId": walnut, "suggestedProductIds": [walnut],
            "points": [{"x": 0.1, "y": 0.1}, {"x": 0.4, "y": 0.1}, {"x": 0.4, "y": 0.9}, {"x": 0.1, "y": 0.9}]}
    p = t.status(t.post(f"/api/designer/design-requests/{rid}/publish", "meera", {"hotspots": [area]}), 200)
    t.check(p.field("status") == "Delivered" and p.field("deliveredAtUtc"), "delivered", p.json)
    mine = t.status(t.get(f"/api/customer/design-requests/{rid}", "customer"), 200)
    t.check([(h["id"], h["surfaceType"]) for h in mine.field("hotspots")] == [("door", "Wardrobe")], "the customer sees the area", mine.json)
    t.check(delivery_channels(t, code) >= {"Email", "WhatsApp"}, "told by email and WhatsApp")
    t.status(t.post(f"/api/designer/design-requests/{rid}/publish", "meera", {"hotspots": [area]}), 409, 422)


# ====================================================================== Scene library
SCN = Suite("SCN", "Scene library", "Designer", "Designer: sample rooms for the storefront visualizer; published ones for every visitor")
S = SCN

SQUARE = [{"x": 0.2, "y": 0.1}, {"x": 0.8, "y": 0.1}, {"x": 0.8, "y": 0.3}, {"x": 0.2, "y": 0.3}]


def store_scene(t, sid):
    r = t.status(t.get("/api/store/scenes"), 200)
    return next((x for x in r.json if x["id"] == sid), None)


@S.case("A designer adds a room; a draft stays off the storefront", priority=P1, needs=("tokens", "meera_id"),
        expected="201 with a SCN code and the photo; not in /api/store/scenes")
def _(t):
    key = upload_png(t, "meera", "scene-image", "kitchen-01.png")
    r = t.status(t.post("/api/designer/scenes", "meera", {"name": f"Kitchen {data.RUN}", "roomType": "Kitchen", "imageUploadKey": key}), 201)
    t.check(r.field("code", default="").startswith("SCN-") and r.field("isPublished") is False and r.field("hotspots") == [], "a draft", r.json)
    t.status(t.get(None, url=r.field("imageUrl")), 200)
    t.check(store_scene(t, r.field("id")) is None, "not on the storefront")
    t.ctx.scene = r.json


@S.case("A room needs a name, a type and a photo", kind=VALIDATION, priority=P2, needs=("scene",), expected="400 for each")
def _(t):
    t.status(t.post("/api/designer/scenes", "meera", {"name": "", "roomType": "Kitchen", "imageUploadKey": "tmp/x"}), 400)
    t.status(t.post("/api/designer/scenes", "meera", {"name": "Kitchen", "roomType": "", "imageUploadKey": "tmp/x"}), 400)
    t.status(t.post("/api/designer/scenes", "meera", {"name": "Kitchen", "roomType": "Kitchen", "imageUploadKey": ""}), 400)
    t.status(t.post("/api/designer/scenes", "meera", {"name": "x" * 101, "roomType": "Kitchen", "imageUploadKey": "tmp/x"}), 400)


@S.case("Publishing needs areas, each a closed outline inside the photo", kind=NEGATIVE, priority=P1, needs=("scene",),
        expected="422 with no areas, 2 corners, a corner outside the photo, or a 51-character surface type")
def _(t):
    sid = t.ctx.scene["id"]
    area = {"id": "a1", "name": "Upper cabinet 1", "points": SQUARE, "suggestedProductIds": [], "pickProductId": None}
    t.status(t.post(f"/api/designer/scenes/{sid}/publish", "meera", {"hotspots": []}), 422)
    t.status(t.post(f"/api/designer/scenes/{sid}/publish", "meera", {"hotspots": [dict(area, points=SQUARE[:2])]}), 422)
    t.status(t.post(f"/api/designer/scenes/{sid}/publish", "meera", {"hotspots": [dict(area, points=SQUARE[:3] + [{"x": 1.2, "y": 0.3}])]}), 422)
    t.status(t.post(f"/api/designer/scenes/{sid}/publish", "meera", {"hotspots": [dict(area, surfaceType="x" * 51)]}), 422)
    t.check(store_scene(t, sid) is None, "still not on the storefront")


@S.case("Publish shows the room to every visitor, guests included", priority=P1, needs=("scene", "store_products"),
        expected="Published; /api/store/scenes (no sign-in) has it with its areas, surface type, pick and a photo that downloads")
def _(t):
    sid, walnut = t.ctx.scene["id"], t.ctx.store_products["BRV-1001"]["id"]
    area = {"id": "upper", "name": "Upper cabinet 1", "surfaceType": "Upper cabinet", "points": SQUARE, "suggestedProductIds": [walnut], "pickProductId": walnut}
    r = t.status(t.post(f"/api/designer/scenes/{sid}/publish", "meera", {"hotspots": [area]}), 200)
    t.check(r.field("isPublished") and r.field("publishedAtUtc"), "published", r.json)
    shown = store_scene(t, sid)
    t.check(shown and shown["roomType"] == "Kitchen" and shown["hotspots"][0]["surfaceType"] == "Upper cabinet"
            and shown["hotspots"][0]["pickProductId"] == walnut, "on the storefront", shown)
    t.status(t.get(None, url=shown["imageUrl"]), 200)
    v = t.status(t.get("/api/designer/scenes/vocabulary", "meera"), 200)
    t.check("Kitchen" in v.field("roomTypes") and "Upper cabinet" in v.field("surfaceTypes"), "types suggested next time", v.json)
    listed = t.status(t.get("/api/designer/scenes?published=true&search=Kitchen", "meera"), 200)
    t.check(sid in [x["id"] for x in listed.items], "listed as published", listed.json)
    t.ctx.scene_published = True


@S.case("Editing a published room updates the storefront at once", priority=P1, needs=("scene_published",),
        expected="New name and type, and a second area: the room's page and /api/store/scenes both show them")
def _(t):
    sid = t.ctx.scene["id"]
    r = t.status(t.put(f"/api/designer/scenes/{sid}", "meera", {"name": f"Green kitchen {data.RUN}", "roomType": "Modular kitchen", "imageUploadKey": None}), 200)
    t.check(r.field("isPublished") and r.field("roomType") == "Modular kitchen", "renamed, still published", r.json)
    one = t.status(t.get(f"/api/designer/scenes/{sid}", "meera"), 200)
    areas = one.field("hotspots") + [{"id": "lower", "name": "Lower cabinet 1", "surfaceType": "Lower cabinet",
                                      "points": [{"x": 0.2, "y": 0.6}, {"x": 0.8, "y": 0.6}, {"x": 0.8, "y": 0.9}, {"x": 0.2, "y": 0.9}],
                                      "suggestedProductIds": [], "pickProductId": None}]
    saved = t.status(t.put(f"/api/designer/scenes/{sid}/hotspots", "meera", {"hotspots": areas}), 200)
    t.check(saved.field("isPublished") and len(saved.field("hotspots")) == 2, "two areas, still published", saved.json)
    shown = store_scene(t, sid)
    t.check(shown and shown["name"] == f"Green kitchen {data.RUN}" and [h["id"] for h in shown["hotspots"]] == ["upper", "lower"],
            "the storefront shows the change", shown)


@S.case("A published room keeps at least one area", kind=NEGATIVE, priority=P2, needs=("scene_published",), expected="422 for removing every area")
def _(t):
    t.status(t.put(f"/api/designer/scenes/{t.ctx.scene['id']}/hotspots", "meera", {"hotspots": []}), 422)


@S.case("Only designers with the scene library manage rooms", kind=SECURITY, priority=P1, needs=("scene",),
        expected="403 for a customer and a client user; 401 for a guest")
def _(t):
    for who in ("customer", "alpha"):
        t.status(t.get("/api/designer/scenes", who), 403)
        t.status(t.post(f"/api/designer/scenes/{t.ctx.scene['id']}/unpublish", who), 403)
    t.status(t.get("/api/designer/scenes"), 401)


@S.case("Unpublish takes the room off the storefront; delete removes it", priority=P1, needs=("scene_published",),
        expected="Unpublished: gone from /api/store/scenes, still a draft; deleted: 204, then 404")
def _(t):
    sid = t.ctx.scene["id"]
    r = t.status(t.post(f"/api/designer/scenes/{sid}/unpublish", "meera"), 200)
    t.check(r.field("isPublished") is False and len(r.field("hotspots")) == 2, "a draft again, areas kept", r.json)
    t.check(store_scene(t, sid) is None, "off the storefront")
    t.status(t.delete(f"/api/designer/scenes/{sid}", "meera"), 204)
    t.status(t.get(f"/api/designer/scenes/{sid}", "meera"), 404)

