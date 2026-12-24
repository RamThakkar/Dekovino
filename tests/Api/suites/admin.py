"""
Super Admin management screens, each tested end to end on records the suite creates itself
(a QA client with its own brand, products, dealers and users), so the sample data stays intact.
"""
import uuid

from qa import data
from qa.framework import FUNCTIONAL, NEGATIVE, P1, P2, P3, SECURITY, VALIDATION, Suite
from qa.steps import sign_in, today, upload, upload_pdf, upload_png

RUN = data.RUN


def day_offset(t, days):
    return data.iso(data.plus(today(t), days))


# ====================================================================== Users, designers, access, dashboards
ACC = Suite("ACC", "Users, designers and access", "Super Admin",
            "Super Admin: user management, designer access, access management, dashboard access")
S = ACC


@S.case("Roles and user-management options are listed", priority=P2, needs=("tokens",),
        expected="System roles with ids; roles and portal modules for the user form")
def _(t):
    roles = t.status(t.get("/api/access/roles", "admin"), 200).json
    t.check(any(r["name"] == "Employee" for r in roles), "the Employee role exists", roles)
    t.ctx.role_ids = {r["name"]: r["id"] for r in roles}
    options = t.status(t.get("/api/access/user-management/options", "admin"), 200)
    t.check({"overview", "manage-clients"} <= {m["key"] for m in options.field("modules", default=[])}, "portal modules listed", options.json)


@S.case("Create an employee with module access", priority=P1, needs=("role_ids",),
        expected="201; the user has View on Overview and View + Edit on Manage clients")
def _(t):
    body = {"name": f"QA Employee {RUN}", "role": "Employee", "referenceId": f"EMP-QA{RUN}",
            "email": f"qa.employee.{RUN}@example.com", "whatsApp": data.mobile("+9195"), "password": t.config["newPassword"],
            "modules": [{"key": "overview", "view": True, "add": False, "edit": False},
                        {"key": "manage-clients", "view": True, "add": False, "edit": True}]}
    r = t.status(t.post("/api/access/user-management", "admin", body), 201)
    t.check(r.field("role") == "Employee" and r.field("isActive"), "an active employee", r.json)
    t.ctx.employee, t.ctx.employee_body = r.json, body


@S.case("A user can be created with no modules, then given access", priority=P1, needs=("role_ids",),
        expected="201 with an empty module list and a USR code; PUT adds a module; two such users get different codes")
def _(t):
    def make(tag, mobile):
        body = {"name": f"QA NoModules{tag} {RUN}", "role": "Employee", "referenceId": f"EMP-N{tag}{RUN}",
                "email": f"qa.nomod{tag}.{RUN}@example.com", "whatsApp": data.mobile(mobile), "password": t.config["newPassword"], "modules": []}
        return body, t.status(t.post("/api/access/user-management", "admin", body), 201)
    body, a = make("A", "+9192")
    _, b = make("B", "+9191")
    t.check(a.field("modules") == [], "no modules at first", a.json)
    t.check(a.field("code") != b.field("code") or a.field("code") is None, "each user has its own code", (a.json, b.json))
    body["modules"] = [{"key": "overview", "view": True, "add": False, "edit": False}]
    r = t.status(t.put(f"/api/access/user-management/{a.field('id')}", "admin", {k: v for k, v in body.items() if k != "password"}), 200)
    t.check([m["key"] for m in r.field("modules")] == ["overview"], "the module is saved", r.json)


@S.case("Deactivate, reactivate and delete a user", priority=P1, needs=("role_ids",),
        expected="Deactivate 200 and sign-in is refused; delete while active 422; reactivate 200 and sign-in works; deactivate then delete 204 and the user is gone; own account refused")
def _(t):
    body = {"name": f"QA Leaver {RUN}", "role": "Employee", "referenceId": f"EMP-QL{RUN}",
            "email": f"qa.leaver.{RUN}@example.com", "whatsApp": data.mobile("+9193"), "password": t.config["newPassword"],
            "modules": [{"key": "overview", "view": True, "add": False, "edit": False}]}
    uid = t.status(t.post("/api/access/user-management", "admin", body), 201).field("id")
    sign_in(t, "leaver", email=body["email"], password=t.config["newPassword"])
    t.status(t.delete(f"/api/access/user-management/{uid}", "admin"), 422)
    r = t.status(t.post(f"/api/access/user-management/{uid}/deactivate", "admin"), 200)
    t.check(r.field("isActive") is False, "the user is inactive", r.json)
    t.status(t.post("/api/auth/login", body={"email": body["email"], "password": t.config["newPassword"]}), 401)
    r = t.status(t.post(f"/api/access/user-management/{uid}/reactivate", "admin"), 200)
    t.check(r.field("isActive") is True, "the user is active again", r.json)
    sign_in(t, "leaver", email=body["email"], password=t.config["newPassword"])
    t.status(t.post(f"/api/access/user-management/{uid}/deactivate", "leaver"), 403)
    t.status(t.post(f"/api/access/user-management/{uid}/deactivate", "admin"), 200)
    t.status(t.delete(f"/api/access/user-management/{uid}", "admin"), 204)
    t.status(t.get(f"/api/access/user-management/{uid}", "admin"), 404)


@S.case("The same email can't be used twice", kind=NEGATIVE, priority=P2, needs=("employee",), expected="409")
def _(t):
    body = dict(t.ctx.employee_body, referenceId=f"EMP-QB{RUN}", whatsApp=data.mobile("+9194"))
    t.status(t.post("/api/access/user-management", "admin", body), 409)


@S.case("Edit or Add without View is refused", kind=VALIDATION, priority=P3, needs=("employee",), expected="400")
def _(t):
    body = dict(t.ctx.employee_body, email=f"qa.employee.x{RUN}@example.com",
                modules=[{"key": "manage-clients", "view": False, "add": False, "edit": True}])
    t.status(t.post("/api/access/user-management", "admin", body), 400)


@S.case("An unknown module is refused", kind=VALIDATION, priority=P3, needs=("employee",), expected="400")
def _(t):
    body = dict(t.ctx.employee_body, email=f"qa.employee.y{RUN}@example.com", modules=[{"key": "nuclear-codes", "view": True, "add": False, "edit": False}])
    t.status(t.post("/api/access/user-management", "admin", body), 400)


@S.case("The employee is listed and opens", priority=P2, needs=("employee",), expected="Search finds the employee; detail 200")
def _(t):
    r = t.status(t.get(f"/api/access/user-management?search=QA%20Employee%20{RUN}", "admin"), 200)
    t.check([u["id"] for u in r.items] == [t.ctx.employee["id"]], "found", r.json)
    t.status(t.get(f"/api/access/user-management/{t.ctx.employee['id']}", "admin"), 200)


@S.case("Module access decides what the employee can do", kind=SECURITY, priority=P1, needs=("employee",),
        expected="Can list clients (View); can't onboard one (no Add: 403); can't open Access Management (403)")
def _(t):
    sign_in(t, "employee", email=t.ctx.employee_body["email"], password=t.config["newPassword"])
    t.status(t.get("/api/partners/clients", "employee"), 200)
    t.status(t.post("/api/partners/clients", "employee", {}), 403)
    t.status(t.get("/api/access/users", "employee"), 403)


@S.case("Removing a module takes effect at the next sign-in", kind=SECURITY, priority=P1, needs=("employee",),
        expected="PUT keeps only Overview; after signing in again the client list gives 403")
def _(t):
    body = {k: v for k, v in t.ctx.employee_body.items() if k != "password"}
    body["modules"] = [{"key": "overview", "view": True, "add": False, "edit": False}]
    r = t.status(t.put(f"/api/access/user-management/{t.ctx.employee['id']}", "admin", body), 200)
    t.check([m["key"] for m in r.field("modules", default=[]) if m["view"]] == ["overview"], "only Overview", r.json)
    sign_in(t, "employee", email=t.ctx.employee_body["email"], password=t.config["newPassword"])
    t.status(t.get("/api/partners/clients", "employee"), 403)


@S.case("Access Management shows and changes a user's permissions", priority=P1, needs=("employee", "role_ids"),
        expected="GET access 200; PUT with a granted override 204; the permission works after signing in again")
def _(t):
    uid = t.ctx.employee["id"]
    access = t.status(t.get(f"/api/access/users/{uid}/access", "admin"), 200)
    t.check("Employee" in access.field("roles", default=[]), "the Employee role", access.json)
    t.status(t.put(f"/api/access/users/{uid}/access", "admin", {"roleIds": [t.ctx.role_ids["Employee"]],
                                                              "overrides": [{"permissionName": "SuperAdmin.Clients.View", "isGranted": True}]}), 204)
    access = t.status(t.get(f"/api/access/users/{uid}/access", "admin"), 200)
    t.check(any(p["name"] == "SuperAdmin.Clients.View" and p["userOverride"] for p in access.field("permissions", default=[])),
            "the override is listed", access.json)
    sign_in(t, "employee", email=t.ctx.employee_body["email"], password=t.config["newPassword"])
    t.status(t.get("/api/partners/clients", "employee"), 200)


@S.case("An unknown permission can't be granted", kind=VALIDATION, priority=P2, needs=("employee", "role_ids"), expected="400")
def _(t):
    t.status(t.put(f"/api/access/users/{t.ctx.employee['id']}/access", "admin",
                   {"roleIds": [t.ctx.role_ids["Employee"]], "overrides": [{"permissionName": "SuperAdmin.Everything", "isGranted": True}]}), 400)


@S.case("Admins can't change their own access", kind=SECURITY, priority=P2, needs=("admin_id", "role_ids"),
        expected="PUT on your own account is refused (400, 403, 409 or 422)")
def _(t):
    r = t.put(f"/api/access/users/{t.ctx.admin_id}/access", "admin", {"roleIds": [t.ctx.role_ids["Employee"]], "overrides": []})
    t.check(r.status in (400, 403, 409, 422), "self-change is refused", r.status)


