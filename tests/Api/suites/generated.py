"""
Cases generated from the OpenAPI document, so every operation is checked the same way:

- SEC: anonymous callers get 401 (except the public operations), and roles from another area get 403.
- LST: every list or lookup without parameters answers 200 for its owner, with the paging envelope.
- NF:  a record id that doesn't exist gives 404.
- MAL: a body that isn't JSON gives 400.
- REQ: an empty JSON object fails validation with 400.
"""
import fnmatch
import re

from qa.data import UNKNOWN_ID
from qa.framework import CONTRACT, NEGATIVE, P1, P2, P3, SECURITY, VALIDATION, Suite


def area_for(path, config):
    for area in config["roles"]["areas"]:
        if path.startswith(area["prefix"]):
            return area
    return config["roles"]["areas"][-1]


def is_public(op, config):
    return any(fnmatch.fnmatch(op.key, pattern) for pattern in config["publicOperations"])


def concrete(op, config, value=UNKNOWN_ID):
    exception = config["notFoundExceptions"].get(op.key) or {}
    path = re.sub(r"\{[^}]+\}", exception.get("value", value), op.path)
    query = "&".join(f"{k}={v}" for k, v in op.required_query.items())
    return path + ("?" + query if query else "")


def build(catalogue, config):
    sec = Suite("SEC", "Authentication and role checks on every endpoint", "Security",
                "Every endpoint is protected by a permission policy (CONTRIBUTING.md)")
    lst = Suite("LST", "Every list and lookup answers its owner", "Contract", "API responses follow the documented shape")
    nf = Suite("NF", "Records that don't exist", "Negative", "Unknown ids return 404, not an error or another tenant's data")
    mal = Suite("MAL", "Malformed request bodies", "Validation", "Invalid input is rejected with 400 problem details")
    req = Suite("REQ", "Required fields", "Validation", "Required fields are validated with 400 and field errors")

    for op in sorted(catalogue.operations, key=lambda o: (o.path, o.method)):
        area = area_for(op.path, config)
        body = {} if op.has_body else None
        module = area["module"]

        if not is_public(op, config):
            sec.add(f"{op.key}: anonymous caller gets 401", _anonymous(op, config, body), SECURITY, P1,
                    "401 Unauthorized without a token", operations=(op.key,), module=module)
        refused = [] if is_public(op, config) or op.key in config["roles"]["anySignedIn"] else area["refused"]
        for role in refused:
            sec.add(f"{op.key}: {role} gets 403", _refused(op, config, role, body), SECURITY, P1,
                    f"403 Forbidden for the {role} role", operations=(op.key,), module=module)

        owner = area["owner"] or None
        if op.method == "GET" and not op.path_params:
            lst.add(f"{op.key} answers 200 for {owner or 'a guest'}", _lists(op, owner), CONTRACT, P2,
                    "200; paged lists return items, totalCount, pageNumber and pageSize", operations=(op.key,), module=module)

        if op.path_params and (op.method in ("GET", "DELETE") or (op.method in ("POST", "PUT") and not op.has_body)):
            exception = config["notFoundExceptions"].get(op.key, {})
            wanted = exception.get("status", 404)
            nf.add(f"{op.method} {op.path} with an unknown id gives {wanted}", _not_found(op, config, owner, wanted), NEGATIVE, P2,
                   f"{wanted} with a problem document", operations=(op.key,), module=module)

        if op.has_body and op.key != "POST /api/payments/webhook":
            mal.add(f"{op.key}: a body that isn't JSON gives 400", _malformed(op, config, owner), VALIDATION, P3,
                    "400 problem details", operations=(op.key,), module=module)
            if not op.path_params and catalogue.required_string_fields(op) and op.key != "POST /api/client-logs":
                req.add(f"{op.key}: an empty body fails validation", _required(op, owner), VALIDATION, P2,
                        "400 with field errors for " + ", ".join(catalogue.required_string_fields(op)), operations=(op.key,), module=module)
    return [sec, lst, nf, mal, req]


def _anonymous(op, config, body):
    def case(t):
        t.status(t.call(op.method, concrete(op, config), None, body), 401)
    return case


def _refused(op, config, role, body):
    def case(t):
        t.status(t.call(op.method, concrete(op, config), role, body), 403)
    return case


def _lists(op, owner):
    def case(t):
        r = t.status(t.get(op.path, owner), 200)
        if "PageNumber" in op.query_params:
            t.check(isinstance(r.json, dict) and {"items", "totalCount", "pageNumber", "pageSize"} <= set(r.json),
                    "the paging envelope is returned", r.json)
    return case


def _not_found(op, config, owner, wanted):
    def case(t):
        r = t.status(t.call(op.method, concrete(op, config), owner), wanted)
        if wanted == 404:
            t.check(isinstance(r.json, dict) and r.json.get("status") == 404, "a problem document is returned", r.json)
    return case


def _malformed(op, config, owner):
    def case(t):
        r = t.status(t.call(op.method, concrete(op, config), owner, raw=b'{"this is": not json',
                            headers={"Content-Type": "application/json"}), 400)
        t.check(isinstance(r.json, dict) and r.json.get("status") == 400, "a problem document is returned", r.json)
    return case


def _required(op, owner):
    def case(t):
        r = t.status(t.call(op.method, op.path, owner, {}), 400)
        t.check(isinstance(r.json, dict) and r.json.get("errors"), "field errors are listed", r.json)
    return case
