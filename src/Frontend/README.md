# Dekovino Frontend

pnpm workspaces + Turborepo for the five web apps and their shared packages. The apps are
the client-approved DEKOVINO design; see
[`docs/design/client-ui-adoption.md`](../../docs/design/client-ui-adoption.md).

## Layout

```
apps/                 one app per persona, deployed independently
  super-admin-web/    Super Admin   (port 5173)
  client-web/         Client        (port 5174)
  dealer-web/         Dealer        (port 5175)
  designer-web/       Designer      (port 5176)
  end-user-web/       End-user      (port 5177)
packages/             shared code (an app imports packages, never another app)
  portal-kit/         shared portal components and demo state (@dekovino/portal-kit)
  api-client/         typed HTTP client, Zod schemas, TanStack Query hooks, logger
  auth/               token decoding, auth provider, route guards
  config/             shared TypeScript base config
  testing/            test helpers (React Testing Library, MSW)
scripts/              workspace scripts (build-demo-bundle.mjs)
```

## Commands

Dependencies have not been installed in the environment that generated this repo. Run
these where a package registry is available.

| Command | Does |
|---|---|
| `pnpm install` | installs the workspace and creates `pnpm-lock.yaml` (commit it) |
| `pnpm dev` | starts all apps |
| `pnpm --filter dekovino-super-admin-web dev` | starts one app |
| `pnpm build` | builds all apps (Turborepo, cached) |
| `pnpm build:demo` | builds all apps and assembles `dist-demo/` (same-origin demo) |
| `pnpm typecheck`, `pnpm lint` | type-check and lint the workspace |

## Notes

- **Demo data.** The apps run on browser-local demo records and share them only when served
  from one origin; use `pnpm build:demo` for reviews. Details in the adoption doc.
- **API access.** `@dekovino/api-client` holds the typed client (bearer token, correlation
  id, RFC 7807 errors, silent token refresh) and the auth, access and pincode endpoints. The
  apps use its logger today; wiring screens to the API is phase 2.
- **Authorization is enforced by the backend.** Route guards in `@dekovino/auth` only shape
  the UI.
- **Environment variables** are listed in each app's `.env.example`.