@S.case("Create a designer with work areas", priority=P1, expected="201; the designer can sign in")
def _(t):
    areas = t.status(t.get("/api/access/designers/work-areas", "admin"), 200).json
    t.check(any(a["key"] == "custom-designs" for a in areas), "custom-designs is a work area", areas)
    body = {"name": f"QA Designer {RUN}", "employeeId": f"DSN-QA{RUN}", "whatsApp": data.mobile("+9193"),
            "email": f"qa.designer.{RUN}@example.com", "workAreas": ["custom-designs"], "password": t.config["newPassword"]}
    r = t.status(t.post("/api/access/designers", "admin", body), 201)
    t.ctx.designer, t.ctx.designer_body = r.json, body
    sign_in(t, "qa_designer", email=body["email"], password=t.config["newPassword"])
    t.status(t.get("/api/designer/overview", "qa_designer"), 200)


@S.case("A designer needs a work area", kind=VALIDATION, priority=P3, needs=("designer",), expected="400")
def _(t):
    t.status(t.post("/api/access/designers", "admin", dict(t.ctx.designer_body, employeeId=f"DSN-QB{RUN}",
                                                          email=f"qa.designer.b{RUN}@example.com", workAreas=[])), 400)


@S.case("Edit a designer and find them in the list", priority=P2, needs=("designer",), expected="PUT 200 with the new name; search finds it")
def _(t):
    body = dict(t.ctx.designer_body, name=f"QA Designer Edited {RUN}", password=None)
    r = t.status(t.put(f"/api/access/designers/{t.ctx.designer['id']}", "admin", body), 200)
    t.check(r.field("name") == body["name"], "renamed", r.json)
    r = t.status(t.get(f"/api/access/designers?search=Edited%20{RUN}", "admin"), 200)
    t.check([d["id"] for d in r.items] == [t.ctx.designer["id"]], "found", r.json)
    t.status(t.get(f"/api/access/designers/{t.ctx.designer['id']}", "admin"), 200)


@S.case("Revoke and restore a designer's access", kind=SECURITY, priority=P1, needs=("designer",),
        expected="Revoke 204, sign-in 401; restore 204, sign-in 200")
def _(t):
    did, email = t.ctx.designer["id"], t.ctx.designer_body["email"]
    t.status(t.post(f"/api/access/designers/{did}/revoke", "admin"), 204)
    t.status(t.post("/api/auth/login", body={"email": email, "password": t.config["newPassword"]}), 401)
    t.status(t.post(f"/api/access/designers/{did}/restore", "admin"), 204)
    sign_in(t, "qa_designer", email=email, password=t.config["newPassword"])


@S.case("Remove a designer", priority=P2, needs=("designer",), expected="DELETE 204; detail 404; sign-in 401")
def _(t):
    did = t.ctx.designer["id"]
    t.status(t.delete(f"/api/access/designers/{did}", "admin"), 204)
    t.status(t.get(f"/api/access/designers/{did}", "admin"), 404)
    t.status(t.post("/api/auth/login", body={"email": t.ctx.designer_body["email"], "password": t.config["newPassword"]}), 401)


@S.case("Grant, change and remove dashboard access", priority=P1, needs=("tokens",),
        expected="Grant 201; duplicate 409; edit 200; filter finds it; delete 204; then 404")
def _(t):
    dashboards = t.status(t.get("/api/access/dashboard-access/dashboards", "admin"), 200).json
    t.check(any(d["key"] == "product-overview" for d in dashboards), "product-overview is a dashboard", dashboards)
    users = t.status(t.get("/api/access/user-management?search=Priya", "admin"), 200)
    t.check(users.items, "Priya exists")
    uid = users.items[0]["id"]
    body = {"userId": uid, "dashboard": "product-overview", "validTill": day_offset(t, 30)}
    g = t.status(t.post("/api/access/dashboard-access", "admin", body), 201)
    t.status(t.post("/api/access/dashboard-access", "admin", body), 409)
    gid = g.field("id")
    t.status(t.get(f"/api/access/dashboard-access/{gid}", "admin"), 200)
    r = t.status(t.put(f"/api/access/dashboard-access/{gid}", "admin", {"dashboard": "product-overview", "validTill": day_offset(t, 60)}), 200)
    t.check(r.field("validTill") == day_offset(t, 60), "the date changed", r.json)
    r = t.status(t.get("/api/access/dashboard-access?dashboard=product-overview&pageSize=100", "admin"), 200)
    t.check(gid in [x["id"] for x in r.items], "filter finds it", r.json)
    t.status(t.delete(f"/api/access/dashboard-access/{gid}", "admin"), 204)
    t.status(t.get(f"/api/access/dashboard-access/{gid}", "admin"), 404)
    t.ctx.priya_user_id = uid


@S.case("Inactive categories are for the Super Admin only", kind=SECURITY, priority=P2, needs=("tokens",),
        expected="Any signed-in user lists active categories; includeInactive=true gives a customer 403")
def _(t):
    t.status(t.get("/api/catalogue/categories", "customer"), 200)
    t.status(t.get("/api/catalogue/categories?includeInactive=true", "customer"), 403)


@S.case("An unknown dashboard can't be granted", kind=VALIDATION, priority=P3, needs=("priya_user_id",), expected="400")
def _(t):
    t.status(t.post("/api/access/dashboard-access", "admin",
                    {"userId": t.ctx.priya_user_id, "dashboard": "secret-dashboard", "validTill": day_offset(t, 30)}), 400)


# ====================================================================== Serviceable pincodes
PIN = Suite("PIN", "Serviceable pincodes", "Super Admin", "Super Admin: serviceable pincodes")
S = PIN


@S.case("Register a pincode, switch it off and remove it", priority=P1, needs=("tokens",),
        expected="Create 201; duplicate 409; detail 200; switch off 204; storefront says not served; delete 204; then 404")
def _(t):
    code = data.pincode()
    r = t.status(t.post("/api/serviceability/pincodes", "admin", {"code": code, "region": "QA Region", "isServiceable": True}), 201)
    t.check(r.field("code") == code and r.field("isServiceable"), "registered", r.json)
    t.status(t.post("/api/serviceability/pincodes", "admin", {"code": code, "region": "QA Region", "isServiceable": True}), 409)
    t.check(t.status(t.get(f"/api/store/pincodes/{code}"), 200).field("isServiceable") is True, "served")
    t.status(t.put(f"/api/serviceability/pincodes/{code}/serviceable?isServiceable=false", "admin"), 204)
    t.check(t.status(t.get(f"/api/serviceability/pincodes/{code}", "admin"), 200).field("isServiceable") is False, "switched off")
    t.check(t.status(t.get(f"/api/store/pincodes/{code}"), 200).field("isServiceable") is False, "not served")
    r = t.status(t.get("/api/serviceability/pincodes?region=QA%20Region&pageSize=100", "admin"), 200)
    t.check(code in [p["code"] for p in r.items], "filter by region", r.json)
    t.status(t.delete(f"/api/serviceability/pincodes/{code}", "admin"), 204)
    t.status(t.get(f"/api/serviceability/pincodes/{code}", "admin"), 404)


@S.case("A pincode must be 6 digits and not start with 0", kind=VALIDATION, priority=P2, needs=("tokens",), expected="400 for 012345 and 12345")
def _(t):
    for code in ("012345", "12345"):
        t.status(t.post("/api/serviceability/pincodes", "admin", {"code": code, "region": "QA", "isServiceable": True}), 400)


@S.case("Only serviceable pincodes when asked", priority=P3, needs=("tokens",), expected="serviceableOnly=true excludes 560001")
def _(t):
    r = t.status(t.get("/api/serviceability/pincodes?serviceableOnly=true&pageSize=100", "admin"), 200)
    t.check(r.items and all(p["isServiceable"] for p in r.items) and "560001" not in [p["code"] for p in r.items], "served only", r.json)


# ====================================================================== Clients
PAR = Suite("PAR", "Client onboarding and management", "Super Admin", "Super Admin: onboard and manage clients")
S = PAR


@S.case("Onboard a client with an ID proof and a sign-in", priority=P1, needs=("tokens",),
        expected="201 with a CLI code, a sign-in and a private ID-proof link the admin can download")
def _(t):
    key = upload_pdf(t, "admin", "client-id-proof", "gst-certificate.pdf")
    body = {"name": f"QA Client {RUN}", "email": f"qa.client.{RUN}@example.com", "gst": "27AAPFU0939F1ZV", "enquiryMobile": data.mobile("+9192"),
            "salesMobile": None, "onboardedOn": day_offset(t, 0), "accessValidTill": day_offset(t, 365),
            "password": t.config["newPassword"], "idProofUploadKey": key}
    r = t.status(t.post("/api/partners/clients", "admin", body), 201)
    t.check((r.field("code") or "").startswith("CLI") and r.field("hasSignIn") and r.field("idProofUrl"), "code, sign-in and ID proof", r.json)
    t.status(t.get(None, url=r.field("idProofUrl")), 200)
    t.ctx.qa_client, t.ctx.qa_client_body = r.json, body


@S.case("The same client email can't be onboarded twice", kind=NEGATIVE, priority=P2, needs=("qa_client",), expected="409")
def _(t):
    t.status(t.post("/api/partners/clients", "admin", dict(t.ctx.qa_client_body, name=f"QA Client Copy {RUN}", idProofUploadKey=None)), 409)


@S.case("Access can't end before onboarding", kind=VALIDATION, priority=P2, needs=("qa_client",), expected="400")
def _(t):
    t.status(t.post("/api/partners/clients", "admin", dict(t.ctx.qa_client_body, email=f"qa.client.b{RUN}@example.com",
                                                          accessValidTill=day_offset(t, -1), idProofUploadKey=None)), 400)


@S.case("An invalid GSTIN is refused", kind=VALIDATION, priority=P2, needs=("qa_client",), expected="400")
def _(t):
    t.status(t.post("/api/partners/clients", "admin", dict(t.ctx.qa_client_body, email=f"qa.client.c{RUN}@example.com",
                                                          gst="27AAPFU0939F1ZX", idProofUploadKey=None)), 400)


