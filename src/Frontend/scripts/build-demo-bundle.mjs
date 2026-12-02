// Assembles the five built apps into ONE same-origin layout, matching the client's
// original static hosting:  /  (customer site)  /admin  /client  /dealer  /designer
// plus the React customer journey preview at /customer-preview/.
//
// Why: the approved design shares records between personas through browser
// localStorage/IndexedDB, which only works when every app is served from the same
// origin. Independent per-app deployments (separate CloudFront domains) do not share
// that storage. Use this bundle for client demos/reviews; use per-app deploys for
// real environments once the apps talk to the API.
//
// Run after `turbo run build` (see the `build:demo` script). Output: ./dist-demo
// Serve it with `node scripts/serve-demo.mjs` (or `pnpm demo`, which builds and serves).
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const out = join(root, "dist-demo")

const layout = [
  { app: "end-user-web", mount: "customer-preview" },
  { app: "super-admin-web", mount: "admin" },
  { app: "client-web", mount: "client" },
  { app: "dealer-web", mount: "dealer" },
  { app: "designer-web", mount: "designer" },
]

const fail = (msg) => { console.error(`build-demo-bundle: ${msg}`); process.exit(1) }

for (const { app } of layout) {
  if (!existsSync(join(root, "apps", app, "dist", "index.html"))) {
    fail(`apps/${app}/dist/index.html is missing. Run the builds first (pnpm build).`)
  }
}

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

// 1) each app's build -> its mount point
for (const { app, mount } of layout) {
  cpSync(join(root, "apps", app, "dist"), join(out, mount), { recursive: true })
}

// 2) the apps reference shared files by ABSOLUTE path (/assets/logo.png, fonts, request
//    photos...). Merge every app's public/assets into the single root /assets.
const conflicts = []
for (const { app } of layout) {
  const pub = join(root, "apps", app, "public", "assets")
  if (!existsSync(pub)) continue
  const walk = (dir, rel = "") => {
    for (const name of readdirSync(dir)) {
      const from = join(dir, name), to = join(out, "assets", rel, name)
      if (statSync(from).isDirectory()) { walk(from, join(rel, name)); continue }
      if (existsSync(to) && !readFileSync(to).equals(readFileSync(from))) conflicts.push(join("assets", rel, name))
      mkdirSync(dirname(to), { recursive: true })
      cpSync(from, to)
    }
  }
  walk(pub)
}

// 3) the client's static customer site (no build step) -> the site root. It is copied
//    last, so its assets (supplied samples, PDFs, fonts, logo) and its
//    catalogue-seed.json win over the per-app copies.
const customerSite = join(root, "apps", "customer-web")
if (!existsSync(join(customerSite, "index.html"))) fail("apps/customer-web/index.html is missing.")
for (const name of readdirSync(customerSite)) {
  if (name === "README.md") continue
  cpSync(join(customerSite, name), join(out, name), { recursive: true })
}

if (conflicts.length) console.warn("build-demo-bundle: differing files with the same path (last app wins):\n  " + conflicts.join("\n  "))
console.log(`build-demo-bundle: wrote ${out}\nServe it with:  node scripts/serve-demo.mjs   (http://localhost:8765)`)
