# Error pages (client design)

The 403, 404, 500 and 503 pages, the tab icon (`favicon.ico`) and their assets.

- **The server** (Caddy, `deploy/starter/Caddyfile`) shows these HTML pages for its own
  errors: an address that doesn't exist (404), or the API unreachable (503). The site build
  (`scripts/build-demo-bundle.mjs`) copies this folder to `/errors/`.
- **The apps** show the same design from React (`packages/app-shell/src/errors/ErrorPage.tsx`),
  using the images in `assets/`. In the apps, a 404 is an unknown page (`#something`), a 403
  an account without access to the app, a 500 a crash, and a 503 the server not reachable.

Changes to the delivered files: links point to the real pages (`/#catalogues`, `/#help`, …),
asset paths are absolute (`/errors/assets/…`), and a phone layout was added at the end of
`assets/styles.css`.
