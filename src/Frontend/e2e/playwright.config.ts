import { resolve } from "node:path"
import { defineConfig, devices } from "@playwright/test"

// The admin app's production build served by `vite preview` (port 5173 + 1000), which
// forwards /api to the running API. Start the API first (scripts/local-check.ps1 does).
const apiUrl = process.env.E2E_API_URL ?? "http://localhost:5080"
const adminUrl = "http://localhost:6173"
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
    baseURL: adminUrl,
    screenshot: "on",
    trace: "retain-on-failure",
    video: "retain-on-failure",
  },
  projects: [{ name: "super-admin", testMatch: "admin/**/*.spec.ts", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "pnpm --filter dekovino-super-admin-web build && pnpm --filter dekovino-super-admin-web preview",
    url: adminUrl,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    env: { VITE_API_PROXY_TARGET: apiUrl, VITE_RELEASE: "e2e" },
  },
})