@S.case("The new client signs in to its portal", priority=P1, needs=("qa_client",), expected="Sign-in 200; the client profile is the new client")
def _(t):
    sign_in(t, "qa_client", email=t.ctx.qa_client_body["email"], password=t.config["newPassword"])
    r = t.status(t.get("/api/client/profile", "qa_client"), 200)
    t.check(r.field("id") == t.ctx.qa_client["id"], "its own profile", r.json)


@S.case("Edit the client", priority=P2, needs=("qa_client",), expected="PUT 200 with the new name and sales number")
def _(t):
    body = {k: t.ctx.qa_client_body[k] for k in ("email", "gst", "enquiryMobile", "onboardedOn", "accessValidTill")}
    body.update(name=f"QA Client Edited {RUN}", salesMobile=data.mobile("+9191"), idProofUploadKey=None, removeIdProof=False)
    r = t.status(t.put(f"/api/partners/clients/{t.ctx.qa_client['id']}", "admin", body), 200)
    t.check(r.field("name") == body["name"] and r.field("salesMobile"), "updated", r.json)
    t.check(r.field("idProofUrl"), "the ID proof is kept", r.json)


@S.case("Revoke and restore a client's access", kind=SECURITY, priority=P1, needs=("qa_client",),
        expected="Revoke 204, sign-in 401; restore 204, sign-in 200")
def _(t):
    cid = t.ctx.qa_client["id"]
    t.status(t.post(f"/api/partners/clients/{cid}/revoke", "admin"), 204)
    t.status(t.post("/api/auth/login", body={"email": t.ctx.qa_client_body["email"], "password": t.config["newPassword"]}), 401)
    t.status(t.post(f"/api/partners/clients/{cid}/restore", "admin"), 204)
    sign_in(t, "qa_client", email=t.ctx.qa_client_body["email"], password=t.config["newPassword"])


@S.case("Renew access", priority=P2, needs=("qa_client",), expected="204; the detail shows the new end date")
def _(t):
    cid = t.ctx.qa_client["id"]
    t.status(t.post(f"/api/partners/clients/{cid}/renew", "admin", {"accessValidTill": day_offset(t, 400)}), 204)
    t.check(t.status(t.get(f"/api/partners/clients/{cid}", "admin"), 200).field("accessValidTill") == day_offset(t, 400), "renewed")


@S.case("Reset the client's password", kind=SECURITY, priority=P1, needs=("qa_client",),
        expected="204; the old password stops working and the new one works")
def _(t):
    new = "QaSuite!Reset2026"
    t.status(t.put(f"/api/partners/clients/{t.ctx.qa_client['id']}/password", "admin", {"password": new}), 204)
    t.status(t.post("/api/auth/login", body={"email": t.ctx.qa_client_body["email"], "password": t.config["newPassword"]}), 401)
    sign_in(t, "qa_client", email=t.ctx.qa_client_body["email"], password=new)


@S.case("Import clients from a sheet", priority=P2, needs=("tokens",), expected="Two rows create two clients with codes")
def _(t):
    rows = [{"name": f"QA Import {i} {RUN}", "email": f"qa.import{i}.{RUN}@example.com", "gst": "27AAPFU0939F1ZV", "enquiryMobile": None,
             "salesMobile": None, "onboardedOn": day_offset(t, 0), "accessValidTill": day_offset(t, 90)} for i in (1, 2)]
    r = t.status(t.post("/api/partners/clients/import", "admin", {"rows": rows}), 200)
    t.check(r.field("created") == 2 and len(r.field("codes", default=[])) == 2, "two created", r.json)
    t.ctx.imported_clients = rows


@S.case("An import with the same email twice is refused", kind=VALIDATION, priority=P2, needs=("imported_clients",), expected="400; nothing created")
def _(t):
    row = dict(t.ctx.imported_clients[0], email=f"qa.dup.{RUN}@example.com", name=f"QA Dup {RUN}")
    t.status(t.post("/api/partners/clients/import", "admin", {"rows": [row, dict(row, name=f"QA Dup 2 {RUN}")]}), 400)
    r = t.status(t.get(f"/api/partners/clients?search=QA%20Dup%20{RUN}", "admin"), 200)
    t.check(r.items == [], "nothing created", r.json)


@S.case("Remove a client", priority=P2, needs=("imported_clients",), expected="DELETE 204; detail 404; not listed")
def _(t):
    r = t.status(t.get(f"/api/partners/clients?search=QA%20Import%202%20{RUN}", "admin"), 200)
    t.check(r.items, "the imported client exists")
    cid = r.items[0]["id"]
    t.status(t.delete(f"/api/partners/clients/{cid}", "admin"), 204)
    t.status(t.get(f"/api/partners/clients/{cid}", "admin"), 404)


@S.case("Filter clients by status", priority=P3, needs=("tokens",), expected="status=PendingActivation lists only pending clients")
def _(t):
    r = t.status(t.get("/api/partners/clients?status=PendingActivation&pageSize=100", "admin"), 200)
    t.check(r.items and all(c["status"] == "PendingActivation" for c in r.items), "pending only", r.json)


# ====================================================================== Catalogue
CAT = Suite("CAT", "Categories, brands, products, banners and e-catalogues", "Super Admin",
            "Super Admin: brand management, products, categories, banners, e-catalogues")
S = CAT


@S.case("Create, edit and hide a category", priority=P1, needs=("tokens",),
        expected="201; duplicate slug 409; PUT 200 inactive; hidden by default, listed with includeInactive")
def _(t):
    slug = f"qa-category-{RUN}"
    r = t.status(t.post("/api/catalogue/categories", "admin", {"name": f"QA Category {RUN}", "slug": slug, "sortOrder": 99}), 201)
    cid = r.field("id")
    t.status(t.post("/api/catalogue/categories", "admin", {"name": f"QA Category B {RUN}", "slug": slug, "sortOrder": 98}), 409)
    r = t.status(t.put(f"/api/catalogue/categories/{cid}", "admin", {"name": f"QA Category {RUN}", "sortOrder": 99, "isActive": False}), 200)
    t.check(r.field("isActive") is False, "inactive", r.json)
    t.check(cid not in [c["id"] for c in t.status(t.get("/api/catalogue/categories", "admin"), 200).json], "hidden by default")
    t.check(cid in [c["id"] for c in t.status(t.get("/api/catalogue/categories?includeInactive=true", "admin"), 200).json], "listed when asked")


@S.case("A category picture is saved with the category and shown on the storefront", priority=P1, needs=("tokens",),
        expected="Created with a picture: the admin list and the storefront carry a thumbnailUrl; a second upload replaces it; an update without a key keeps it")
def _(t):
    slug = f"qa-picture-{RUN}"
    first = upload_png(t, "admin", "category-thumbnail", "qa-category.png")
    r = t.status(t.post("/api/catalogue/categories", "admin", {"name": f"QA Picture {RUN}", "slug": slug, "sortOrder": 97, "thumbnailUploadKey": first}), 201)
    cid = r.field("id")
    t.check(r.field("thumbnailUrl"), "the created category has a picture link", r.json)
    listed = next(c for c in t.status(t.get("/api/catalogue/categories", "admin"), 200).json if c["id"] == cid)
    t.check(listed.get("thumbnailUrl"), "listed with a picture link", listed)
    stored = next((c for c in t.status(t.get("/api/store/categories"), 200).json if c["slug"] == slug), None)
    t.check(stored and stored.get("thumbnailUrl"), "the storefront category card carries the picture", stored)
    second = upload_png(t, "admin", "category-thumbnail", "qa-category-2.png")
    r = t.status(t.put(f"/api/catalogue/categories/{cid}", "admin", {"name": f"QA Picture {RUN}", "sortOrder": 97, "isActive": True, "thumbnailUploadKey": second}), 200)
    t.check(r.field("thumbnailUrl") and r.field("thumbnailUrl") != listed["thumbnailUrl"], "a second upload replaces the picture", r.json)
    r = t.status(t.put(f"/api/catalogue/categories/{cid}", "admin", {"name": f"QA Picture {RUN} renamed", "sortOrder": 97, "isActive": True}), 200)
    t.check(r.field("thumbnailUrl"), "an update without a key keeps the picture", r.json)
    t.status(t.put(f"/api/catalogue/categories/{cid}", "admin", {"name": f"QA Picture {RUN} renamed", "sortOrder": 97, "isActive": False}), 200)


@S.case("A category without a picture has no picture link", priority=P3, needs=("tokens",), expected="thumbnailUrl is empty for a category made without one")
def _(t):
    r = t.status(t.post("/api/catalogue/categories", "admin", {"name": f"QA Plain {RUN}", "slug": f"qa-plain-{RUN}", "sortOrder": 96}), 201)
    t.check(not r.field("thumbnailUrl"), "no picture link", r.json)
    t.status(t.put(f"/api/catalogue/categories/{r.field('id')}", "admin", {"name": f"QA Plain {RUN}", "sortOrder": 96, "isActive": False}), 200)


@S.case("A category picture must be an image under 5 MB, and only a category editor may upload one", kind=VALIDATION, priority=P2, needs=("tokens",),
        expected="400 for a 6 MB file and for a PDF; 403 for a customer asking for an upload ticket")
def _(t):
    t.status(t.post("/api/files/uploads", "admin", ticket("category-thumbnail", "big.png", "image/png", 6 * 1024 * 1024)), 400)
    t.status(t.post("/api/files/uploads", "admin", ticket("category-thumbnail", "x.pdf", "application/pdf", 100)), 400)
    t.status(t.post("/api/files/uploads", "customer", ticket("category-thumbnail", "c.png", "image/png", 100)), 403)


@S.case("A slug must be lower-case words and dashes", kind=VALIDATION, priority=P3, needs=("tokens",), expected="400")
def _(t):
    t.status(t.post("/api/catalogue/categories", "admin", {"name": "QA Bad Slug", "slug": "Not A Slug!", "sortOrder": 1}), 400)


@S.case("Register and activate a brand for the QA client", priority=P1, needs=("qa_client", "laminates"),
        expected="201 pending; activate 200 Active; the client portal lists it")
