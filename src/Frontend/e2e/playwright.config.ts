import { resolve } from "node:path"
import { defineConfig, devices } from "@playwright/test"

// Each app's production build served by `vite preview` (its dev port + 1000), which forwards
// /api to the running API. Start the API first (scripts/local-check.ps1 does).
const apiUrl = process.env.E2E_API_URL ?? "http://localhost:5080"
const apps = [
  { name: "super-admin", pkg: "dekovino-super-admin-web", url: "http://localhost:6173", tests: "admin/**/*.spec.ts" },
  { name: "designer", pkg: "dekovino-designer-web", url: "http://localhost:6176", tests: "designer/**/*.spec.ts" },
  { name: "client", pkg: "dekovino-client-web", url: "http://localhost:6174", tests: "client/**/*.spec.ts" },
  { name: "dealer", pkg: "dekovino-dealer-web", url: "http://localhost:6175", tests: "dealer/**/*.spec.ts" },
  { name: "customer", pkg: "dekovino-end-user-web", url: "http://localhost:6177", tests: "customer/**/*.spec.ts" },
]
const reports = resolve(import.meta.dirname, "../../../artifacts/e2e")

export default defineConfig({
  testDir: "./tests",
  outputDir: resolve(reports, "results"),
  // The cases follow one QA session in order (sign in, use, sign out), so one worker.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [
    ["list"],
    ["html", { outputFolder: resolve(reports, "report"), open: "never" }],
    ["junit", { outputFile: resolve(reports, "junit.xml") }],
  ],
  use: {
    screenshot: "on",
    trace: "retain-on-failure",
    video: "retain-on-failure",
  },
  // With one worker the apps run one after the other (the API's sign-in limit is per address).
  projects: apps.map(app => ({ name: app.name, testMatch: app.tests, use: { ...devices["Desktop Chrome"], baseURL: app.url } })),
  webServer: apps.map(app => ({
    command: `pnpm --filter ${app.pkg} build && pnpm --filter ${app.pkg} preview`,
    url: app.url,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    env: { VITE_API_PROXY_TARGET: apiUrl, VITE_RELEASE: "e2e" },
  })),
})
