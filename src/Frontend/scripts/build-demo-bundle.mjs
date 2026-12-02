// Assembles the five built apps into ONE same-origin layout, matching the client's
// original static hosting:  /  (end-user)  /admin  /client  /dealer  /designer
//
// Why: the approved design shares records between personas through browser
// localStorage/IndexedDB, which only works when every app is served from the same
// origin. Independent per-app deployments (separate CloudFront domains) do not share
// that storage. Use this bundle for client demos/reviews; use per-app deploys for
// real environments once the apps talk to the API.
//
// Run after `turbo run build` (see the `build:demo` script). Output: ./dist-demo
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const out = join(root, "dist-demo")

const layout = [
  { app: "end-user-web", mount: "" },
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

// 1) each app's build -> its mount point (end-user first so the others never get overwritten)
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

// 3) the shared catalogue store fetches /catalogue-seed.json from the site root
const seed = layout.map(({ app }) => join(root, "apps", app, "public", "catalogue-seed.json")).find(existsSync)
if (seed) cpSync(seed, join(out, "catalogue-seed.json"))
else console.warn("build-demo-bundle: no catalogue-seed.json found; catalogue screens will show a load error.")

if (conflicts.length) console.warn("build-demo-bundle: differing files with the same path (last app wins):\n  " + conflicts.join("\n  "))
console.log(`build-demo-bundle: wrote ${out}\nServe it with any static server, e.g.  npx serve dist-demo -l 8765`)