def _(t):
    key = upload_png(t, "admin", "brand-thumbnail", "qa-brand.png")
    r = t.status(t.post(f"/api/catalogue/clients/{t.ctx.qa_client['id']}/brands", "admin", {
        "name": f"QA Brand {RUN}", "categoryIds": [t.ctx.laminates["id"]], "onboardedOn": day_offset(t, 0),
        "accessValidTill": day_offset(t, 365), "thumbnailUploadKey": key}), 201)
    bid = r.field("id")
    r = t.status(t.post(f"/api/catalogue/brands/{bid}/activate", "admin", {"accessValidTill": day_offset(t, 365)}), 200)
    t.check(r.field("status") == "Active", "active", r.json)
    listed = t.status(t.get("/api/client/brands", "qa_client"), 200)
    t.check(bid in [b["id"] for b in listed.items], "listed in the client portal", listed.json)
    t.ctx.qa_brand = r.json


@S.case("A brand needs at least one category", kind=VALIDATION, priority=P3, needs=("qa_client",), expected="400")
def _(t):
    t.status(t.post(f"/api/catalogue/clients/{t.ctx.qa_client['id']}/brands", "admin", {
        "name": f"QA Brand Empty {RUN}", "categoryIds": [], "onboardedOn": day_offset(t, 0),
        "accessValidTill": day_offset(t, 365), "thumbnailUploadKey": None}), 400)


@S.case("Revoke a brand's access and restore it", priority=P2, needs=("qa_client", "laminates"),
        expected="revoke 200 Revoked; a second revoke 4xx; activate with a new date restores it to Active")
def _(t):
    r = t.status(t.post(f"/api/catalogue/clients/{t.ctx.qa_client['id']}/brands", "admin", {
        "name": f"QA Revoke Brand {RUN}", "categoryIds": [t.ctx.laminates["id"]], "onboardedOn": day_offset(t, 0),
        "accessValidTill": day_offset(t, 365), "thumbnailUploadKey": None}), 201)
    bid = r.field("id")
    t.status(t.post(f"/api/catalogue/brands/{bid}/activate", "admin", {"accessValidTill": day_offset(t, 365)}), 200)
    r = t.status(t.post(f"/api/catalogue/brands/{bid}/revoke", "admin"), 200)
    t.check(r.field("status") == "Revoked", "revoked", r.json)
    t.status(t.post(f"/api/catalogue/brands/{bid}/revoke", "admin"), 422)
    r = t.status(t.post(f"/api/catalogue/brands/{bid}/activate", "admin", {"accessValidTill": day_offset(t, 365)}), 200)
    t.check(r.field("status") == "Active", "restored", r.json)


@S.case("A category in use by a brand can't be removed; an unused one can be renamed and removed", priority=P1, needs=("qa_brand", "laminates", "tokens"),
        expected="Renaming 200; switching off a category a brand uses 409; switching off an unused category 200")
def _(t):
    used = next(c for c in t.status(t.get("/api/catalogue/categories", "admin"), 200).json if c["id"] == t.ctx.laminates["id"])
    r = t.status(t.put(f"/api/catalogue/categories/{used['id']}", "admin", {"name": used["name"], "sortOrder": used["sortOrder"], "isActive": False}), 409)
    t.check("used by a brand or product" in str(r.json), "the reason is given", r.json)
    spare = t.status(t.post("/api/catalogue/categories", "admin", {"name": f"QA Spare {RUN}", "slug": f"qa-spare-{RUN}", "sortOrder": 96}), 201)
    sid = spare.field("id")
    r = t.status(t.put(f"/api/catalogue/categories/{sid}", "admin", {"name": f"QA Spare Fixed {RUN}", "sortOrder": 96, "isActive": True}), 200)
    t.check(r.field("name") == f"QA Spare Fixed {RUN}", "renamed", r.json)
    r = t.status(t.put(f"/api/catalogue/categories/{sid}", "admin", {"name": f"QA Spare Fixed {RUN}", "sortOrder": 96, "isActive": False}), 200)
    t.check(r.field("isActive") is False, "removed from the lists", r.json)
    # A very long name still gets an id (cut at 64 characters) instead of being refused.
    long_name = f"QA Long {RUN} " + "premium decorative laminate sheets " * 3
    r = t.status(t.post("/api/catalogue/categories", "admin", {"name": long_name.strip(), "slug": None, "sortOrder": 95}), 201)
    t.check(len(r.field("slug")) <= 64, "the id is within the limit", r.json)


@S.case("Upload an e-catalogue for the brand", priority=P1, needs=("qa_brand",),
        expected="201; detail 200; listed for the brand and the client")
def _(t):
    key = upload_pdf(t, "admin", "e-catalogue", "qa-catalogue.pdf")
    r = t.status(t.post(f"/api/catalogue/clients/{t.ctx.qa_client['id']}/e-catalogues", "admin", {
        "categoryId": t.ctx.laminates["id"], "brandId": t.ctx.qa_brand["id"], "uploadKey": key, "name": f"QA Catalogue {RUN}"}), 201)
    t.check(r.field("downloadUrl") and r.field("sizeBytes") == len(data.pdf()), "a downloadable file of the right size", r.json)
    t.status(t.get(f"/api/catalogue/e-catalogues/{r.field('id')}", "admin"), 200)
    t.check(r.field("id") in [c["id"] for c in t.status(t.get(f"/api/catalogue/brands/{t.ctx.qa_brand['id']}/catalogues", "admin"), 200).json],
            "listed for the brand")
    t.ctx.qa_catalogue = r.json
    # The Admin list shows every client's catalogues, and can be narrowed to one client.
    everything = t.status(t.get("/api/catalogue/e-catalogues?pageSize=100", "admin"), 200).json
    items = everything["items"] if isinstance(everything, dict) else everything
    t.check(r.field("id") in [c["id"] for c in items], "listed in the all-clients e-catalogue list", everything)
    mine = t.status(t.get(f"/api/catalogue/e-catalogues?clientId={t.ctx.qa_client['id']}&pageSize=100", "admin"), 200).json
    mine = mine["items"] if isinstance(mine, dict) else mine
    t.check(r.field("id") in [c["id"] for c in mine], "listed when narrowed to its client", mine)


def product_body(t, code, status="Draft", discount=(None, None)):
    image = upload_png(t, "admin", "product-image", f"{code}.png")
    thumb = upload_png(t, "admin", "product-image", f"{code}-thumb.png")
    return {"categoryId": t.ctx.laminates["id"], "brandId": t.ctx.qa_brand["id"],
            "catalogueId": (t.ctx.get("qa_catalogue") or {}).get("id"), "name": f"QA Teak {code}", "designCode": code,
            "group": "QA group", "description": "QA test design.", "dimensions": "8 x 4 ft, 1 mm", "finishes": ["Matte", "QA Finish"],
            "quantity": 50, "discountType": discount[0], "discountValue": discount[1], "status": status,
            "imageUploadKey": image, "thumbnailUploadKey": thumb}


@S.case("Add a draft product, publish it and find it in the store", priority=P1, needs=("qa_brand",),
        expected="201 Draft (not in the store); PUT Published 200; the store finds it; groups list QA group")
def _(t):
    code = f"QA-{RUN}"
    body = product_body(t, code)
    r = t.status(t.post(f"/api/catalogue/clients/{t.ctx.qa_client['id']}/products", "admin", body), 201)
    pid = r.field("id")
    t.check(t.status(t.get(f"/api/store/products?search={code}"), 200).items == [], "a draft isn't in the store")
    t.status(t.get(f"/api/catalogue/products/{pid}", "admin"), 200)
    r = t.status(t.put(f"/api/catalogue/products/{pid}", "admin", dict(body, status="Published", imageUploadKey=None, thumbnailUploadKey=None)), 200)
    t.check(r.field("status") == "Published" and r.field("imageUrl"), "published, image kept", r.json)
    found = t.status(t.get(f"/api/store/products?search={code}"), 200)
    t.check([p["id"] for p in found.items] == [pid], "in the store", found.json)
    t.check("QA group" in t.status(t.get(f"/api/catalogue/clients/{t.ctx.qa_client['id']}/products/groups", "admin"), 200).json, "group listed")
    t.ctx.qa_product, t.ctx.qa_product_body = r.json, body


@S.case("A design code can't be used twice", kind=NEGATIVE, priority=P2, needs=("qa_product",), expected="409")
def _(t):
    body = dict(product_body(t, t.ctx.qa_product_body["designCode"]), name="QA duplicate")
    t.status(t.post(f"/api/catalogue/clients/{t.ctx.qa_client['id']}/products", "admin", body), 409)


@S.case("A percentage discount over 100 is refused", kind=VALIDATION, priority=P2, needs=("qa_product",), expected="400")
def _(t):
    body = dict(t.ctx.qa_product_body, designCode=f"QB-{RUN}", discountType="Percentage", discountValue=150,
                imageUploadKey=None, thumbnailUploadKey=None)
    t.status(t.post(f"/api/catalogue/clients/{t.ctx.qa_client['id']}/products", "admin", body), 400)


@S.case("Products filter by brand and status", priority=P3, needs=("qa_product",), expected="Only the QA brand's published products")
def _(t):
    r = t.status(t.get(f"/api/catalogue/clients/{t.ctx.qa_client['id']}/products?brandId={t.ctx.qa_brand['id']}&status=Published", "admin"), 200)
    t.check(r.items and all(p["brand"]["id"] == t.ctx.qa_brand["id"] and p["status"] == "Published" for p in r.items), "filtered", r.json)


@S.case("Remove a product; it leaves the store", priority=P1, needs=("qa_brand",), expected="DELETE 204; detail 404; store page 404")
def _(t):
    body = product_body(t, f"QD-{RUN}", status="Published")
    r = t.status(t.post(f"/api/catalogue/clients/{t.ctx.qa_client['id']}/products", "admin", body), 201)
    pid = r.field("id")
    t.status(t.get(f"/api/store/products/{pid}"), 200)
    t.status(t.delete(f"/api/catalogue/products/{pid}", "admin"), 204)
    t.status(t.get(f"/api/catalogue/products/{pid}", "admin"), 404)
    t.status(t.get(f"/api/store/products/{pid}"), 404)


