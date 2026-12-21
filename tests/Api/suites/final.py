"""
Run last: background delivery, abuse protection (lockout, rate limits), and checks over every
request the run made (error format, headers, status codes, response times, endpoint coverage).
"""
import base64
import json
import time

from qa import data
from qa.framework import CONTRACT, FUNCTIONAL, NEGATIVE, P1, P2, P3, PERFORMANCE, SECURITY, Suite
from qa.report import percentile

# ====================================================================== Background delivery
BG = Suite("BG", "Background message delivery", "Notifications", "Notifications are delivered by the background service")
S = BG


@S.case("Reminder messages are delivered in the background", priority=P1, needs=("tokens",),
        expected="Within 30 seconds every delivery of a dealer activation reminder is Sent")
def _(t):
    t.status(t.post("/api/me/push-devices", "alpha", {"token": "ExponentPushToken[qa]", "platform": "android"}), 204)
    deadline, states = time.time() + 30, []
    while time.time() < deadline:
        r = t.status(t.get("/api/notifications?kind=dealer-activation-reminder", "admin"), 200)
        if r.items:
            d = t.status(t.get(f"/api/notifications/{r.items[0]['id']}/deliveries", "admin"), 200)
            states = [x["state"] for x in d.json] if isinstance(d.json, list) else []
            if states and all(s == "Sent" for s in states):
                break
        time.sleep(2)
    t.check(states and all(s == "Sent" for s in states), "all deliveries sent", states)


# ====================================================================== Abuse protection and injection
ABU = Suite("ABU", "Abuse protection and hostile input", "Security", "OWASP API Top 10: authentication, injection, mass assignment")
S = ABU


@S.case("Search text is treated as text, not SQL", kind=SECURITY, priority=P1, needs=("tokens",),
        expected="Injection strings in search return 200 with no rows on several lists")
def _(t):
    for path in ("/api/partners/clients", "/api/ordering/orders", "/api/access/user-management", "/api/store/products"):
        for probe in ("' OR '1'='1", "1; DROP TABLE Clients--", "%' OR 1=1 --"):
            from urllib.parse import quote
            r = t.status(t.get(f"{path}?search={quote(probe)}", None if path.startswith("/api/store") else "admin"), 200)
            t.check(r.field("totalCount") == 0, f"{path}: no rows for {probe!r}", r.json)


@S.case("Over-long search text is refused", kind=NEGATIVE, priority=P2, needs=("tokens",),
        expected="400 with an error on the search parameter for 257 characters; 200 for 256")
def _(t):
    for path, who in (("/api/partners/clients", "admin"), ("/api/store/products", None)):
        r = t.status(t.get(f"{path}?search={'a' * 257}", who), 400)
        t.check("search" in (r.json or {}).get("errors", {}), f"{path}: the error names the search parameter", r.json)
        t.status(t.get(f"{path}?search={'a' * 256}", who), 200)


@S.case("A token signed with 'none' is refused", kind=SECURITY, priority=P1, expected="401")
def _(t):
    def b64(obj):
        return base64.urlsafe_b64encode(json.dumps(obj).encode()).rstrip(b"=").decode()
    token = b64({"alg": "none", "typ": "JWT"}) + "." + b64({"sub": data.UNKNOWN_ID, "permission": "SuperAdmin.Clients.View",
                                                          "exp": 4102444800}) + "."
    t.status(t.get("/api/partners/clients", ("alg-none token", token)), 401)


@S.case("Extra fields can't change protected values", kind=SECURITY, priority=P1, needs=("customer_user_id",),
        expected="Sending mobile and userId in a profile update leaves them unchanged")
def _(t):
    before = t.status(t.get("/api/customer/profile", "customer"), 200).json
    t.status(t.put("/api/customer/profile", "customer", {"name": "Riya Mehta", "email": "riya@example.com", "mobile": "+919999999999",
                                                         "userId": data.UNKNOWN_ID, "termsVersion": "1999-01"}), 200)
    after = t.status(t.get("/api/customer/profile", "customer"), 200).json
    t.check(after["mobile"] == before["mobile"] and after["userId"] == before["userId"]
            and after["termsVersion"] == before["termsVersion"], "unchanged", after)


