# Error pages (client design)

One page per code, in a light and a dark version: 400, 401, 403, 404, 408, 409, 429, 500, 502,
503 and 504 (`<code>-light.html`, `<code>-dark.html`), each a self-contained page of the client.

- `<code>.html` is a small wrapper that opens the light or dark page by the visitor's colour
  scheme. **The server** (Caddy, `deploy/starter/Caddyfile`) shows it for its own errors, with the
  real status code. The site build (`scripts/build-demo-bundle.mjs`) copies this folder to `/errors/`.
- **The apps** (`packages/app-shell/src/errors/ErrorPage.tsx`) show the same page in a frame with
  `?app=1&label=...`: the page's main button then tells the app, which runs its own action
  (sign out, try again, go to the dashboard).

Changes to the delivered files (kept small so a new delivery can be re-applied): a tab icon,
`noindex`, links and reload act on the whole window (`<base target="_top">`), the sign-in link
goes to `/`, and a short script at the end for the label and the app hand-off.