@S.case("Create, edit and remove a draft banner", priority=P1, needs=("tokens",),
        expected="201; detail 200; PUT 200; not on the storefront while draft; DELETE 204; then 404")
def _(t):
    key = upload_png(t, "admin", "banner-image", "qa-banner.png")
    body = {"name": f"QA Banner {RUN}", "description": "QA banner.", "actionLabel": "Shop", "link": "#catalogue",
            "sequence": 9, "expiresOn": day_offset(t, 30), "status": "Draft", "imageUploadKey": key}
    r = t.status(t.post("/api/catalogue/banners", "admin", body), 201)
    bid = r.field("id")
    t.status(t.get(f"/api/catalogue/banners/{bid}", "admin"), 200)
    r = t.status(t.put(f"/api/catalogue/banners/{bid}", "admin", dict(body, name=f"QA Banner Edited {RUN}", imageUploadKey=None)), 200)
    t.check(r.field("name") == f"QA Banner Edited {RUN}" and r.field("imageUrl"), "renamed, image kept", r.json)
    t.check(bid not in [b["id"] for b in t.status(t.get("/api/store/banners"), 200).json], "drafts aren't shown")
    t.check(bid in [b["id"] for b in t.status(t.get("/api/catalogue/banners?status=Draft&pageSize=100", "admin"), 200).items], "filter by status")
    t.status(t.delete(f"/api/catalogue/banners/{bid}", "admin"), 204)
    t.status(t.get(f"/api/catalogue/banners/{bid}", "admin"), 404)
    t.ctx.banner_body = body


@S.case("A banner link can't be a script or another site", kind=SECURITY, priority=P1, needs=("banner_body",),
        expected="400 for javascript: and https:// links")
def _(t):
    for link in ("javascript:alert(1)", "https://evil.example"):
        t.status(t.post("/api/catalogue/banners", "admin", dict(t.ctx.banner_body, link=link, imageUploadKey=None)), 400)


# ====================================================================== File uploads
FIL = Suite("FIL", "File uploads", "Platform", "Uploads: allowed types, sizes and purposes per role")
S = FIL


def ticket(purpose, name, content_type, size):
    return {"purpose": purpose, "fileName": name, "contentType": content_type, "sizeBytes": size}


@S.case("A type the purpose doesn't allow is refused", kind=VALIDATION, priority=P2, needs=("tokens",), expected="400 for a PDF as a product image")
def _(t):
    t.status(t.post("/api/files/uploads", "admin", ticket("product-image", "x.pdf", "application/pdf", 100)), 400)


@S.case("A file over the size limit is refused", kind=VALIDATION, priority=P2, needs=("tokens",), expected="400 for a 6 MB brand thumbnail (limit 5 MB)")
def _(t):
    t.status(t.post("/api/files/uploads", "admin", ticket("brand-thumbnail", "big.png", "image/png", 6 * 1024 * 1024)), 400)


@S.case("An unknown purpose is refused", kind=VALIDATION, priority=P3, needs=("tokens",), expected="400")
def _(t):
    t.status(t.post("/api/files/uploads", "admin", ticket("anything", "x.png", "image/png", 100)), 400)


@S.case("A customer can't upload catalogue images", kind=SECURITY, priority=P1, needs=("tokens",), expected="403")
def _(t):
    t.status(t.post("/api/files/uploads", "customer", ticket("product-image", "x.png", "image/png", 100)), 403)


@S.case("A file name with a path is made safe", kind=SECURITY, priority=P2, needs=("tokens",),
        expected="The upload key doesn't contain ../ (or the request is refused)")
def _(t):
    r = t.post("/api/files/uploads", "admin", ticket("brand-thumbnail", "../../etc/passwd.png", "image/png", 100))
    t.check(r.status == 400 or (r.status == 200 and ".." not in (r.field("uploadKey") or "")), "no path traversal", r.json)


@S.case("A file that isn't really an image is refused", kind=SECURITY, priority=P1, needs=("qa_client", "laminates"),
        expected="Uploaded bytes that aren't a PNG are refused when used (400 or 422)")
def _(t):
    key = upload(t, "admin", "brand-thumbnail", "fake.png", "image/png", b"this is not a png file at all")
    r = t.post(f"/api/catalogue/clients/{t.ctx.qa_client['id']}/brands", "admin", {
        "name": f"QA Fake Image {RUN}", "categoryIds": [t.ctx.laminates["id"]], "onboardedOn": day_offset(t, 0),
        "accessValidTill": day_offset(t, 365), "thumbnailUploadKey": key})
    t.check(r.status in (400, 422), "the fake image is refused", r.json)


@S.case("An upload key can't be used twice", kind=NEGATIVE, priority=P3, needs=("qa_client", "laminates"),
        expected="The second brand using the same key is refused")
def _(t):
    key = upload_png(t, "admin", "brand-thumbnail", "once.png")
    body = {"name": f"QA Once {RUN}", "categoryIds": [t.ctx.laminates["id"]], "onboardedOn": day_offset(t, 0),
            "accessValidTill": day_offset(t, 365), "thumbnailUploadKey": key}
    t.status(t.post(f"/api/catalogue/clients/{t.ctx.qa_client['id']}/brands", "admin", body), 201)
    r = t.post(f"/api/catalogue/clients/{t.ctx.qa_client['id']}/brands", "admin", dict(body, name=f"QA Twice {RUN}"))
    t.check(r.status in (400, 404, 409, 422), "the used key is refused", r.json)


# ====================================================================== Dealers
DLM = Suite("DLM", "Dealer onboarding and management", "Super Admin", "Super Admin: dealer management")
S = DLM


@S.case("Onboard a dealer for the QA brand", priority=P1, needs=("qa_brand",),
        expected="201 with a DLR code, the brand and the pincodes; the client sees the dealer")
def _(t):
    key = upload_png(t, "admin", "dealer-id-proof", "dealer-id.png")
    body = {"name": f"QA Dealer {RUN}", "mobile": data.mobile("+9190"), "email": f"qa.dealer.{RUN}@example.com",
            "referenceCode": f"QAD-{RUN}", "address": "1 QA Street, Ahmedabad", "gst": None, "brandIds": [t.ctx.qa_brand["id"]],
            "servicePincodes": ["380015"], "onboardedOn": day_offset(t, 0), "accessValidTill": day_offset(t, 365),
            "password": t.config["newPassword"], "idProofUploadKey": key}
    r = t.status(t.post(f"/api/partners/clients/{t.ctx.qa_client['id']}/dealers", "admin", body), 201)
    t.check((r.field("code") or "").startswith("DLR") and [b["id"] for b in r.field("brands", default=[])] == [t.ctx.qa_brand["id"]],
            "code and brand", r.json)
    t.ctx.qa_dealer, t.ctx.qa_dealer_body = r.json, body
    listed = t.status(t.get("/api/client/dealers?pageSize=100", "qa_client"), 200)
    t.check(r.field("id") in [d["id"] for d in listed.items], "the client sees it", listed.json)


@S.case("A dealer mobile can't be used twice", kind=NEGATIVE, priority=P2, needs=("qa_dealer",), expected="409")
def _(t):
    t.status(t.post(f"/api/partners/clients/{t.ctx.qa_client['id']}/dealers", "admin",
                    dict(t.ctx.qa_dealer_body, email=None, referenceCode=None, idProofUploadKey=None)), 409)


@S.case("Service pincodes must be valid", kind=VALIDATION, priority=P2, needs=("qa_dealer",), expected="400 for 012345")
def _(t):
    t.status(t.post(f"/api/partners/clients/{t.ctx.qa_client['id']}/dealers", "admin",
                    dict(t.ctx.qa_dealer_body, mobile=data.mobile("+9189"), servicePincodes=["012345"], idProofUploadKey=None)), 400)


@S.case("A dealer needs a brand", kind=VALIDATION, priority=P3, needs=("qa_dealer",), expected="400")
def _(t):
    t.status(t.post(f"/api/partners/clients/{t.ctx.qa_client['id']}/dealers", "admin",
                    dict(t.ctx.qa_dealer_body, mobile=data.mobile("+9188"), brandIds=[], idProofUploadKey=None)), 400)


@S.case("A dealer can't sell another client's brand", kind=SECURITY, priority=P1, needs=("qa_dealer", "alpha_brands"),
        expected="Assigning Alpha's brand to the QA client's dealer is refused")
def _(t):
    r = t.post(f"/api/partners/clients/{t.ctx.qa_client['id']}/dealers", "admin",
               dict(t.ctx.qa_dealer_body, mobile=data.mobile("+9187"), brandIds=[t.ctx.alpha_brands[0]["id"]], idProofUploadKey=None))
    t.check(r.status in (400, 404, 422), "another client's brand is refused", r.json)


@S.case("Edit a dealer; filter by brand", priority=P2, needs=("qa_dealer",), expected="PUT 200 with two pincodes; brand filter finds it")
def _(t):
    body = {k: t.ctx.qa_dealer_body[k] for k in ("name", "mobile", "email", "referenceCode", "address", "gst", "brandIds",
                                                 "onboardedOn", "accessValidTill")}
    body.update(servicePincodes=["380015", "400050"], idProofUploadKey=None, removeIdProof=False)
    r = t.status(t.put(f"/api/partners/dealers/{t.ctx.qa_dealer['id']}", "admin", body), 200)
    t.check(sorted(r.field("servicePincodes", default=[])) == ["380015", "400050"], "two pincodes", r.json)
    r = t.status(t.get(f"/api/partners/clients/{t.ctx.qa_client['id']}/dealers?brandId={t.ctx.qa_brand['id']}", "admin"), 200)
    t.check(t.ctx.qa_dealer["id"] in [d["id"] for d in r.items], "brand filter", r.json)


@S.case("The new dealer signs in and must change the password", priority=P1, needs=("qa_dealer",),
        expected="Sign-in by mobile 200 with passwordChangeRequired = true")
