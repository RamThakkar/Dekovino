# customer-web

The client's approved customer website (the landing page at `/`), kept exactly as the
client delivered it in their `dist/` folder. It is plain HTML, CSS and JavaScript with no
build step and no package dependencies, so it is not a pnpm workspace package.

| Item | Purpose |
|---|---|
| `index.html`, `customer.js`, `customer.css`, ... | Customer site: Home, Explore, Material detail, Visualizer, Saved designs, Selection, Catalogues, Register / continue as guest |
| `roles.html`, `workflows.*` | The client's earlier multi-role local workflows (linked from the site) |
| `demo-switcher.*` | The "View as" persona menu (links to `admin/`, `client/`, `dealer/`, `designer/`) |
| `catalogue-seed.json` | The real catalogue seed. The four portals carry a copy in their `public/` folders. |
| `assets/supplied/`, `assets/catalogues/` | The 68 supplied surface samples and the PDFs |

## Running it

The site links to the portals with relative paths, so it only works together with them,
served from one origin. From `src/Frontend`:

```bash
pnpm demo        # builds every app, assembles dist-demo/, serves http://localhost:8765
```

`scripts/build-demo-bundle.mjs` copies this folder to the site root of `dist-demo/`.

## Changing it

Treat these files as the approved design. Edit them only for agreed changes, and keep
`catalogue-seed.json` in sync with the copies in the portals' `public/` folders. Phase 2
replaces the browser-local demo data with API calls.
