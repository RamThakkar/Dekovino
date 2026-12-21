"""Sign-in for every kind of user, sessions, refresh tokens and the first-sign-in password change."""
from qa import data
from qa.framework import FUNCTIONAL, NEGATIVE, P1, P2, P3, SECURITY, VALIDATION, Suite
from qa.steps import sign_in

AUTH = Suite("AUTH", "Sign-in and sessions", "Access", "All roles: sign in with email or mobile and password")
S = AUTH


def staff_sign_in(name, title):
    def case(t):
        sign_in(t, name, email=t.config["accounts"][name]["email"])
    S.add(title, case, FUNCTIONAL, P1, "200 with an access token and a refresh token")


staff_sign_in("admin", "Super Admin signs in with email and password")
staff_sign_in("alpha", "Client admin (Alpha) signs in")
staff_sign_in("royal", "Client admin (Royal) signs in")
staff_sign_in("meera", "Designer (Meera) signs in")
staff_sign_in("priya", "Client sales user (Priya) signs in")


@S.case("Current user shows roles and permissions", priority=P1, needs=("tokens",),
        expected="GET /api/auth/me returns the Super Admin's roles and SuperAdmin.* permissions")
def _(t):
    r = t.status(t.get("/api/auth/me", "admin"), 200)
    t.check(r.field("email") == t.config["accounts"]["admin"]["email"], "the email is the admin's", r.json)
    t.check(any(p.startswith("SuperAdmin.") for p in r.field("permissions", default=[])), "Super Admin permissions are listed", r.json)
    t.ctx.admin_id = r.field("id")


@S.case("A wrong password is refused", kind=NEGATIVE, priority=P1, expected="401, the same as for an unknown account")
def _(t):
    t.status(t.post("/api/auth/login", body={"email": t.config["accounts"]["alpha"]["email"], "password": "Wrong!Password123"}), 401)


@S.case("An unknown account is refused without saying so", kind=SECURITY, priority=P1,
        expected="401 with no hint that the account doesn't exist")
def _(t):
    r = t.status(t.post("/api/auth/login", body={"email": f"nobody.{data.RUN}@example.com", "password": "Wrong!Password123"}), 401)
    t.check("not found" not in str(r.json).lower() and "exist" not in str(r.json).lower(), "the response doesn't reveal the account", r.json)


@S.case("Sign-in needs a password", kind=VALIDATION, priority=P2, expected="400 with a validation error")
def _(t):
    r = t.status(t.post("/api/auth/login", body={"email": t.config["accounts"]["alpha"]["email"], "password": ""}), 400)
    t.check(r.field("errors") is not None, "validation errors are listed", r.json)


@S.case("A refresh token gives a new pair of tokens", priority=P1, needs=("tokens",),
        expected="POST /api/auth/refresh returns 200 with a new refresh token")
def _(t):
    session = sign_in(t, "priya_refresh", email=t.config["accounts"]["priya"]["email"])
    r = t.status(t.post("/api/auth/refresh", body={"refreshToken": session["refreshToken"]}), 200)
    t.check(r.field("refreshToken") and r.field("refreshToken") != session["refreshToken"], "the refresh token is rotated")
    t.ctx.rotation = {"old": session["refreshToken"], "new": r.field("refreshToken")}


@S.case("Reusing a rotated refresh token ends the whole session", kind=SECURITY, priority=P1, needs=("rotation",),
        expected="The old token returns 401, and the newer token in the same family is revoked too")
def _(t):
    t.status(t.post("/api/auth/refresh", body={"refreshToken": t.ctx.rotation["old"]}), 401)
    t.status(t.post("/api/auth/refresh", body={"refreshToken": t.ctx.rotation["new"]}), 401)


@S.case("Signing out revokes the refresh token", kind=SECURITY, priority=P1,
        expected="POST /api/auth/logout returns 204; the refresh token then returns 401")
def _(t):
    session = sign_in(t, "priya_logout", email=t.config["accounts"]["priya"]["email"])
    t.status(t.post("/api/auth/logout", "priya_logout", {"refreshToken": session["refreshToken"]}), 204)
    t.status(t.post("/api/auth/refresh", body={"refreshToken": session["refreshToken"]}), 401)