def _(t):
    s = sign_in(t, "qa_dealer", mobile=t.ctx.qa_dealer_body["mobile"], password=t.config["newPassword"])
    t.check(s.get("passwordChangeRequired") is True, "a change is required", s)


@S.case("Revoke, restore, renew and reset a dealer", kind=SECURITY, priority=P1, needs=("qa_dealer",),
        expected="Revoke 204 then sign-in 401; restore 204; renew 204; password reset 204 and the new password works")
def _(t):
    did, mobile = t.ctx.qa_dealer["id"], t.ctx.qa_dealer_body["mobile"]
    t.status(t.post(f"/api/partners/dealers/{did}/revoke", "admin"), 204)
    t.status(t.post("/api/auth/login", body={"mobile": mobile, "password": t.config["newPassword"]}), 401)
    t.status(t.post(f"/api/partners/dealers/{did}/restore", "admin"), 204)
    t.status(t.post(f"/api/partners/dealers/{did}/renew", "admin", {"accessValidTill": day_offset(t, 200)}), 204)
    t.check(t.status(t.get(f"/api/partners/dealers/{did}", "admin"), 200).field("accessValidTill") == day_offset(t, 200), "renewed")
    t.status(t.put(f"/api/partners/dealers/{did}/password", "admin", {"password": "QaSuite!Dealer2026"}), 204)
    sign_in(t, "qa_dealer", mobile=mobile, password="QaSuite!Dealer2026")


@S.case("Import dealers by brand name", priority=P2, needs=("qa_brand",), expected="Two rows create two dealers")
def _(t):
    rows = [{"name": f"QA Import Dealer {i} {RUN}", "brands": [t.ctx.qa_brand["name"]], "mobile": data.mobile(f"+918{i}"),
             "email": None, "referenceCode": None, "address": None, "gst": None, "servicePincodes": ["380015"],
             "onboardedOn": day_offset(t, 0), "accessValidTill": day_offset(t, 90)} for i in (6, 5)]
    r = t.status(t.post(f"/api/partners/clients/{t.ctx.qa_client['id']}/dealers/import", "admin", {"rows": rows}), 200)
    t.check(r.field("created") == 2, "two created", r.json)
    t.ctx.imported_dealers = rows


@S.case("A dealer import with an unknown brand is refused", kind=VALIDATION, priority=P2, needs=("imported_dealers",), expected="400 or 422")
def _(t):
    row = dict(t.ctx.imported_dealers[0], mobile=data.mobile("+9184"), brands=["No Such Brand"], name=f"QA Bad Brand {RUN}")
    r = t.post(f"/api/partners/clients/{t.ctx.qa_client['id']}/dealers/import", "admin", {"rows": [row]})
    t.check(r.status in (400, 422), "refused", r.json)


@S.case("Remove a dealer", priority=P2, needs=("imported_dealers",), expected="DELETE 204; detail 404")
def _(t):
    r = t.status(t.get(f"/api/partners/clients/{t.ctx.qa_client['id']}/dealers?search=QA%20Import%20Dealer%205", "admin"), 200)
    t.check(r.items, "the imported dealer exists")
    t.status(t.delete(f"/api/partners/dealers/{r.items[0]['id']}", "admin"), 204)
    t.status(t.get(f"/api/partners/dealers/{r.items[0]['id']}", "admin"), 404)


# ====================================================================== Marketing
MKT = Suite("MKT", "Promo codes and discounted ranges", "Super Admin", "Super Admin: promo codes, discounted range")
S = MKT


def promotion(t, name, value=5):
    return {"clientId": t.ctx.qa_client["id"], "name": name, "discountType": "Percentage", "discountValue": value,
            "validTill": day_offset(t, 30), "condition": None, "categoryId": t.ctx.laminates["id"], "brandId": t.ctx.qa_brand["id"],
            "productId": t.ctx.qa_product["id"], "catalogueId": t.ctx.qa_catalogue["id"]}


def promotion_crud(kind, path):
    def case(t):
        body = promotion(t, f"QA{kind.upper()}{RUN}")
        r = t.status(t.post(path, "admin", body), 201)
        pid = r.field("id")
        t.status(t.get(f"{path}/{pid}", "admin"), 200)
        r = t.status(t.put(f"{path}/{pid}", "admin", dict(body, discountValue=7)), 200)
        t.check(r.field("discountValue") == 7, "the value changed", r.json)
        listed = t.status(t.get(f"{path}?clientId={t.ctx.qa_client['id']}&pageSize=100", "admin"), 200)
        t.check(pid in [x["id"] for x in listed.items], "listed for the client", listed.json)
        offers = t.status(t.get("/api/store/offers"), 200)
        t.check(body["name"] in [o["name"] for o in offers.json], "offered in the store", offers.json)
        t.status(t.delete(f"{path}/{pid}", "admin"), 204)
        t.status(t.get(f"{path}/{pid}", "admin"), 404)
        t.check(body["name"] not in [o["name"] for o in t.status(t.get("/api/store/offers"), 200).json], "no longer offered")
    return case


S.add("Create, edit and remove a promo code", promotion_crud("p", "/api/marketing/promo-codes"), FUNCTIONAL, P1,
      "201; detail and list 200; PUT 200; offered in the store; DELETE 204; then 404 and gone from the store", needs=("qa_product",))
S.add("Create, edit and remove a discounted range", promotion_crud("r", "/api/marketing/discounted-ranges"), FUNCTIONAL, P1,
      "201; detail and list 200; PUT 200; offered in the store; DELETE 204; then 404 and gone from the store", needs=("qa_product",))


@S.case("A percentage over 100 is refused", kind=VALIDATION, priority=P2, needs=("qa_product",), expected="400")
def _(t):
    t.status(t.post("/api/marketing/promo-codes", "admin", promotion(t, f"QABAD{RUN}", 150)), 400)


@S.case("A promotion can't target another client's product", kind=SECURITY, priority=P1, needs=("qa_product", "alpha_client"),
        expected="Refused (400, 404 or 422)")
def _(t):
    r = t.post("/api/marketing/promo-codes", "admin", dict(promotion(t, f"QAX{RUN}"), clientId=t.ctx.alpha_client["id"]))
    t.check(r.status in (400, 404, 422), "refused", r.json)


# ====================================================================== Packages and payments
BIL = Suite("BIL", "Packages and payments", "Super Admin", "Super Admin: package prices, payments and subscriptions")
S = BIL


@S.case("Create, show, hide and remove a package", priority=P1, needs=("tokens",),
        expected="201 inactive (not in the store); active after PUT (in the store); DELETE 204; then 404")
def _(t):
    body = {"name": f"QA Package {RUN}", "description": "QA package.", "price": 999, "validityDays": 30, "isActive": False}
    r = t.status(t.post("/api/billing/packages", "admin", body), 201)
    pid = r.field("id")
    t.check(r.field("currency") == "INR", "priced in INR", r.json)
    t.check(pid not in [p["id"] for p in t.status(t.get("/api/store/packages"), 200).json], "inactive packages are hidden")
    t.status(t.put(f"/api/billing/packages/{pid}", "admin", dict(body, isActive=True)), 200)
    t.check(pid in [p["id"] for p in t.status(t.get("/api/store/packages"), 200).json], "active packages are shown")
    t.status(t.get(f"/api/billing/packages/{pid}", "admin"), 200)
    t.status(t.delete(f"/api/billing/packages/{pid}", "admin"), 204)
    t.status(t.get(f"/api/billing/packages/{pid}", "admin"), 404)
    t.ctx.package_body = body


@S.case("Package validity and price are checked", kind=VALIDATION, priority=P2, needs=("package_body",),
        expected="400 for 400 days (max 365), a negative price, 3 decimals and more than ₹10 crore")
def _(t):
    t.status(t.post("/api/billing/packages", "admin", dict(t.ctx.package_body, validityDays=400)), 400)
    t.status(t.post("/api/billing/packages", "admin", dict(t.ctx.package_body, price=-1)), 400)
    t.status(t.post("/api/billing/packages", "admin", dict(t.ctx.package_body, price=999.999)), 400)
    t.status(t.post("/api/billing/packages", "admin", dict(t.ctx.package_body, price=100_000_000.01)), 400)


@S.case("Payments filter by status and purpose", priority=P2, needs=("order_paid",), expected="Paid payments only; Order and Package purposes")
def _(t):
    r = t.status(t.get("/api/billing/payments?status=Paid&pageSize=100", "admin"), 200)
    t.check(r.items and all(p["status"] == "Paid" for p in r.items), "paid only", r.json)
    purposes = {p["purpose"] for p in r.items}
    for purpose in purposes:
        f = t.status(t.get(f"/api/billing/payments?purpose={purpose}&pageSize=100", "admin"), 200)
        t.check(all(p["purpose"] == purpose for p in f.items), f"purpose filter {purpose}", f.json)


@S.case("The payment summary counts and sums every paid payment", priority=P2, needs=("order_paid",),
        expected="paidCount equals the paid list's totalCount; collected equals the sum of their amounts")
def _(t):
    s = t.status(t.get("/api/billing/payments/summary", "admin"), 200)
    paid, page = [], 1
    while True:
        r = t.status(t.get(f"/api/billing/payments?status=Paid&pageSize=100&pageNumber={page}", "admin"), 200)
        paid += r.items
        if page >= r.field("totalPages", default=1):
            break
        page += 1
    t.check(s.field("paidCount") == len(paid) and s.field("paidCount") >= 1, "paid count", s.json)
    t.check(abs(s.field("collected") - sum(p["amount"] for p in paid)) < 0.01, "collected amount", s.json)
    t.check(s.field("currency") == "INR", "currency", s.json)


@S.case("The billing queue lists orders to collect", priority=P2, needs=("tokens",), expected="200 with orders")
def _(t):
    r = t.status(t.get("/api/billing/queue?pageSize=100", "admin"), 200)
    t.check(isinstance(r.items, list), "a list", r.json)


@S.case("The Payments table's status filters answer, and an order's invoice is found by its id", priority=P2, needs=("order_invoice",),
        expected="Each status filter answers; DueOnDelivery, Failed and Cancelled are empty; relatedIds finds the order's invoice and a bad id finds none")
