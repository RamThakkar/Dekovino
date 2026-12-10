import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { expect, request, type APIRequestContext, type Page } from "@playwright/test"

// Accounts and the sample password come from the API tests' settings (tests/Api/config.json),
// so both suites use the same Development sample data and nothing is written twice.
const repo = resolve(import.meta.dirname, "../../../..")
const qa = JSON.parse(readFileSync(resolve(repo, "tests/Api/config.json"), "utf8")) as {
  accounts: Record<string, { email?: string; mobile?: string }>
  samplePassword: string
}

export const accounts = {
  admin: qa.accounts.admin?.email ?? "",
  client: qa.accounts.alpha?.email ?? "",
  designer: qa.accounts.meera?.email ?? "",
  /** The sample dealer signs in with its mobile number. */
  dealerMobile: qa.accounts.dealer?.mobile ?? "",
}

/** The API itself (not through the app), for setting up records and checking what a screen saved. */
export const apiUrl = process.env.E2E_API_URL ?? "http://localhost:5080"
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
// The admin app's shared sign-in card, and the client and designer apps' own designed screens.
const identifierLabels = /^(Email|Company email|Work email)$/
const signInButtons = /^(Sign in|Open designer workspace)$/

export async function signIn(page: Page, email: string, password: string, identifierLabel: string | RegExp = identifierLabels): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.getByLabel(identifierLabel).fill(email)
    await page.getByLabel("Password", { exact: true }).fill(password)
    const answer = page.waitForResponse(r => r.url().endsWith("/api/auth/login"))
    await page.getByRole("button", { name: signInButtons }).click()
    if ((await answer).status() !== 429) {
      return
    }
    await expect(page.getByRole("alert")).toContainText("Too many attempts")
    await page.waitForTimeout(61_000)
  }
}

/** Error entries the run didn't cause on purpose. */
export function unexpectedServerErrors(): string[] {
  return serverLogErrors().filter(entry => !entry.includes(probeMarker))
}

/**
 * Signs in to the API directly and returns a request context that sends the token. Waits
 * out the sign-in rate limit (10 a minute per address) when an earlier suite used it up.
 */
/** The API as a guest (no sign-in), like a storefront visitor. */
export const guestApi = (): Promise<APIRequestContext> => request.newContext({ baseURL: apiUrl })

export async function apiAs(email: string, password: string = samplePassword, by: "email" | "mobile" = "email"): Promise<APIRequestContext> {
  const anonymous = await request.newContext({ baseURL: apiUrl })
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const response = await anonymous.post("/api/auth/login", { data: by === "mobile" ? { mobile: email, password } : { email, password } })
      if (response.status() === 429) {
        await new Promise(done => setTimeout(done, (Number(response.headers()["retry-after"]) || 60) * 1000 + 1000))
        continue
      }
      expect(response.status(), `API sign-in as ${email}`).toBe(200)
      const { accessToken } = (await response.json()) as { accessToken: string }
      return await request.newContext({ baseURL: apiUrl, extraHTTPHeaders: { Authorization: `Bearer ${accessToken}` } })
    }
    throw new Error(`API sign-in as ${email} stayed rate limited.`)
  } finally {
    await anonymous.dispose()
  }
}

/** A real 1×1 PNG (the API checks the file's signature, not only its name). */
export const tinyPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
)

export async function openAccountMenu(page: Page): Promise<void> {
  await page.getByLabel("Account menu").click()
}

/**
 * Waits out the API's sign-in window (sign-in and token refresh share 10 a minute per
 * address). A suite that signs in several times calls it at the end, so the next suite's
 * sign-in and reload refresh aren't refused with 429.
 */
export async function waitForAuthWindow(): Promise<void> {
  await new Promise(done => setTimeout(done, 61_000))
}
