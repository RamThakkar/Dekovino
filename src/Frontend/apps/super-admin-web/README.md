# dekovino-super-admin-web

Super Admin app. Ported from the client's `admin-ui` (Tailwind v4 + shadcn/Radix). Dev port **5173**.

## Scripts

| Command | Runs |
|---|---|
| `pnpm dev` | `vite --port 5173` |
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
| `VITE_LOG_INGEST_URL` | Endpoint that receives browser errors (`POST /api/client-logs`). Empty = console only. |
| `VITE_APP_URL_END_USER` | "View as" target for that persona. Empty = the client relative link (combined demo bundle). |
| `VITE_APP_URL_SUPER_ADMIN` | "View as" target for that persona. Empty = the client relative link (combined demo bundle). |
| `VITE_APP_URL_CLIENT` | "View as" target for that persona. Empty = the client relative link (combined demo bundle). |
| `VITE_APP_URL_DEALER` | "View as" target for that persona. Empty = the client relative link (combined demo bundle). |
| `VITE_APP_URL_DESIGNER` | "View as" target for that persona. Empty = the client relative link (combined demo bundle). |

## Notes

- Runs on the client's browser-local demo data; there is no sign-in or API call yet.
- Shared components and demo state come from `@dekovino/portal-kit`.
- Errors are reported through `src/observability` (error boundary, global handlers, logger).
- Original client notes for this app: `docs/design/delivery-notes/apps/super-admin-web.md`.