def _(t):
    for name in ("Paid", "AwaitingPayment", "QuotesPending", "DueOnDelivery", "Failed", "Cancelled"):
        r = t.status(t.get(f"/api/billing/queue?filter={name}&pageSize=100", "admin"), 200)
        t.check(isinstance(r.items, list), f"{name} is a list", r.json)
        if name in ("DueOnDelivery", "Failed", "Cancelled"):
            t.check(r.items == [], f"{name} matches no order yet", r.json)
    i = t.ctx.order_invoice
    r = t.status(t.get(f"/api/billing/invoices?relatedIds={i['relatedId']}&pageSize=100", "admin"), 200)
    t.check([x["id"] for x in r.items] == [i["id"]], "the invoice of that order", r.json)
    r = t.status(t.get("/api/billing/invoices?relatedIds=not-an-id&pageSize=100", "admin"), 200)
    t.check(r.items == [], "a bad id finds nothing", r.json)
    # The Payments table asks for a whole page of orders at once (12 ids is over 256 characters).
    ids = ",".join([i["relatedId"]] + [str(uuid.uuid4()) for _ in range(11)])
    r = t.status(t.get(f"/api/billing/invoices?relatedIds={ids}&pageSize=100", "admin"), 200)
    t.check([x["id"] for x in r.items] == [i["id"]], "a page of order ids still finds the invoice", r.json)
    t.status(t.get(f"/api/billing/invoices?search={'a' * 257}&pageSize=100", "admin"), 400)


# ====================================================================== Order console
@S.case("Tax invoices: search, type, month and PDF", priority=P1, needs=("order_invoice",),
        expected="The invoice is found by number and by buyer; Business filter; this month lists it; a bad month is 400; the PDF downloads")
def _(t):
    i = t.ctx.order_invoice
    r = t.status(t.get("/api/billing/invoices?search=" + i["number"], "admin"), 200)
    t.check([x["id"] for x in r.items] == [i["id"]], "found by number", r.json)
    month = i["invoiceDate"][:7]
    r = t.status(t.get(f"/api/billing/invoices?month={month}&pageSize=100", "admin"), 200)
    t.check(i["id"] in [x["id"] for x in r.items], "listed for its month", r.json)
    r = t.status(t.get("/api/billing/invoices?kind=Business&pageSize=100", "admin"), 200)
    t.check(all(x["kind"] == "Business" and x["buyerGstin"] for x in r.items), "business invoices only, with a GSTIN", r.json)
    t.status(t.get("/api/billing/invoices?month=October", "admin"), 400)
    p = t.status(t.get(f"/api/billing/invoices/{i['id']}/pdf", "admin"), 200)
    t.check(p.headers.get("content-type", "").startswith("application/pdf") and "%PDF" in str(p.json), "a PDF", p.headers)


@S.case("Every paid payment has one invoice, numbered without gaps", priority=P1, needs=("order_invoice",),
        expected="As many invoices as paid payments; numbers 1..N in each financial year")
def _(t):
    paid = t.status(t.get("/api/billing/payments/summary", "admin"), 200).field("paidCount")
    r = t.status(t.get("/api/billing/invoices?pageSize=100", "admin"), 200)
    t.check(r.field("totalCount") == paid, f"{paid} paid payments, as many invoices", r.json)
    years = {}
    for x in r.items:
        _, year, seq = x["number"].split("/")
        years.setdefault(year, []).append(int(seq))
    t.check(all(sorted(seqs) == list(range(1, len(seqs) + 1)) for seqs in years.values()), "1..N per year, no gaps or repeats", years)


@S.case("Export a month's invoices as CSV", priority=P1, needs=("order_invoice",),
        expected="200 text/csv with the GST columns and one row per invoice, including this one")
def _(t):
    i = t.ctx.order_invoice
    r = t.status(t.get("/api/billing/invoices/export?month=" + i["invoiceDate"][:7], "admin"), 200)
    t.check(r.headers.get("content-type", "").startswith("text/csv"), "CSV", r.headers)
    text = str(r.json).lstrip("\ufeff")
    t.check(text.startswith("Invoice number,Invoice date,Type,Buyer,Buyer GSTIN,Place of supply,HSN/SAC"), "the GST columns", text[:200])
    t.check(f'"{i["number"]}"' in text, "the invoice is in it", text[:500])


ORD = Suite("ORD", "Order console", "Super Admin", "Super Admin: order console")
S = ORD


@S.case("Raise a direct order, quote it and move it on", priority=P1, needs=("qa_product",),
        expected="201 Placed with the quote pending; quote 200; Confirmed 200; moving back to Placed is refused")
def _(t):
    body = {"clientId": t.ctx.qa_client["id"], "route": "Direct", "dealerId": None, "productId": t.ctx.qa_product["id"], "quantity": 5,
            "customerName": "QA Buyer", "customerMobile": data.mobile("+9183"), "deliveryAddress": "1 QA Street, Ahmedabad",
            "deliveryPincode": "380015", "total": None, "customerUserId": None, "finish": "Matte"}
    r = t.status(t.post("/api/ordering/orders", "admin", body), 201)
    oid = r.field("summary", "id")
    t.check(r.field("summary", "status") == "Placed" and r.field("summary", "isQuotePending"), "placed, quote pending", r.json)
    t.status(t.post(f"/api/ordering/orders/{oid}/status", "admin", {"status": "Confirmed", "note": "QA"}), 422)
    r = t.status(t.put(f"/api/ordering/orders/{oid}/quote", "admin", {"total": 2500}), 200)
    t.check(r.field("summary", "total") == 2500 and not r.field("summary", "isQuotePending"), "quoted", r.json)
    r = t.status(t.post(f"/api/ordering/orders/{oid}/status", "admin", {"status": "Confirmed", "note": "QA"}), 200)
    t.check(r.field("summary", "status") == "Confirmed" and r.field("history"), "confirmed with history", r.json)
    t.check(r.field("summary", "confirmedQuantity") == 5, "a plain status change to Confirmed counts the ordered quantity, so the customer can pay", r.json)
    t.status(t.post(f"/api/ordering/orders/{oid}/status", "admin", {"status": "Delivered", "note": "QA skip"}), 422)
    t.status(t.post(f"/api/ordering/orders/{oid}/status", "admin", {"status": "OutForDelivery", "note": "QA skip"}), 422)
    r = t.post(f"/api/ordering/orders/{oid}/status", "admin", {"status": "Placed", "note": "QA back"})
    t.check(r.status in (409, 422), "an order can't move backwards", r.json)
    listed = t.status(t.get(f"/api/ordering/orders?clientId={t.ctx.qa_client['id']}&status=Confirmed", "admin"), 200)
    t.check(oid in [o["id"] for o in listed.items], "filters find it", listed.json)
    t.check(oid in [o["id"] for o in t.status(t.get("/api/client/orders", "qa_client"), 200).items], "the client sees it")
    t.ctx.qa_order = oid


@S.case("A dealer order needs a dealer", kind=VALIDATION, priority=P2, needs=("qa_product",), expected="400 or 422")
def _(t):
    body = {"clientId": t.ctx.qa_client["id"], "route": "Dealer", "dealerId": None, "productId": t.ctx.qa_product["id"], "quantity": 5,
            "customerName": "QA Buyer", "customerMobile": data.mobile("+9182"), "deliveryAddress": "1 QA Street",
            "deliveryPincode": "380015", "total": 1000, "customerUserId": None, "finish": None}
    r = t.post("/api/ordering/orders", "admin", body)
    t.check(r.status in (400, 422), "refused", r.json)


@S.case("A quantity of zero is refused", kind=VALIDATION, priority=P3, needs=("qa_product",), expected="400")
def _(t):
    body = {"clientId": t.ctx.qa_client["id"], "route": "Direct", "dealerId": None, "productId": t.ctx.qa_product["id"], "quantity": 0,
            "customerName": "QA Buyer", "customerMobile": data.mobile("+9181"), "deliveryAddress": "1 QA Street",
            "deliveryPincode": "380015", "total": None, "customerUserId": None, "finish": None}
    t.status(t.post("/api/ordering/orders", "admin", body), 400)


@S.case("Overdue and awaiting filters answer", priority=P3, needs=("tokens",), expected="200 for overdue=true and awaiting=Dealer")
def _(t):
    r = t.status(t.get("/api/ordering/orders?overdue=true&pageSize=100", "admin"), 200)
    t.check(all(o["isOverdue"] for o in r.items), "overdue only", r.json)
    r = t.status(t.get("/api/ordering/orders?awaiting=Dealer&pageSize=100", "admin"), 200)
    t.check(all(o["awaiting"] == "Dealer" for o in r.items), "awaiting the dealer only", r.json)


# ====================================================================== Engagement console
ENG = Suite("ENG", "Custom designs and enquiries console", "Super Admin", "Super Admin: custom designs, enquiries")
S = ENG


@S.case("Raise a design request for a walk-in customer and cancel it", priority=P1, needs=("meera_id",),
        expected="201 New; detail 200; assign 200; cancel 200; it leaves the open list")
def _(t):
    body = {"title": f"QA walk-in {RUN}", "brief": "Living room wall.", "customerName": "QA Walk-in", "customerMobile": data.mobile("+9180"),
            "packageId": None, "referenceImageUploadKey": None, "customerUserId": None}
    r = t.status(t.post("/api/engagement/design-requests", "admin", body), 201)
    rid = r.field("id")
    t.check(r.field("status") == "New", "new", r.json)
    t.status(t.get(f"/api/engagement/design-requests/{rid}", "admin"), 200)
    t.status(t.put(f"/api/engagement/design-requests/{rid}/designer", "admin", {"designerId": t.ctx.meera_id}), 200)
    r = t.status(t.post(f"/api/engagement/design-requests/{rid}/status", "admin", {"status": "Cancelled"}), 200)
    t.check(r.field("status") == "Cancelled", "cancelled", r.json)
    listed = t.status(t.get("/api/designer/design-requests?openOnly=true&pageSize=100", "meera"), 200)
    t.check(rid not in [x["id"] for x in listed.items], "not open any more", listed.json)


