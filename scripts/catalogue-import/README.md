# catalogue-import (reference)

`import-catalogue.py` rebuilds the client's catalogue seed (`catalogue-seed.json`) and the
optimised sample images and PDFs from the Google Drive files listed in
`catalogue-source-files.json`. The company directory it merges in is `catalogue-directory.json`, next to the script.

It is **not wired into any build** and will not run unchanged:

- it uses macOS `sips` for image conversion;
- it downloads from Google Drive (network access required);
- it assumes the client's original folder layout (`dist/assets/supplied`).

Adapt the paths, then put the generated `catalogue-seed.json` and `assets/supplied/` into each
app's `public/` folder (replacing the placeholder seed). See
[`docs/design/client-ui-adoption.md`](../../docs/design/client-ui-adoption.md).