@S.case("Script in text fields comes back as plain data", kind=SECURITY, priority=P2, needs=("customer_user_id",),
        expected="The API stores and returns the text as JSON, never as HTML (Content-Type is JSON)")
def _(t):
    r = t.status(t.post("/api/customer/requests/feedback", "customer", {"topic": "<script>alert(1)</script>", "note": "<img src=x onerror=alert(1)>"}), 200)
    t.check("json" in (r.headers.get("content-type") or ""), "a JSON response", r.headers)


@S.case("An account locks after repeated wrong passwords", kind=SECURITY, priority=P1, needs=("employee_body",),
        expected="Wrong passwords 1-4 get 401; the 5th locks the account (423, auth.locked_out, says to try again in 15 minutes) and the right password is refused the same way")
def _(t):
    email = t.ctx.employee_body["email"]
    for _ in range(4):
        t.status(t.post("/api/auth/login", body={"email": email, "password": "Wrong!Password123"}), 401)
    locked = t.status(t.post("/api/auth/login", body={"email": email, "password": "Wrong!Password123"}), 423)
    t.check(locked.field("errorCode") == "auth.locked_out" and "15 minutes" in (locked.field("detail") or ""), "the lock is explained", locked.json)
    t.status(t.post("/api/auth/login", body={"email": email, "password": t.config["newPassword"]}), 423)


@S.case("Sign-in is rate limited per address", kind=SECURITY, priority=P1,
        expected="Rapid sign-in attempts get 429 with Retry-After within the configured 10 per minute")
def _(t):
    statuses, r = [], None
    for _ in range(15):
        r = t.call("POST", "/api/auth/login", None, {"email": f"nobody.{data.RUN}@example.com", "password": "Wrong!Password123"},
                   wait_on_rate_limit=False)
        statuses.append(r.status)
        if r.status == 429:
            break
    t.check(429 in statuses, "a 429 is returned", statuses)
    retry_after = r.headers.get("retry-after") or ""
    t.check(retry_after.isdigit() and 1 <= int(retry_after) <= 60, "Retry-After gives the seconds to wait", retry_after)


# ====================================================================== Checks over every response
CON = Suite("CON", "Response contract across all requests", "Contract", "One error shape, security headers and correlation ids everywhere")
S = CON


def api_exchanges(t):
    return [e for e in t.client.exchanges if not e.is_storage and e.status > 0]


@S.case("No request caused a server error", kind=CONTRACT, priority=P1, expected="No 5xx response in the whole run")
def _(t):
    errors = [f"{e.case_id} {e.method} {e.path} -> {e.status}" for e in api_exchanges(t) if e.status >= 500]
    t.check(not errors, f"no 5xx in {len(api_exchanges(t))} requests", errors[:20])


@S.case("Every error is a problem document with a code and a trace id", kind=CONTRACT, priority=P2,
        expected="All 4xx responses are JSON with status, title, errorCode and traceId")
def _(t):
    bad = []
    for e in api_exchanges(t):
        if 400 <= e.status < 500 and e.path.startswith("/api/"):
            body = e.response_body
            if not (isinstance(body, dict) and body.get("status") == e.status and body.get("title") and body.get("errorCode") and body.get("traceId")):
                bad.append(f"{e.case_id} {e.method} {e.path.split('?')[0]} -> {e.status}: {str(body)[:80]}")
    t.check(not bad, "every error has the standard shape", bad[:20])


@S.case("Every response carries the security headers", kind=SECURITY, priority=P2,
        expected="X-Content-Type-Options and X-Frame-Options on every API response")
