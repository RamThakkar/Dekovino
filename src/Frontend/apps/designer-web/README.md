# dekovino-designer-web

Designer & Visualizer app. Ported from the client's `designer-ui` (hand-written CSS). Dev port **5176**.

## Scripts

| Command | Runs |
|---|---|
| `pnpm dev` | `vite` (port 5176, from `vite.config.ts`) |
| `pnpm build` | `tsc -b && vite build` |
| `pnpm preview` | `vite preview` |
| `pnpm lint` | `eslint .` |
| `pnpm typecheck` | `tsc --noEmit` |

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
| `VITE_APP_URL_END_USER` | "View as" target for that persona. Empty = the client relative link (combined demo bundle). |
| `VITE_APP_URL_SUPER_ADMIN` | "View as" target for that persona. Empty = the client relative link (combined demo bundle). |
| `VITE_APP_URL_CLIENT` | "View as" target for that persona. Empty = the client relative link (combined demo bundle). |
| `VITE_APP_URL_DEALER` | "View as" target for that persona. Empty = the client relative link (combined demo bundle). |
| `VITE_APP_URL_DESIGNER` | "View as" target for that persona. Empty = the client relative link (combined demo bundle). |

## Notes

- Sign-in is required (accounts with `Designer.Workspace.View`). Wired to the API: the work desk, the request board (start, upload the final image, return, nudge) and notifications. Menu entries follow the designer's permissions. The shared consoles (products, banners, clients, ...) still use browser-local sample data; see `docs/guides/frontend-qa.md`.
- Shared components and demo state come from `@dekovino/portal-kit`.
- Start-up, error handling, logging to the server, notices and the theme come from `@dekovino/app-shell` (`src/main.tsx` is one `startApp` call).
- Original client notes for this app: `docs/design/delivery-notes/apps/designer-web.md`.
