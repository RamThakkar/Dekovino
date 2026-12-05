import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { expect, type Page } from "@playwright/test"

// Accounts and the sample password come from the API tests' settings (tests/Api/config.json),
// so both suites use the same Development sample data and nothing is written twice.
const repo = resolve(import.meta.dirname, "../../../..")
const qa = JSON.parse(readFileSync(resolve(repo, "tests/Api/config.json"), "utf8")) as {
  accounts: Record<string, { email?: string }>
  samplePassword: string
}

export const accounts = {
  admin: qa.accounts.admin?.email ?? "",
  client: qa.accounts.alpha?.email ?? "",
}
export const samplePassword = qa.samplePassword

/** Everything the tests make the browser log on purpose carries this, so the log scan can skip it. */
export const probeMarker = "e2e-probe"

/** The API's log file (E2E_API_LOG), when the run can read it. */
export const serverLogPath = process.env.E2E_API_LOG ? resolve(process.env.E2E_API_LOG) : undefined

export function serverLog(): string {
  return serverLogPath && existsSync(serverLogPath) ? readFileSync(serverLogPath, "utf8") : ""
}

/** Error and critical entries in the API log: the `fail:`/`crit:` line and its indented message. */
export function serverLogErrors(): string[] {
  const lines = serverLog().split(/\r?\n/)
  const entries: string[] = []
  lines.forEach((line, index) => {
    if (/^\S*(fail|crit):/.test(line) || line.includes("Unhandled exception")) {
      const body = [line]
      for (let next = index + 1; next < lines.length && /^\s+/.test(lines[next] ?? ""); next++) {
        body.push(lines[next] ?? "")
      }
      entries.push(body.join("\n"))
    }
  })
  return entries
}

/**
 * Fills in and sends the sign-in form. The API allows a few sign-ins per minute per address;
 * when a run comes straight after the API tests it may be told to wait, so it waits once.
 */
export async function signIn(page: Page, email: string, password: string): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.getByLabel("Email").fill(email)
    await page.getByLabel("Password").fill(password)
    const answer = page.waitForResponse(r => r.url().endsWith("/api/auth/login"))
    await page.getByRole("button", { name: "Sign in" }).click()
    if ((await answer).status() !== 429) {
      return
    }
    await expect(page.getByRole("alert")).toContainText("Too many attempts")
    await page.waitForTimeout(61_000)
  }
}

export async function openAccountMenu(page: Page): Promise<void> {
  await page.getByLabel("Account menu").click()
}
