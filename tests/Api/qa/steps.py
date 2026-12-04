"""Reusable steps that several suites need: sign in, upload a file, pay through the fake gateway."""
from . import data


def sign_in(t, name, password=None, **credentials):
    """Signs in with an email or mobile and the password, stores the token as `name`, returns the response body."""
    body = dict(credentials, password=password or t.config["samplePassword"])
    r = t.status(t.post("/api/auth/login", body=body), 200)
    t.check(r.field("accessToken"), "an access token is returned")
    t.ctx.setdefault("tokens", {})[name] = r.field("accessToken")
    t.ctx.setdefault("sessions", {})[name] = r.json
    return r.json


def upload(t, as_, purpose, file_name, content_type, content):
    """Asks for an upload ticket, PUTs the file to the ticket URL, returns the upload key."""
    ticket = t.status(t.post("/api/files/uploads", as_, {"purpose": purpose, "fileName": file_name,
                                                        "contentType": content_type, "sizeBytes": len(content)}), 200)
    t.check(ticket.field("uploadKey") and ticket.field("url"), "the ticket has an upload key and a URL", ticket.json)
    t.status(t.call(ticket.field("method") or "PUT", raw=content, headers=ticket.field("headers") or {},
                    url=ticket.field("url")), 200, 204)
    return ticket.field("uploadKey")


def upload_png(t, as_, purpose, file_name="qa.png"):
    return upload(t, as_, purpose, file_name, "image/png", data.png())


def upload_pdf(t, as_, purpose, file_name="qa.pdf"):
    return upload(t, as_, purpose, file_name, "application/pdf", data.pdf())


def pay(t, as_, session, signature=None):
    """Completes a payment the way the fake gateway's checkout would, then verifies it with the API."""
    payment_id = "pay_qa_" + session["paymentId"][:8]
    sig = signature or data.sign_payment(t.config["fakeGatewaySecret"], session["gatewayOrderId"], payment_id)
    return t.post(f"/api/customer/payments/{session['paymentId']}/verify", as_,
                  {"gatewayOrderId": session["gatewayOrderId"], "gatewayPaymentId": payment_id, "signature": sig})


def notice_kinds(t, as_, related_id):
    r = t.get("/api/me/notifications?pageSize=100", as_)
    return {x["kind"] for x in r.items if x.get("relatedId") == related_id} if r.status == 200 else set()


def today(t):
    return data.today(t.config["businessUtcOffsetMinutes"])


def webhook(t, event):
    """Posts a gateway event signed the way the fake gateway signs it (HMAC-SHA256 of the body, X-Fake-Signature)."""
    import hashlib
    import hmac
    import json
    body = json.dumps(event).encode()
    signature = hmac.new(t.config["fakeGatewaySecret"].encode(), body, hashlib.sha256).hexdigest()
    return t.post("/api/payments/webhook", raw=body, headers={"Content-Type": "application/json", "X-Fake-Signature": signature})
