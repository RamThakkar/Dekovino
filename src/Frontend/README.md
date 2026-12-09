# Dekovino Frontend

pnpm workspaces + Turborepo for the five web apps and their shared packages. The apps are
the client-approved DEKOVINO design; see
[`docs/design/client-ui-adoption.md`](../../docs/design/client-ui-adoption.md).

## Layout

```
apps/                 one app per persona, deployed independently
  super-admin-web/    Super Admin   (port 5173)
  client-web/         Client        (port 5174)
  designer-web/       Designer      (port 5176)
  end-user-web/       Customer storefront (port 5177; / in the demo)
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

- **Every app runs on the API** (sign-in, every list and form). `pnpm demo` serves the four
  builds from one origin for reviews.
- **No copies between apps.** Each app's `src/main.tsx` is one `startApp(...)` call from
  `@dekovino/app-shell`; screens use `useApi()`. How errors reach the server log, and how
  each screen is tested: [`docs/guides/frontend-qa.md`](../../docs/guides/frontend-qa.md).
- **Authorization is enforced by the backend.** Sign-in gating and permission checks in the
  frontend only shape the UI.
- **Environment variables** are listed in each app's `.env.example`.

## Lists: paging and search

Every list the API pages is paged on the server, and every search box searches as you type.
New screens follow the same pattern:

- **State:** `useListPage({ resetOn: [filters...] })` from `@dekovino/app-shell`. It holds
  the search text and the page, and gives `page` (`{ pageNumber, pageSize }`) and `search`
  to pass to the API hook.
  - The search goes out 300 ms after typing pauses (`SEARCH_DELAY_MS`). It goes at once on
    Enter or when the box is cleared, and is capped at 256 characters (the API's limit).
  - A new search, a filter in `resetOn` or a new page size goes back to page 1.
- **Search box:** `<input {...listPage.searchProps} />`.
- **Controls:** `<Pagination>` from `@dekovino/portal-kit/Pagination` (in the admin console,
  `<ListPager>` from `shared.tsx`) shows "Showing 21–40 of 134", previous and next, page
  numbers and rows per page. It is hidden when everything fits on one page, and moves to the
  last page if rows are removed.
- **Loading:** list hooks keep the previous page on screen while the next one loads
  (`placeholderData`). Pass `query.isPlaceholderData` as `busy`.
- **Totals:** show the API's `totalCount`, not `items.length` (`FeedbackTable` takes
  `totalCount`). Never add up `items` for a figure: ask the API (for example
  `usePaymentSummary`).
- **Storefront:** search, filters and page live in the address (`#designs?q=oak&page=2`), so
  results can be shared. `useLiveSearch(place)` (`apps/end-user-web/src/ui.tsx`) updates
  `?q=` with `history.replaceState`, so there is no history entry per keystroke. Page links
  are real links.
- **Sorting:** table column sorting orders the rows on the current page. The API's own order
  (usually newest first) decides what is on each page.

