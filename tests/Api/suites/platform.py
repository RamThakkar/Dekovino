"""Platform behaviour every client relies on: health, documentation, errors, headers, CORS, browser logs."""
from qa.framework import CONTRACT, FUNCTIONAL, NEGATIVE, P1, P2, P3, SECURITY, Suite

PLATFORM = Suite("PLT", "Platform and API conventions", "Platform", "Non-functional: operability and API conventions")
S = PLATFORM


@S.case("Liveness probe answers", priority=P1, expected="GET /health/live returns 200")
def _(t):
    t.status(t.get("/health/live"), 200)


@S.case("Readiness probe reports the database and cache", priority=P1, expected="GET /health/ready returns 200 (Healthy or Degraded)")
def _(t):
    r = t.status(t.get("/health/ready"), 200)
    t.check(r.json is not None, "the probe returns a body", r.json)


@S.case("OpenAPI document is published", kind=CONTRACT, priority=P1,
        expected="GET /openapi/v1.json returns 200 with paths and a Bearer security scheme")
def _(t):
    r = t.status(t.get("/openapi/v1.json"), 200)
    t.check(len(r.field("paths", default={})) > 0, "the document lists paths")
    t.check("Bearer" in r.field("components", "securitySchemes", default={}), "the document declares Bearer authentication")


@S.case("Swagger UI is served", priority=P3, expected="GET /swagger/index.html returns 200")
def _(t):
    t.status(t.get("/swagger/index.html"), 200)


@S.case("Every operation is documented with a summary or name and a tag", kind=CONTRACT, priority=P3,
        expected="Each OpenAPI operation has an operationId and a tag")
def _(t):
    ops = t.ctx.catalogue.operations
    missing = [o.key for o in ops if not o.operation_id or o.tag == "(none)"]
    t.check(not missing, "every operation has an operationId and a tag", missing)
    no_summary = [o.key for o in ops if not o.summary]
    if no_summary:
        t.observe(f"{len(no_summary)} of {len(ops)} operations have no summary in Swagger, for example: {', '.join(no_summary[:5])}.")


@S.case("An unknown route returns a problem response", kind=NEGATIVE, priority=P3, needs=("tokens",),
        expected="GET /api/does-not-exist: 401 for a guest (routes aren't revealed), 404 problem document when signed in")
def _(t):
    t.status(t.get("/api/does-not-exist"), 401)
    r = t.status(t.get("/api/does-not-exist", "admin"), 404)
    t.check(isinstance(r.json, dict) and r.json.get("status") == 404, "the body is a problem document", r.json)


@S.case("A protected endpoint refuses an anonymous caller", kind=SECURITY, priority=P1,
        expected="GET /api/partners/clients without a token returns 401")
def _(t):
    t.status(t.get("/api/partners/clients"), 401)


@S.case("A forged token is refused", kind=SECURITY, priority=P1,
        expected="A syntactically valid JWT with a wrong signature returns 401")
def _(t):
    forged = ("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTAwMDAtMDAwMC0wMDAwMDAwMDAwMDEiLCJwZXJtaXNzaW9uIjoi"
              "U3VwZXJBZG1pbi5DbGllbnRzLlZpZXciLCJleHAiOjQxMDI0NDQ4MDB9.c2lnbmF0dXJlLWlzLXdyb25n")
    t.status(t.get("/api/partners/clients", ("forged token", forged)), 401)


@S.case("Security headers are sent", kind=SECURITY, priority=P2,
        expected="nosniff, DENY framing, no-referrer and a deny-all CSP on API responses")
def _(t):
    r = t.get("/health/live")
    h = r.headers
    t.check(h.get("x-content-type-options") == "nosniff", "X-Content-Type-Options is nosniff", h)
    t.check(h.get("x-frame-options") == "DENY", "X-Frame-Options is DENY", h)
    t.check(h.get("referrer-policy") == "no-referrer", "Referrer-Policy is no-referrer", h)
    t.check("default-src 'none'" in (h.get("content-security-policy") or ""), "the CSP denies everything by default", h)


@S.case("A correlation id is echoed back", priority=P2, expected="The X-Correlation-Id sent is returned on the response")
def _(t):
    r = t.get("/health/live", headers={"X-Correlation-Id": "qa-correlation-123"})
    t.check(r.headers.get("x-correlation-id") == "qa-correlation-123", "the same correlation id comes back", r.headers)
    r = t.get("/health/live")
    t.check(bool(r.headers.get("x-correlation-id")), "one is generated when none is sent", r.headers)


@S.case("CORS allows the configured web app origin", kind=SECURITY, priority=P2,
        expected="A preflight from an allowed origin gets Access-Control-Allow-Origin for that origin")
def _(t):
    origin = t.config["allowedOrigin"]
    r = t.call("OPTIONS", "/api/auth/login", headers={"Origin": origin, "Access-Control-Request-Method": "POST",
                                                     "Access-Control-Request-Headers": "content-type"})
    t.check(r.status in (200, 204), "the preflight succeeds", r.status)
    t.check(r.headers.get("access-control-allow-origin") == origin, "the origin is allowed", r.headers)


@S.case("CORS refuses an unknown origin", kind=SECURITY, priority=P2,
        expected="A preflight from https://evil.example gets no Access-Control-Allow-Origin header")
def _(t):
    r = t.call("OPTIONS", "/api/auth/login", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
    t.check(not r.headers.get("access-control-allow-origin"), "no allow-origin header for an unknown origin", r.headers)


@S.case("Browser errors can be reported", priority=P3, expected="POST /api/client-logs without a token is accepted")
def _(t):
    r = t.post("/api/client-logs", body={"level": "error", "message": "QA suite: test browser error",
                                         "timestampUtc": "2026-01-01T00:00:00Z",
                                         "context": {"correlationId": "qa", "traceId": None, "source": "qa-suite", "url": "/qa"}})
    t.status(r, 200, 202, 204)


@S.case("A request body over the size limit is refused", kind=NEGATIVE, priority=P3,
        expected="An 11 MB body (limit 10 MB) returns 413")
def _(t):
    big = b'{"x":"' + b"a" * (11 * 1024 * 1024) + b'"}'
    r = t.post("/api/client-logs", raw=big, headers={"Content-Type": "application/json"})
    t.check(r.status in (0, 400, 413), "the oversized body is refused (413, 400 or the connection is closed)", r.status)
    if r.status != 413:
        t.observe(f"An oversized body returned {r.status}; 413 Payload Too Large would be clearer.")