@S.case("Assigning to someone who isn't a designer is refused", kind=NEGATIVE, priority=P2, needs=("admin_id",), expected="400, 404 or 422")
def _(t):
    body = {"title": f"QA unassigned {RUN}", "brief": "QA brief.", "customerName": "QA Walk-in", "customerMobile": None,
            "packageId": None, "referenceImageUploadKey": None, "customerUserId": None}
    created = t.status(t.post("/api/engagement/design-requests", "admin", body), 201)
    r = t.put(f"/api/engagement/design-requests/{created.field('id')}/designer", "admin", {"designerId": t.ctx.admin_id})
    t.check(r.status in (400, 404, 422), "refused", r.json)


@S.case("Answer and close an enquiry from the console", priority=P1, needs=("qa_product",),
        expected="201 AwaitingClient; reply 200; close 200; replying after closing is refused")
def _(t):
    body = {"clientId": t.ctx.qa_client["id"], "subject": f"QA enquiry {RUN}", "question": "Is QA Teak available in 1 mm?",
            "customerName": "QA Asker", "customerMobile": data.mobile("+9179"), "productId": t.ctx.qa_product["id"], "customerUserId": None}
    r = t.status(t.post("/api/engagement/enquiries", "admin", body), 201)
    eid = r.field("id")
    t.status(t.get(f"/api/engagement/enquiries/{eid}", "admin"), 200)
    t.check(eid in [e["id"] for e in t.status(t.get(f"/api/engagement/enquiries?clientId={t.ctx.qa_client['id']}&openOnly=true", "admin"), 200).items],
            "listed as open")
    t.status(t.post(f"/api/engagement/enquiries/{eid}/reply", "admin", {"answer": "Yes, QA Teak comes in 1 mm and 1.5 mm sheets."}), 200)
    t.status(t.post(f"/api/engagement/enquiries/{eid}/close", "admin"), 200)
    r = t.post(f"/api/engagement/enquiries/{eid}/reply", "admin", {"answer": "A late answer that should not be accepted."})
    t.check(r.status in (409, 422), "a closed enquiry can't be answered", r.json)


# ====================================================================== Notifications
NTF = Suite("NTF", "Notifications and messages", "Super Admin", "Super Admin: notifications; all users: in-app notices and push")
S = NTF


@S.case("Send an escalation to a client", priority=P1, needs=("qa_client",),
        expected="Kinds listed; request 201; listed by related record; deliveries listed; the client sees it")
def _(t):
    kinds = t.status(t.get("/api/notifications/kinds", "admin"), 200).json
    t.check("client-escalation" in str(kinds), "client-escalation is a kind", kinds)
    cid = t.ctx.qa_client["id"]
    r = t.status(t.post("/api/notifications/requests", "admin", {
        "kind": "client-escalation", "subject": f"QA Client {RUN}", "recipientName": f"QA Client {RUN}", "relatedType": "client",
        "relatedId": cid, "note": "QA escalation", "clientId": cid}), 201)
    nid = r.field("id")
    listed = t.status(t.get(f"/api/notifications?relatedId={cid}", "admin"), 200)
    t.check(nid in [n["id"] for n in listed.items], "listed", listed.json)
    t.status(t.get(f"/api/notifications/{nid}/deliveries", "admin"), 200)
    t.check(any(n["id"] == nid for n in t.status(t.get("/api/client/notifications", "qa_client"), 200).items), "the client sees it")


@S.case("System status board and delivery monitor", priority=P2, needs=("qa_client",),
        expected="Health lists checks; delivery summary has all four channels; list pages; retry of an unknown message is not found and retry of one that has not failed changes nothing; a client can't open them")
def _(t):
    h = t.status(t.get("/api/system/health", "admin"), 200).json
    t.check(h.get("status") in ("Healthy", "Degraded", "Unhealthy") and h.get("checks"), "health lists its checks", h)
    t.check(all(set(c) == {"name", "status", "durationMs"} for c in h["checks"]), "only name, status and duration are returned", h)
    s = t.status(t.get("/api/notifications/deliveries/summary", "admin"), 200).json
    t.check({c["channel"] for c in s["last7Days"]} == {"Email", "Sms", "WhatsApp", "Push"}, "every channel is counted", s)
    page = t.status(t.get("/api/notifications/deliveries?pageSize=5", "admin"), 200)
    t.check(all(d["address"] for d in page.items), "every message shows where it was sent", page.json)
    t.status(t.get("/api/notifications/deliveries?state=Failed&overdueOnly=true", "admin"), 200)
    t.check(t.post("/api/notifications/deliveries/00000000-0000-0000-0000-00000000dead/retry", "admin", {}).status == 404, "unknown message is not found")
    if page.items:
        sent = [d for d in page.items if d["state"] != "Failed"]
        if sent:
            r = t.post(f"/api/notifications/deliveries/{sent[0]['id']}/retry", "admin", {})
            t.check(r.status == 200 and r.json["state"] == sent[0]["state"], "retrying a message that has not failed changes nothing", r.json)
    t.check(t.get("/api/system/health", "qa_client").status in (401, 403), "a client can't read the status board")
    t.check(t.get("/api/notifications/deliveries/summary", "qa_client").status in (401, 403), "a client can't read the delivery monitor")


@S.case("System health: jobs, setup, activity, security events, errors and test email", priority=P2, needs=("qa_client",),
        expected="Each view answers 200 for the admin and is closed to a client; setup never carries secrets; the test email queues a notice")
def _(t):
    jobs = t.status(t.get("/api/system/jobs", "admin"), 200).json
    t.check("available" in jobs and "recentFailures" in jobs, "jobs answers with its fields", jobs)
    setup = t.status(t.get("/api/system/setup", "admin"), 200).json
    t.check(setup and all(set(i) == {"group", "name", "state", "detail"} for i in setup), "setup lists name, state and detail only", setup)
    t.check("password" not in str(setup).lower() or "missing" in str(setup).lower() or "saved" in str(setup).lower(), "setup carries no secret value")
    act = t.status(t.get("/api/system/activity?pageSize=5", "admin"), 200)
    t.check(all({"action", "entity", "occurredAtUtc", "changed"} <= set(a) for a in act.items), "activity rows have their fields", act.json)
    named = [a for a in act.items if a.get("userId") not in (None, "system")]
    t.check(not named or any(a.get("userName") or a.get("userContact") for a in named), "activity says who made a change (name or email), not only an id", act.json)
    t.status(t.get("/api/system/activity?action=Updated&entity=Client", "admin"), 200)
    # the "By" filter takes an email address, a mobile number or a name as well as a user id
    who = next((a for a in named if a.get("userContact")), None)
    if who:
        by_contact = t.status(t.get(f"/api/system/activity?pageSize=20&user=" + __import__('urllib.parse').parse.quote(who['userContact']), "admin"), 200).json
        t.check(by_contact["totalCount"] >= 1 and all(a["userId"] == who["userId"] or a.get("userContact") for a in by_contact["items"]), "activity can be filtered by the person's email or mobile", by_contact)
    nobody = t.status(t.get("/api/system/activity?user=nobody.matches.this@example.invalid", "admin"), 200).json
    t.check(nobody["totalCount"] == 0, "an unknown email or mobile shows no activity", nobody)
    t.check({"items", "totalCount", "pageNumber", "pageSize", "totalPages"} <= set(act.json), "activity uses the standard paging fields", act.json)
    for path in ("security-events", "client-errors", "alerts"):
        pg = t.status(t.get(f"/api/system/{path}", "admin"), 200)
        t.check({"items", "totalCount", "pageNumber", "pageSize", "totalPages"} <= set(pg.json), f"{path} uses the standard paging fields", pg.json)
    r = t.status(t.post("/api/system/test-email", "admin", {}), 200)
    t.check(r.json.get("noticeId"), "the test email queued a notice", r.json)
    for path in ("jobs", "setup", "activity", "security-events", "client-errors", "alerts"):
        t.check(t.get(f"/api/system/{path}", "qa_client").status in (401, 403), f"a client can't read {path}")
    t.check(t.post("/api/system/test-email", "qa_client", {}).status in (401, 403), "a client can't send the test email")


@S.case("An unknown notification kind is refused", kind=VALIDATION, priority=P3, needs=("qa_client",), expected="400")
def _(t):
    t.status(t.post("/api/notifications/requests", "admin", {"kind": "made-up", "subject": "QA", "recipientName": "QA", "relatedType": "client",
                                                            "relatedId": t.ctx.qa_client["id"], "note": None, "clientId": None}), 400)


@S.case("Pending-only notices", priority=P3, needs=("tokens",), expected="pendingOnly=true lists only unacknowledged notices")
def _(t):
    r = t.status(t.get("/api/me/notifications?pendingOnly=true&pageSize=100", "alpha"), 200)
    t.check(all(not n.get("acknowledgedAtUtc") for n in r.items), "pending only", r.json)


@S.case("Register and remove a push device", priority=P2, needs=("tokens",), expected="POST 204; DELETE 204")
def _(t):
    token = f"ExponentPushToken[qa-{RUN}]"
    t.status(t.post("/api/me/push-devices", "royal", {"token": token, "platform": "android"}), 204)
    t.status(t.delete(f"/api/me/push-devices?token=ExponentPushToken%5Bqa-{RUN}%5D", "royal"), 204)


@S.case("An unknown push platform is refused", kind=VALIDATION, priority=P3, needs=("tokens",), expected="400")
def _(t):
    t.status(t.post("/api/me/push-devices", "royal", {"token": f"ExponentPushToken[qa-x{RUN}]", "platform": "toaster"}), 400)


@S.case("Overview metrics for the Super Admin", priority=P2, needs=("tokens",), expected="The six configured metrics")
def _(t):
    r = t.status(t.get("/api/overview", "admin"), 200)
    keys = {m["key"] for m in r.field("metrics", default=[])}
    t.check({"orders-awaiting", "open-enquiries", "open-design-requests", "dealers-pending-activation", "orders-overdue",
             "clients-pending-activation"} <= keys, "the six metrics", keys)
