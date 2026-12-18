import { expect, test, type Page } from "@playwright/test"
import { accounts, openAccountMenu, probeMarker, samplePassword, serverLog, serverLogErrors, serverLogPath, signIn, unexpectedServerErrors } from "../../support/qa"

// One QA session through the admin app, in order: signed out, sign-in, the live overview,
// reload, failures, browser errors reaching the server, sign-out and a non-admin account.
// Each step is a test case in the report, with a screenshot.
test.describe.configure({ mode: "serial" })

let page: Page
const signInHeading = () => page.getByRole("heading", { name: "Sign in" })
const overviewHeading = () => page.getByRole("heading", { name: "Overview" })

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage()
})

test.afterAll(async () => {
  await page.close()
})

test.afterEach(async ({}, testInfo) => {
  await testInfo.attach("screen", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" })
})

test("ADM-UI-001 A signed-out visitor sees the sign-in page, not the workspace", async () => {
  await page.goto("./")

  await expect(signInHeading()).toBeVisible()
  await expect(page.getByText("Dekovino Admin")).toBeVisible()
  await expect(page.getByText("DEKOVINO / ADMIN")).toHaveCount(0)
})

test("ADM-UI-002 A wrong password is refused without saying whether the account exists", async () => {
  await signIn(page, accounts.admin, "Not-The-Password-1")

  await expect(page.getByRole("alert")).toHaveText("The email or password is incorrect.")
  await expect(signInHeading()).toBeVisible()
})

test("ADM-UI-003 The Super Admin signs in and the overview shows the API's live numbers", async () => {
  const overview = page.waitForResponse(r => r.url().endsWith("/api/overview") && r.request().method() === "GET")
  const me = page.waitForResponse(r => r.url().endsWith("/api/auth/me"))

  await signIn(page, accounts.admin, samplePassword)

  const user = (await (await me).json()) as { fullName: string | null; email: string }
  const data = (await (await overview).json()) as { metrics: { key: string; label: string; value: number }[] }
  await expect(overviewHeading()).toBeVisible()
  expect(data.metrics.length).toBeGreaterThan(0)
  for (const metric of data.metrics) {
    const card = page.locator(`[data-metric="${metric.key}"]`)
    await expect(card).toContainText(metric.label)
    await expect(card.locator(".metric-value")).toHaveText(String(metric.value).padStart(2, "0"))
  }

  await openAccountMenu(page)
  await expect(page.locator(".account-menu-identity")).toContainText(user.fullName || user.email)
  await expect(page.getByText("About this preview")).toHaveCount(0)
  await page.keyboard.press("Escape")
})

test("ADM-UI-004 A page reload keeps the user signed in (one token refresh)", async () => {
  const refreshes: string[] = []
  page.on("request", r => {
    if (r.url().endsWith("/api/auth/refresh")) refreshes.push(r.url())
  })

  await page.reload()

  await expect(overviewHeading()).toBeVisible()
  await expect(page.locator("[data-metric]").first()).toBeVisible()
  expect(refreshes).toHaveLength(1)
})

test("ADM-UI-005 Overview links open the matching screen", async () => {
  const link = page.getByRole("button", { name: /^View details: / }).first()
  await link.click()

  await expect(page).not.toHaveURL(/#overview$/)
  await page.getByRole("button", { name: "Overview", exact: true }).click()
  await expect(overviewHeading()).toBeVisible()
})

test("ADM-UI-050 A new screen opens at the top of the page, not where the last one was scrolled to", async () => {
  await page.getByRole("button", { name: "System health", exact: true }).click()
  await expect(page.getByRole("heading", { name: "System health" }).first()).toBeVisible()
  // Make sure there is something to scroll, scroll down, then open another screen.
  await page.evaluate(() => { document.body.style.minHeight = "4000px"; window.scrollTo({ top: 1500, behavior: "instant" }) })
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500)
  await page.getByRole("button", { name: "Overview", exact: true }).click()
  await expect(overviewHeading()).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  await page.evaluate(() => { document.body.style.minHeight = "" })
})

test("ADM-UI-006 A server failure shows a plain message with a reference, and Try again recovers", async () => {
  await page.route("**/api/overview", route =>
    route.fulfill({
      status: 500,
      contentType: "application/problem+json",
      body: JSON.stringify({ status: 500, title: "Internal Server Error", errorCode: "internal_error", traceId: `${probeMarker}-trace` }),
    }),
  )
  await page.getByRole("button", { name: "Notifications", exact: false }).first().click()
  await page.getByRole("button", { name: "Overview", exact: true }).click()

  const alert = page.getByRole("alert").filter({ hasText: "Something went wrong on our side" })
  await expect(alert).toBeVisible()
  await expect(alert).toContainText(`Reference: ${probeMarker}-trace`)

  await page.unroute("**/api/overview")
  await alert.getByRole("button", { name: "Try again" }).click()
  await expect(page.locator("[data-metric]").first()).toBeVisible()
})

test("ADM-UI-007 An error in the browser reaches the server log, with the app and the stack", async () => {
  const marker = `${probeMarker}-${Date.now()}`
  const relayed = page.waitForResponse(r => r.url().endsWith("/api/client-logs") && (r.request().postData() ?? "").includes(marker))

  await page.evaluate(message => {
    setTimeout(() => {
      throw new Error(message)
    })
  }, marker)

  const response = await relayed
  expect(response.status()).toBe(202)
  const sent = JSON.parse(response.request().postData() ?? "{}") as { level: string; context: { app: string; details: string } }
  expect(sent.level).toBe("error")
  expect(sent.context.app).toBe("super-admin")
  expect(sent.context.details).toContain(`Error: ${marker}`)
  // Signed in, so the server logs it as an error (anonymous callers are capped at warning).
  expect(response.request().headers()["authorization"]).toMatch(/^Bearer /)

  test.skip(!serverLogPath, "E2E_API_LOG is not set, so the API log can't be read.")
  await expect.poll(() => serverLogErrors().some(entry => entry.includes(marker) && entry.includes("App=super-admin"))).toBe(true)
})

test("ADM-UI-008 Signing out ends the session, also after a reload", async () => {
  const logout = page.waitForResponse(r => r.url().endsWith("/api/auth/logout"))

  await openAccountMenu(page)
  await page.getByRole("button", { name: "Sign out" }).click()

  expect((await logout).status()).toBe(204)
  await expect(signInHeading()).toBeVisible()
  await page.reload()
  await expect(signInHeading()).toBeVisible()
})

test("ADM-UI-020 After signing in the admin starts at Overview, not on the page they were last on", async () => {
  await page.evaluate(() => { location.hash = "system" })
  await signIn(page, accounts.admin, samplePassword)

  await expect(overviewHeading()).toBeVisible()
  expect(await page.evaluate(() => location.hash)).toBe("#overview")

  await openAccountMenu(page)
  await page.getByRole("button", { name: "Sign out" }).click()
  await expect(signInHeading()).toBeVisible()
})

test("ADM-UI-009 A client account is turned away from the admin app", async () => {
  await signIn(page, accounts.client, samplePassword)

  // The sign-in worked but the account is for another app: the form stays, with a message (no 403 page).
  await expect(page.getByRole("alert")).toContainText("can't open")
  await expect(signInHeading()).toBeVisible()
})

test("ADM-UI-010 The API logged no unexpected errors during the run", async () => {
  test.skip(!serverLogPath, "E2E_API_LOG is not set, so the API log can't be read.")
  expect(serverLog()).not.toBe("")

  expect(unexpectedServerErrors()).toEqual([])
})
