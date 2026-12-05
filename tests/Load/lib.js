// Shared settings for the k6 load tests (run them with tests/Load/run-load-test.ps1).
import http from "k6/http"
import { check } from "k6"

export const baseUrl = (__ENV.BASE_URL || "https://localhost").replace(/\/+$/, "")
export const users = Number(__ENV.USERS || 50)
export const duration = __ENV.DURATION || "2m"

/** Ramp up to the given users, hold, ramp down. */
export function stages() {
  return [
    { duration: "30s", target: users },
    { duration, target: users },
    { duration: "15s", target: 0 },
  ]
}

/** Pass/fail targets for a normal (capacity) run. P95_MS overrides the response-time target. */
export const thresholds = {
  http_req_failed: ["rate<0.01"],
  http_req_duration: [`p(95)<${Number(__ENV.P95_MS || 800)}`],
  checks: ["rate>0.99"],
}

/** GET a JSON endpoint and check it answered 200. */
export function getJson(path, params = {}) {
  const name = params.name || path.split("?")[0]
  const response = http.get(`${baseUrl}${path}`, Object.assign({}, params, { tags: { name } }))
  check(response, { [`${name} answered 200`]: (r) => r.status === 200 })
  return response
}

export function json(response) {
  try {
    return response.json()
  } catch (e) {
    return null
  }
}
