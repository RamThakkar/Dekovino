// Staff using the admin app: overview, clients, dealers, orders, payments. Signs in once
// (setup) and shares the token, so it runs up to about 14 minutes (the token lasts 15).
import http from "k6/http"
import { check, fail, sleep } from "k6"
import { baseUrl, getJson, json, stages, thresholds } from "./lib.js"

export const options = { scenarios: { staff: { executor: "ramping-vus", stages: stages() } }, thresholds }

export function setup() {
  const response = http.post(
    `${baseUrl}/api/auth/login`,
    JSON.stringify({ email: __ENV.ADMIN_EMAIL || "admin@dekovino.local", password: __ENV.ADMIN_PASSWORD }),
    { headers: { "Content-Type": "application/json" } },
  )
  if (!check(response, { "admin signed in": (r) => r.status === 200 })) {
    fail(`Sign-in failed (HTTP ${response.status}). Pass -AdminPassword, or run as administrator so the runner can read it.`)
  }
  return { headers: { Authorization: `Bearer ${json(response).accessToken}` } }
}

export default function (data) {
  const params = (name) => ({ headers: data.headers, name })
  getJson("/api/overview", params("/api/overview"))
  sleep(1)
  getJson("/api/partners/clients?pageSize=20", params("/api/partners/clients"))
  getJson("/api/ordering/orders?pageSize=20", params("/api/ordering/orders"))
  sleep(1)
  getJson("/api/billing/payments?pageSize=20", params("/api/billing/payments"))
  getJson("/api/notifications?pageSize=20", params("/api/notifications"))
  getJson("/api/auth/me", params("/api/auth/me"))
  sleep(2)
}