def _(t):
    bad = sorted({f"{e.method} {e.path.split('?')[0]}" for e in api_exchanges(t)
                  if e.path.startswith("/api/") and (e.headers.get("x-content-type-options") != "nosniff" or e.headers.get("x-frame-options") != "DENY")})
    t.check(not bad, "headers everywhere", bad[:20])


@S.case("Every response carries a correlation id", kind=CONTRACT, priority=P3, expected="X-Correlation-Id on every API response")
def _(t):
    bad = sorted({f"{e.method} {e.path.split('?')[0]} ({e.status})" for e in api_exchanges(t)
                  if e.path.startswith("/api/") and not e.headers.get("x-correlation-id")})
    t.check(not bad, "a correlation id everywhere", bad[:20])


@S.case("Status codes returned are documented in OpenAPI", kind=CONTRACT, priority=P3,
        expected="Every status returned is in OpenAPI; only anonymous operations skip the Bearer requirement")
def _(t):
    catalogue = t.ctx.catalogue
    seen = catalogue.observed(t.client.exchanges)
    undocumented_success = [f"{op.key} -> {s}" for op in catalogue.operations
                            for s in sorted(seen.get(op.key, ())) if s and s < 300 and s not in op.documented_statuses]
    t.check(not undocumented_success, "every success code is documented", undocumented_success[:20])
    missing_errors = [f"{op.key} -> {s}" for op in catalogue.operations
                      for s in sorted(seen.get(op.key, ())) if s >= 400 and s not in op.documented_statuses]
    t.check(not missing_errors, "every error code is documented", missing_errors[:20])
    wrong_security = [op.key for op in catalogue.operations if op.security == _public(t, op)]
    t.check(not wrong_security, "Bearer is required exactly on the signed-in operations", wrong_security[:20])


def _public(t, op):
    from suites.generated import is_public
    return is_public(op, t.config) or op.path.startswith("/api/customer/auth/")


# ====================================================================== Response times
PRF = Suite("PRF", "Response times", "Performance", "Interactive endpoints answer quickly")
S = PRF


@S.case("Every operation answers within the p95 threshold", kind=PERFORMANCE, priority=P2,
        expected="p95 per operation below the configured threshold (single client)")
def _(t):
    limit = t.config["performance"]["p95Ms"]
    by_op = {}
    for e in api_exchanges(t):
        op = t.ctx.catalogue.match(e.method, e.path)
        if op:
            by_op.setdefault(op.key, []).append(e.elapsed_ms)
    slow = [f"{k}: p95 {percentile(v, 95):.0f} ms" for k, v in by_op.items() if percentile(v, 95) > limit]
    overall = [e.elapsed_ms for e in api_exchanges(t)]
    t.case.actual = f"Overall p50 {percentile(overall, 50):.0f} ms, p95 {percentile(overall, 95):.0f} ms, max {max(overall):.0f} ms."
    t.check(not slow, f"all operations under {limit} ms at p95", slow)


# ====================================================================== Coverage
COV = Suite("COV", "Endpoint coverage", "Contract", "Every endpoint in the API is tested")
S = COV


@S.case("Every operation in OpenAPI was called successfully", kind=CONTRACT, priority=P2,
        expected="Each operation has at least one 2xx response in this run")
def _(t):
    catalogue = t.ctx.catalogue
    seen = catalogue.observed(t.client.exchanges)
    # A reset can only succeed when the run can read the reset email (File email provider, "outboxFolder").
    needs_outbox = () if t.config.get("outboxFolder") else ("POST /api/auth/reset-password",)
    gaps = [f"{o.key} (seen {sorted(seen.get(o.key, ())) or 'never'})" for o in catalogue.operations
            if o.key not in needs_outbox and not any(200 <= s < 300 for s in seen.get(o.key, ()))]
    t.case.actual = f"{len(catalogue.operations) - len(gaps)} of {len(catalogue.operations)} operations called successfully."
    t.check(not gaps, "no operation left untested", gaps)
