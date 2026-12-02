# Authentication & Token Refresh

## Overview

- **Access token (JWT, HS256)** — short-lived (default 15 min). Carries `sub`,
  `name`, `email`, `role` (per role), `permission` (per effective permission),
  `tenant_id`. Validated by every API via the `Security` building block.
- **Refresh token** — opaque random value, default 7-day lifetime, stored
  **hashed** server-side, **rotated** on every use (old one revoked), and revoked
  on logout or when a user's access changes.

## Endpoints (backend — implemented)

| Endpoint | Auth | Purpose |
|---|---|---|
| `POST /api/auth/login` | anonymous | email + password → `{ accessToken, refreshToken, …expiry }` |
| `POST /api/auth/refresh` | anonymous | `{ refreshToken }` → a NEW token pair (rotates the refresh token) |
| `POST /api/auth/logout` | bearer | revokes the supplied refresh token |
| `GET  /api/auth/me` | bearer | current user's id/email/roles/permissions |

Rotation means a refresh token is single-use: calling `/refresh` revokes the one
you sent and returns a new one. Reusing a revoked token fails (a theft signal).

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

## Mobile app — the contract (separate repo)

The mobile app is maintained separately, but the API is ready for it. Implement
the same pattern in the mobile HTTP client:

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
- Requires CORS `AllowCredentials` + the frontend `fetch` using `credentials:
  'include'`.

This is a clean, additive change on top of the current implementation.

## Security notes

- All **authorization** is enforced on the backend (permission policies). Frontend
  guards (`ProtectedRoute`, `RequirePermission`) are UX only.
- Access tokens are short-lived so revoked permissions take effect quickly (on the
  next refresh). Saving a user's access in Access Management **revokes their
  refresh tokens**, forcing a fresh login for the new permissions.
- Never log tokens. The signing key comes from Secrets Manager in non-dev.
