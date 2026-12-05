# dekovino-end-user-web

End-user app. Ported from the client's `customer-ui` (Tailwind v4 + shadcn/Radix). Dev port **5177**.

## Scripts

| Command | Runs |
|---|---|
| `pnpm dev` | `vite` (port 5177, from `vite.config.ts`) |
| `pnpm build` | `tsc -b && vite build` |
| `pnpm preview` | `vite preview` |
| `pnpm lint` | `eslint .` |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm format` | `prettier --write "**/*.{ts,tsx}"` |

Build output goes to `dist/`.

## Environment

Copy `.env.example` to `.env.local`.

| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | API origin. Empty = this site's origin; `pnpm dev` and `pnpm preview` forward `/api` to the API. |
| `VITE_API_PROXY_TARGET` | Where the dev and preview servers send `/api`. Default `https://localhost:7443` (the API's https profile). |
| `VITE_RELEASE` | Release label sent with every log entry. Default: the Vite mode. |
| `VITE_CONSOLE_LOG_LEVEL` | Lowest level written to the browser console. Default `debug` in dev, `warn` in builds. |
| `VITE_SERVER_LOG_LEVEL` | Lowest level sent to the server log (`POST /api/client-logs`), or `off`. Default `warn`. |

## Notes

- Runs on the client's browser-local demo data; there is no sign-in or API call yet.
- Shared components and demo state come from `@dekovino/portal-kit`.
- Start-up, error handling, logging to the server, notices and the theme come from `@dekovino/app-shell` (`src/main.tsx` is one `startApp` call).
- Original client notes for this app: `docs/design/delivery-notes/apps/end-user-web.md`.