@S.case("A made-up refresh token is refused", kind=NEGATIVE, priority=P2, expected="401")
def _(t):
    t.status(t.post("/api/auth/refresh", body={"refreshToken": "not-a-real-refresh-token-" + data.RUN}), 401)


# ---------------------------------------------------------------- dealer: first sign-in with a temporary password
@S.case("Dealer signs in by mobile with the temporary password", priority=P1, requirement="Dealer: sign in, change password",
        expected="200 with passwordChangeRequired = true")
def _(t):
    first = sign_in(t, "dealer_temp", mobile=t.config["accounts"]["dealer"]["mobile"])
    t.check(first.get("passwordChangeRequired") is True, "a password change is required", first)
    t.ctx.dealer_first = first


@S.case("The temporary session can't open the dealer app", kind=SECURITY, priority=P1, needs=("dealer_first",),
        expected="GET /api/dealer/orders returns 403; /me shows no permissions")
def _(t):
    t.status(t.get("/api/dealer/orders", "dealer_temp"), 403)
    r = t.status(t.get("/api/auth/me", "dealer_temp"), 200)
    t.check(r.field("passwordChangeRequired") is True and not r.field("permissions"), "no permissions until the change", r.json)


@S.case("A wrong current password is rejected on change", kind=VALIDATION, priority=P2, needs=("dealer_first",),
        expected="400 with an error on currentPassword")
def _(t):
    t.status(t.post("/api/auth/change-password", "dealer_temp",
                    {"currentPassword": "Wrong!Password1", "newPassword": t.config["newPassword"]}), 400)


@S.case("A weak new password is rejected", kind=VALIDATION, priority=P2, needs=("dealer_first",),
        expected="400: the policy needs 12 characters with upper, lower, digit and symbol")
def _(t):
    t.status(t.post("/api/auth/change-password", "dealer_temp",
                    {"currentPassword": t.config["samplePassword"], "newPassword": "short"}), 400)


@S.case("A new password over 128 characters is rejected", kind=VALIDATION, priority=P2, needs=("dealer_first",),
        expected="400: the longest password is 128 characters")
def _(t):
    t.status(t.post("/api/auth/change-password", "dealer_temp",
                    {"currentPassword": t.config["samplePassword"], "newPassword": "Aa1!" + "x" * 125}), 400)


@S.case("Dealer changes the password and gets full tokens", priority=P1, needs=("dealer_first",),
        expected="200 with passwordChangeRequired = false")
def _(t):
    r = t.status(t.post("/api/auth/change-password", "dealer_temp",
                        {"currentPassword": t.config["samplePassword"], "newPassword": t.config["newPassword"]}), 200)
    t.check(r.field("passwordChangeRequired") is False, "the new tokens are full tokens", r.json)
    t.ctx.tokens["dealer"] = r.field("accessToken")


@S.case("The password change ends the earlier session", kind=SECURITY, priority=P1, needs=("dealer_first",),
        expected="The refresh token from the temporary sign-in returns 401")
def _(t):
    t.status(t.post("/api/auth/refresh", body={"refreshToken": t.ctx.dealer_first["refreshToken"]}), 401)


@S.case("Dealer signs in with the new password", priority=P2, needs=("dealer_first",),
        expected="200 with passwordChangeRequired = false")
def _(t):
    r = sign_in(t, "dealer", password=t.config["newPassword"], mobile=t.config["accounts"]["dealer"]["mobile"])
    t.check(r.get("passwordChangeRequired") is False, "no change is required any more", r)


# ---------------------------------------------------------------- customer: mobile and one-time code
@S.case("Customer asks for a sign-in code", priority=P1, requirement="End user: sign in with mobile and OTP",
        expected="POST /api/customer/auth/code returns 200")
def _(t):
    t.ctx.customer_mobile = data.mobile("+9198")
    t.status(t.post("/api/customer/auth/code", body={"mobile": t.ctx.customer_mobile}), 200)


@S.case("An invalid mobile number is rejected", kind=VALIDATION, priority=P2, expected="400")
def _(t):
    t.status(t.post("/api/customer/auth/code", body={"mobile": "12"}), 400)


@S.case("A wrong code is rejected", kind=NEGATIVE, priority=P1, needs=("customer_mobile",), expected="400")
def _(t):
    t.status(t.post("/api/customer/auth/verify", body={"mobile": t.ctx.customer_mobile, "code": "000000"}), 400)


