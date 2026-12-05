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
  end-user-web/       End-user React preview (port 5177; /customer-preview/ in the demo)
  customer-web/       Customer site, the client's static HTML/JS (no build; / in the demo)
packages/             shared code (an app imports packages, never another app)
  app-shell/          start-up, settings, logging to the server, errors, notices, session, sign-in
  portal-kit/         shared portal components and demo state (@dekovino/portal-kit)
  admin-console/      platform screens on the API, shared by the admin and designer apps
  api-client/         typed HTTP client, Zod schemas, TanStack Query hooks per backend area
  auth/               token storage and claims, permission checks
  config/             shared TypeScript config and Vite settings
  testing/            test tools, one version for all (Vitest, Testing Library, MSW)
e2e/                  browser QA with Playwright against the real API (@dekovino/e2e)
scripts/              workspace scripts (build-demo-bundle.mjs, serve-demo.mjs)
```

## Commands

| Command | Does |
|---|---|
| `pnpm install` | installs the workspace from `pnpm-lock.yaml` |
| `pnpm dev` | starts all apps |
| `pnpm --filter dekovino-super-admin-web dev` | starts one app |
| `pnpm build` | builds all apps (Turborepo, cached) |
| `pnpm build:demo` | builds all apps and assembles `dist-demo/` (same-origin demo) |
| `pnpm demo` | `build:demo`, then serves `dist-demo/` on http://localhost:8765 (closest to the client's site) |
| `pnpm typecheck`, `pnpm lint` | type-check and lint the workspace |
| `pnpm test` | unit and component tests with coverage; report in `artifacts/frontend-tests/` |
| `pnpm e2e` | browser QA of the admin app against the API at `E2E_API_URL` (default `http://localhost:5080`); report in `artifacts/e2e/report/` |

## Notes

- **Wired to the API so far:** the admin app's sign-in and Overview; the designer app's
  sign-in, work desk, request board and notifications; the whole client app. Everything else runs on
  browser-local demo records, shared only when served from one origin (`pnpm demo`).
- **No copies between apps.** Each app's `src/main.tsx` is one `startApp(...)` call from
  `@dekovino/app-shell`; screens use `useApi()`. How errors reach the server log, and how
  each screen is tested: [`docs/guides/frontend-qa.md`](../../docs/guides/frontend-qa.md).
- **Authorization is enforced by the backend.** Sign-in gating and permission checks in the
  frontend only shape the UI.
- **Environment variables** are listed in each app's `.env.example`.
