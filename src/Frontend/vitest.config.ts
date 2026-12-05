import { existsSync, readdirSync } from "node:fs"
import { resolve } from "node:path"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

// One test run for every package and app (pnpm test). Each app gets its own project so its
// "@/..." imports resolve to its own src folder. Reports go to artifacts/frontend-tests.
const root = import.meta.dirname
const reports = resolve(root, "../../artifacts/frontend-tests")
const apps = readdirSync(resolve(root, "apps")).filter(app => existsSync(resolve(root, "apps", app, "src", "main.tsx")))

const shared = {
  environment: "jsdom",
  setupFiles: [resolve(root, "packages/testing/src/setup.ts")],
  css: false,
  clearMocks: true,
} as const

export default defineConfig({
  test: {
    projects: [
      { plugins: [react()], test: { ...shared, name: "packages", root, include: ["packages/*/src/**/*.test.{ts,tsx}"] } },
      ...apps.map(app => ({
        plugins: [react()],
        resolve: { alias: { "@": resolve(root, "apps", app, "src") } },
        test: { ...shared, name: app, root, include: [`apps/${app}/src/**/*.test.{ts,tsx}`] },
      })),
    ],
    // index.html is one self-contained file: it opens from disk or straight from the CI artifact.
    reporters: ["default", "junit", ["html", { singleFile: true, outputDir: reports }]],
    // Console output only for failing tests, so the run stays readable.
    silent: "passed-only",
    outputFile: { junit: resolve(reports, "junit.xml") },
    coverage: {
      provider: "v8",
      reportsDirectory: resolve(reports, "coverage"),
      reporter: ["text-summary", "html"],
      include: ["packages/{api-client,auth,app-shell,admin-console}/src/**", "apps/*/src/**"],
      exclude: ["**/*.test.*", "**/testing.tsx", "**/components/ui/**"],
    },
  },
})