@S.case("A new customer must accept the terms", kind=NEGATIVE, priority=P1, needs=("customer_mobile",), expected="422")
def _(t):
    t.status(t.post("/api/customer/auth/verify", body={"mobile": t.ctx.customer_mobile, "code": t.config["customerOtpCode"]}), 422)


@S.case("Customer registers with the code and accepts the terms", priority=P1, needs=("customer_mobile",),
        expected="200; isNewCustomer = true and profileComplete = false")
def _(t):
    r = t.status(t.post("/api/customer/auth/verify", body={"mobile": t.ctx.customer_mobile, "code": t.config["customerOtpCode"],
                                                          "acceptTerms": True}), 200)
    t.check(r.field("isNewCustomer") is True and r.field("profileComplete") is False, "a new customer with a profile to complete", r.json)
    t.ctx.tokens["customer"] = r.field("accessToken")


@S.case("A used code can't be used again", kind=SECURITY, priority=P1, needs=("customer_mobile",), expected="400")
def _(t):
    t.status(t.post("/api/customer/auth/verify", body={"mobile": t.ctx.customer_mobile, "code": t.config["customerOtpCode"],
                                                      "acceptTerms": True}), 400)


@S.case("A returning customer signs in with a new code", priority=P1, needs=("customer_mobile",),
        expected="200 with isNewCustomer = false")
def _(t):
    t.status(t.post("/api/customer/auth/code", body={"mobile": t.ctx.customer_mobile}), 200)
    r = t.status(t.post("/api/customer/auth/verify", body={"mobile": t.ctx.customer_mobile, "code": t.config["customerOtpCode"]}), 200)
    t.check(r.field("isNewCustomer") is False, "the customer is recognised", r.json)


@S.case("The same mobile typed another way is the same customer", priority=P2, needs=("customer_mobile",),
        expected="200 with isNewCustomer = false (no second account for the same person)")
def _(t):
    digits = "".join(ch for ch in t.ctx.customer_mobile if ch.isdigit())[-10:]
    other = digits if t.ctx.customer_mobile.startswith("+") else "+91" + digits
    t.status(t.post("/api/customer/auth/code", body={"mobile": other}), 200)
    r = t.status(t.post("/api/customer/auth/verify", body={"mobile": other, "code": t.config["customerOtpCode"]}), 200)
    t.check(r.field("isNewCustomer") is False, "the existing customer is found, not a new one made", r.json)


@S.case("Sign in only: a number that is not registered gets an error and no code", kind=NEGATIVE, priority=P1,
        requirement="End user: Sign in tab", expected="400 customers.not_registered (no code is sent)")
def _(t):
    r = t.status(t.post("/api/customer/auth/code", body={"mobile": data.mobile("+9195"), "signInOnly": True}), 400)
    t.check(r.field("errorCode") == "customers.not_registered", "the error names the reason", r.json)


@S.case("Sign in only: a registered number gets its code", priority=P1, needs=("customer_mobile",),
        requirement="End user: Sign in tab", expected="200")
def _(t):
    t.status(t.post("/api/customer/auth/code", body={"mobile": t.ctx.customer_mobile, "signInOnly": True}), 200)


@S.case("The customer token carries only customer permissions", kind=SECURITY, priority=P1, needs=("tokens",),
        expected="/me lists the Customer role and EndUser.* permissions, no SuperAdmin.* ones")
def _(t):
    t.need("customer_mobile")
    r = t.status(t.get("/api/auth/me", "customer"), 200)
    perms = r.field("permissions", default=[])
    t.check("Customer" in r.field("roles", default=[]), "the Customer role", r.json)
    t.check("EndUser.Account.Manage" in perms and not any(p.startswith("SuperAdmin.") for p in perms), "customer permissions only", perms)


@S.case("A second customer signs up", priority=P2, expected="200; used later to check that customers can't see each other's data")
def _(t):
    other = data.mobile("+9196")
    t.status(t.post("/api/customer/auth/code", body={"mobile": other}), 200)
    r = t.status(t.post("/api/customer/auth/verify", body={"mobile": other, "code": t.config["customerOtpCode"], "acceptTerms": True}), 200)
    t.ctx.tokens["customer2"] = r.field("accessToken")
