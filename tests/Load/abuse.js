// Abuse check: one address floods the API and tries many passwords. Passes when the API
// refuses the excess with 429 (and says when to retry) and still answers quickly, so one
// caller can't take the service down. Run it WITHOUT -LoadTestMode on the server.
import http from "k6/http"
import { check } from "k6"
import { Counter } from "k6/metrics"
import { baseUrl } from "./lib.js"

const limited = new Counter("rate_limited")
http.setResponseCallback(http.expectedStatuses(200, 401, 429))

export const options = {
  scenarios: {
    // 20 requests a second from one address: four times the 300 a minute allowed.
    flood: { executor: "constant-arrival-rate", rate: 20, timeUnit: "1s", duration: "1m", preAllocatedVUs: 20, exec: "flood" },
    // Password guessing: 30 wrong sign-ins; 10 a minute are allowed per address.
    guessing: { executor: "shared-iterations", vus: 1, iterations: 30, exec: "guess", startTime: "5s" },
  },
  thresholds: {
    rate_limited: ["count>0"],
    "http_req_duration{scenario:flood}": ["p(95)<500"],
    checks: ["rate>0.99"],
  },
}

export function flood() {
  const r = http.get(`${baseUrl}/api/store/products?pageSize=20`, { tags: { name: "flood /api/store/products" } })
  if (r.status === 429) limited.add(1)
  check(r, {
    "answered 200 or 429": (x) => x.status === 200 || x.status === 429,
    "a 429 says when to retry": (x) => x.status !== 429 || Number(x.headers["Retry-After"]) > 0,
  })
}

export function guess() {
  const r = http.post(`${baseUrl}/api/auth/login`, JSON.stringify({ email: "nobody@example.com", password: "Wrong!Password123" }), {
    headers: { "Content-Type": "application/json" },
    tags: { name: "guess /api/auth/login" },
  })
  if (r.status === 429) limited.add(1)
  check(r, { "refused (401 or 429)": (x) => x.status === 401 || x.status === 429 })
}
