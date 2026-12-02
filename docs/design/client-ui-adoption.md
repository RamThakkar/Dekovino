# Client UI adoption (DEKOVINO design, phase 1)

The five web apps use the **client-approved design** (React 19, Vite 8, TypeScript 6,
Tailwind v4, shadcn/Radix). The design is the source of truth for visuals and flows.
The client's design notes are in [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) and
[`delivery-notes/`](delivery-notes).

> Status: **phase 1 = the approved UI, imported as delivered.** It runs on the client's
> local demo data. Connecting it to the .NET API is phase 2.
> Nothing here has been built or run yet; see "Verification".

## Mapping

| Client folder | App | Dev port | Notes |
|---|---|---|---|
| `admin-ui` | `src/Frontend/apps/super-admin-web` | 5173 | shadcn/Radix + Tailwind v4 |
| `client-ui` | `src/Frontend/apps/client-web` | 5174 | hand-written CSS |
| `dealer-ui` | `src/Frontend/apps/dealer-web` | 5175 | hand-written CSS |
| `designer-ui` | `src/Frontend/apps/designer-web` | 5176 | hand-written CSS |
| `customer-ui` | `src/Frontend/apps/end-user-web` | 5177 | shadcn/Radix + Tailwind v4; browse, product, enquiry, cart only |
| `shared/` | `src/Frontend/packages/portal-kit` | n/a | `@dekovino/portal-kit` |

Each app's own README describes its scripts and environment variables.

## What changed from the client's delivery

Only what the monorepo required. Screens, styling and behaviour are untouched.

1. **`shared/` became a workspace package.** Imports of `../../shared/X` are now
   `@dekovino/portal-kit/X` (TS/TSX and CSS `@import`).
2. **No app imports another app's source.** `shared` imported
   `../admin-ui/src/data` and `../designer-ui/src/data`; those two files now live in
   `portal-kit/src/demo-data/`, and each app's `src/data.ts` re-exports its own.
3. **"View as" links are configurable.** Defaults equal the client's original relative
   links (`../admin/` etc.). Set `VITE_APP_URL_SUPER_ADMIN`, `_CLIENT`, `_DEALER`,
   `_DESIGNER`, `_END_USER` when apps are deployed separately.
4. **Build output is `dist/`** in every app (was `../dist/<app>`), so Turborepo, the
   Dockerfile and S3/CloudFront publishing work.
5. **Central error logging kept.** Each app's `main.tsx` wraps the UI in the
   `ErrorBoundary` and registers the global error handlers.
6. **One React copy workspace-wide** via `pnpm.overrides` (react / react-dom 19.3.1).
7. **Versions follow the client's lockfiles** (React 19.3.1, Vite 8.3.8, TypeScript
   6.0.3, Tailwind 4.3.5, ESLint 10.14.0). The `package-lock.json` files were dropped
   because this repo uses pnpm.
8. `packages/auth/src/token.ts` no longer falls back to Node's `Buffer` (the client's
   `tsconfig` limits global types to `vite/client`).

## Important: the demo only shares data on one origin

The client's personas (Customer, Admin, Designer, Client, Dealer) share records through
browser `localStorage` / IndexedDB. That works only when all five apps are served from
**the same origin**, as in their original combined `dist/`. With `pnpm dev` (five ports)
or five separate CloudFront domains, each app sees its own empty storage.

```bash
cd src/Frontend
pnpm install
pnpm demo                  # builds all apps, assembles dist-demo/, serves :8765
# /  customer site   /admin  /client  /dealer  /designer   /customer-preview
```

Use that bundle for client reviews. Once the apps use the API, shared state comes from
the backend and separate deployments work.

## Delivery contents and known gaps

- **The first zip uploaded to the repo lacked the client's `dist/` folder.** It was
  added later from the original delivery (December 2026):
  - the static customer site (`dist/index.html`, `customer.js`, room visualizer, My Space,
    brand discovery, register / continue as guest) is now
    [`apps/customer-web`](../../src/Frontend/apps/customer-web), kept verbatim and served at `/`;
  - the real `catalogue-seed.json` replaced the placeholder seed in every portal;
  - the 68 supplied samples and the catalogue PDFs are in `apps/customer-web/assets/`.
  - The client's prebuilt portals in that `dist/` were not kept: their text matches our
    source builds, so they are rebuilt from source.
- **Catalogue images need the combined demo.** Seed image paths point at
  `/assets/supplied/...`, which only `customer-web` provides. With a single portal's dev
  server the catalogue loads but its images do not; use `pnpm demo`.
- **`end-user-web`** is the client's separate React preview of the browse, product and
  enquiry journey. It is served at `/customer-preview/` in the demo.
- **Everything is demo behaviour:** fictional records, dummy OTP `123456`, simulated
  payment, no authentication or authorization (the client's README states this).

## Original client delivery

The client's original archive (`Dekovino-main.zip`) is **not stored in this repository**.
Keep the original zip in the team's shared storage. Anything that was intentionally not
carried over is only in that archive:

- `tests/*.cjs` and `tests/test_backend.py`, the client's Playwright acceptance scripts
  (written for their combined static layout and the missing legacy site, so they are not
  runnable here as they are);
- `backend/server.py`, a Python/SQLite API sketch (the backend here is .NET);
- the per-app `package-lock.json` files and `AGENTS.md`.

## Phase 2 (not started)

1. Real sign-in in front of each app, using `/api/auth/*` and the silent-refresh client
   in `@dekovino/api-client` and `@dekovino/auth`.
2. Admin "People and access" screens backed by `/api/access/*` (replacing the demo
   store); permission-aware navigation from the token claims.
3. Replace each demo store (`feedback-state`, `catalogue-store`, ...) with API calls,
   module by module, adding the matching .NET modules (Catalogue, Orders, Dealers...).
4. Per-app independent deployment, once shared state is server-side.

## Verification

Run here (static only; no package registry or build tooling is available in the
authoring sandbox): imports and `portal-kit` exports resolve, every bare import is declared
in its `package.json`, TS/TSX syntax checks pass, JSON parses, and
`scripts/build-demo-bundle.mjs` produces the expected layout against fake builds.

**Not run:** `pnpm install`, type-check, `vite build`, lint, or any screen in a browser.
Run `pnpm install && pnpm build && pnpm build:demo` and compare a few screens against
[`preview.png`](preview.png) before relying on this.
