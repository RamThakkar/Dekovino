// Serves ./dist-demo (built by build-demo-bundle.mjs) on http://localhost:8765.
// Dependency-free static server for local reviews only. Not for production.
//   node scripts/serve-demo.mjs [port]
import { createReadStream, existsSync, statSync } from "node:fs"
import { createServer } from "node:http"
import { dirname, extname, join, normalize, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "dist-demo")
const port = Number(process.argv[2] ?? process.env.PORT ?? 8765)

if (!existsSync(join(root, "index.html"))) {
  console.error("serve-demo: dist-demo/ is missing. Run the build:demo script first.")
  process.exit(1)
}

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".pdf": "application/pdf",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
}

createServer((req, res) => {
  let pathname
  try {
    pathname = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname)
  } catch {
    res.writeHead(400).end("Bad request")
    return
  }

  // Stay inside dist-demo.
  let file = normalize(join(root, pathname))
  if (file !== root && !file.startsWith(root + sep)) {
    res.writeHead(403).end("Forbidden")
    return
  }

  if (existsSync(file) && statSync(file).isDirectory()) {
    if (!pathname.endsWith("/")) {
      res.writeHead(301, { Location: pathname + "/" }).end()
      return
    }
    file = join(file, "index.html")
  }

  if (!existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found")
    return
  }

  res.writeHead(200, {
    "Content-Type": types[extname(file).toLowerCase()] ?? "application/octet-stream",
    "Cache-Control": "no-cache",
  })
  createReadStream(file).pipe(res)
}).listen(port, () => {
  console.log(`Dekovino demo: http://localhost:${port}/`)
  console.log("  Customer /   Admin /admin/   Client /client/   Dealer /dealer/   Designer /designer/")
  console.log("Press Ctrl+C to stop.")
})
