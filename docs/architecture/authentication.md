# Authentication & Token Refresh

## Overview

- **Access token (JWT, HS256)** — short-lived (default 15 min). Carries `sub`,
  `name`, `email`, `role` (per role), `permission` (per effective permission),
  `tenant_id`. Validated by every API via the `Security` building block.
- **Refresh token** — opaque random value, default 7-day lifetime, stored
  **hashed** server-side and **rotated** on every use (the old one is revoked).
  Each sign-in starts a **session** (token family); logout, an access change, or a
  deactivated/locked-out user revokes the session.

## Endpoints (backend — implemented)

| Endpoint | Auth | Purpose |
|---|---|---|
| `POST /api/auth/login` | anonymous, rate-limited per IP | email + password → `{ accessToken, refreshToken, …expiry }` |
| `POST /api/auth/refresh` | anonymous, rate-limited per IP | `{ refreshToken }` → a NEW token pair (rotates the refresh token) |
| `POST /api/auth/logout` | bearer | ends the session of the supplied refresh token, if it belongs to the caller |
| `GET  /api/auth/me` | bearer | current user's id/email/roles/permissions |

Rotation means a refresh token is single-use: calling `/refresh` revokes the one
you sent and returns a new one.

- **Reuse detection.** Presenting a token that was already rotated or revoked means
  someone holds a copy: the whole session is revoked, a `Security:` warning is
  logged, and the client must sign in again.
- **Concurrent refresh.** Rotation is atomic. If two requests send the same token at
  once, one gets the new pair and the other gets 401 without ending the session.
  Clients should still refresh single-flight (see below).
- **User status.** Refresh fails, and the session is revoked, if the user was
  deactivated or is locked out.
- **Rate limits.** `/login` and `/refresh` allow `Api:RateLimit:AuthPermitPerMinute`
  requests per IP per minute (default 10); every endpoint also has the global
  per-user/per-IP limit `Api:RateLimit:PermitPerMinute` (default 300).

## Web frontend — silent refresh (implemented, Option A)

The shared `HttpClient` (`@dekovino/api-client`) refreshes transparently:

1. A request returns **401**.
2. If a refresh token exists and the request wasn't an `/api/auth/*` call, the
   client calls `/api/auth/refresh` **once** and **retries the original request**.
3. **Single-flight:** if many requests 401 at the same moment (typical right after
   expiry), only **one** refresh fires; the others await it, then retry. This
   prevents a "refresh storm" and rotation races.
4. If refresh fails (or the retry still 401s) → `onUnauthorized` → the app logs out.

Tokens are held **in memory** (`AuthProvider`), not `localStorage` — the safest
default against XSS token theft. Trade-off: a full page reload ends the session
(the user logs in again). See "Hardening" for the cookie-based alternative that
survives reloads.

Wiring (already done in `super-admin-web`): `ApiProvider` passes `getRefreshToken`,
a `refresh` function (a bare no-auth client calling `/api/auth/refresh`), and
`onTokensRefreshed` (stores the rotated pair). A `useRef` mirror ensures the client
always reads the latest refresh token after rotation.

## Mobile apps — the contract

The dealer and customer apps follow the same pattern. Mobile-specific sign-in
(customer OTP, dealer mobile number, device sessions, push registration) is still
to be built; see `docs/reports/backend-audit.md` (P1). Implement this in the mobile
HTTP client:

1. Store the refresh token in the **OS secure store** (iOS Keychain / Android
   Keystore) — never plain storage.
2. Send the access token as `Authorization: Bearer <jwt>`.
3. On **401**, call `POST /api/auth/refresh` with `{ "refreshToken": "<token>" }`,
   persist the returned **new** pair (rotation!), and retry the original request.
4. Use the same single-flight guard so concurrent 401s trigger one refresh.
5. On refresh failure → clear tokens and route to login.

Request/response shapes are identical to the web client (see endpoints above).

## Hardening (recommended next — "Option A+")

Move the refresh token to an **`HttpOnly; Secure; SameSite=Strict` cookie** for the
web apps:
- `/api/auth/login` and `/api/auth/refresh` set the refresh token as an HttpOnly
  cookie; JavaScript can't read it (defeats XSS token theft) and it survives page
  reloads.
- Keep the body-based `{ refreshToken }` path for **mobile** (no cookies).
- Requires CORS `AllowCredentials` (currently off, because tokens travel in
  headers) + the frontend `fetch` using `credentials: 'include'`. Because the
  frontends are deployed on separate CloudFront domains, `SameSite=Strict` only
  works if they share a registrable domain with the API (e.g. `*.dekovino.com`).

This is a clean, additive change on top of the current implementation.

## Security notes

- All **authorization** is enforced on the backend (permission policies). Frontend
  guards (`ProtectedRoute`, `RequirePermission`) are UX only.
- Access tokens are short-lived so revoked permissions take effect quickly (on the
  next refresh). Saving a user's access in Access Management **revokes their
  sessions**, forcing a fresh login for the new permissions.
- Access management can't be used to gain privileges: no self-edits, tenant users
  only (unless platform scope), only platform administrators change system roles,
  others grant only permissions they hold, and the last Super Administrator stays.
- Never log tokens. In AWS the signing key is a Secrets Manager secret injected as
  `Jwt__SigningKey`.
