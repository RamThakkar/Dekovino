// A small paced load test (Node 18+, no installs). Use it where k6 is not available or where the
// API limits each address (300 requests a minute): it keeps the total request rate under a cap.
//   BASE_URL=https://staging.dekovino.com USERS=20 DURATION_S=120 MAX_RPS=4 node tests/Load/paced-load.mjs storefront
//   ADMIN_EMAIL=... ADMIN_PASSWORD=... node tests/Load/paced-load.mjs admin     (read-only screens)
// It stops by itself after 5 failures in a row (429 or 5xx) so it can never hammer a struggling server.
const base = (process.env.BASE_URL || "https://localhost").replace(/\/+$/, "")
const users = Number(process.env.USERS || 20)
const durationMs = Number(process.env.DURATION_S || 120) * 1000
const maxRps = Number(process.env.MAX_RPS || 4)
const scenario = process.argv[2] || "storefront"

const stats = new Map()
let sent = 0, consecutiveBad = 0, stopped = false, nextSlot = Date.now()
const started = Date.now()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** One request, spaced so the whole test never goes over MAX_RPS. */
async function hit(name, path, headers = {}) {
  const wait = Math.max(0, (nextSlot += 1000 / maxRps) - 1000 / maxRps - Date.now())
  nextSlot = Math.max(nextSlot, Date.now())
  if (wait) await sleep(wait)
  if (stopped) return null
  const t0 = performance.now()
  let status = 0, body = null
  try {
    const res = await fetch(base + path, { headers })
    status = res.status
    body = status === 200 ? await res.json().catch(() => null) : (await res.arrayBuffer(), null)
  } catch { status = 0 }
  const ms = performance.now() - t0
  const s = stats.get(name) ?? { ms: [], ok: 0, bad: 0, codes: {} }
  s.ms.push(ms); status === 200 ? s.ok++ : s.bad++; s.codes[status] = (s.codes[status] || 0) + 1
  stats.set(name, s); sent++
  consecutiveBad = status === 200 ? 0 : consecutiveBad + 1
  if (consecutiveBad >= 5) { stopped = true; console.log("STOPPED: 5 failures in a row (last status " + status + ")") }
  return body
}

const storefront = async (ctx) => {
  await hit("/api/store/categories", "/api/store/categories")
  await hit("/api/store/brands", "/api/store/brands")
  await hit("/api/store/banners", "/api/store/banners")
  await hit("/api/store/products", "/api/store/products?pageSize=20")
  await hit("/api/store/products (sorted)", "/api/store/products?pageSize=20&sort=NameDescending")
  await hit("/api/store/products/filters", "/api/store/products/filters")
  if (ctx.ids.length) await hit("/api/store/products/{id}", `/api/store/products/${ctx.ids[Math.floor(Math.random() * ctx.ids.length)]}`)
  await hit("/api/store/offers", "/api/store/offers")
}
const admin = async (ctx) => {
  const h = { Authorization: `Bearer ${ctx.token}` }
  for (const p of ["/api/overview", "/api/partners/clients?pageSize=20", "/api/ordering/orders?pageSize=20", "/api/billing/payments?pageSize=20", "/api/notifications?pageSize=20", "/api/auth/me", "/api/system/health"])
    await hit(p.split("?")[0], p, h)
}

const ctx = { ids: [], token: "" }
if (scenario === "storefront") ctx.ids = ((await hit("setup: product list", "/api/store/products?pageSize=50"))?.items || []).map((p) => p.id)
else {
  const res = await fetch(base + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }) })
  if (res.status !== 200) { console.log("Admin sign-in failed: HTTP " + res.status); process.exit(2) }
  ctx.token = (await res.json()).accessToken
}
const run = scenario === "storefront" ? storefront : admin
await Promise.all(Array.from({ length: users }, async (_, i) => {
  await sleep(i * 300)
  while (!stopped && Date.now() - started < durationMs) { await run(ctx); await sleep(500 + Math.random() * 1500) }
}))

const q = (a, p) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))]
const secs = (Date.now() - started) / 1000
const rows = [...stats.entries()].map(([name, s]) => ({ name, requests: s.ms.length, failed: s.bad, p50: Math.round(q(s.ms, .5)), p95: Math.round(q(s.ms, .95)), p99: Math.round(q(s.ms, .99)), max: Math.round(Math.max(...s.ms)), codes: s.codes }))
const all = [...stats.values()].flatMap((s) => s.ms), failed = [...stats.values()].reduce((n, s) => n + s.bad, 0)
const total = { scenario, users, seconds: Math.round(secs), requests: sent, failed, failRatePct: +(100 * failed / Math.max(1, sent)).toFixed(2), rps: +(sent / secs).toFixed(2), p50: Math.round(q(all, .5)), p95: Math.round(q(all, .95)), p99: Math.round(q(all, .99)), max: Math.round(Math.max(...all)) }
console.log(JSON.stringify({ total, rows }, null, 1))
process.exit(failed / Math.max(1, sent) < 0.01 && total.p95 < Number(process.env.P95_MS || 800) ? 0 : 1)
