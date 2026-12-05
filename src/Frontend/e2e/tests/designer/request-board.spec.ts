import { expect, test, type APIRequestContext, type Page } from "@playwright/test"
import { accounts, apiAs, openAccountMenu, serverLog, serverLogPath, signIn, samplePassword, tinyPng, unexpectedServerErrors } from "../../support/qa"

// One designer's session, in order: sign-in, the work desk, then a request the admin
// assigned is worked from start to return in the browser, and the API confirms each step.
test.describe.configure({ mode: "serial" })

let page: Page
let admin: APIRequestContext
let requestId = ""
let code = ""
const title = `E2E feature wall ${Date.now()}`
const signInHeading = () => page.getByRole("heading", { name: "Sign in" })
const board = () => page.getByRole("region", { name: `Request ${code}` })
const asAdmin = async () => (await (await admin.get(`/api/engagement/design-requests/${requestId}`)).json()) as {
  status: string; isReadyToReturn: boolean; hasResultImage: boolean; startedAtUtc: string | null
}

test.beforeAll(async ({ browser }) => {
  // The admin raises a request for a walk-in customer and assigns it to the sample designer.
  admin = await apiAs(accounts.admin)
  const designers = (await (await admin.get(`/api/access/designers?search=${encodeURIComponent(accounts.designer)}`)).json()) as { items: { id: string }[] }
  const designerId = designers.items[0]?.id
  expect(designerId, "the sample designer exists").toBeTruthy()
  const created = await admin.post("/api/engagement/design-requests", {
    data: { title, brief: "Warm oak slats behind the TV.", customerName: "E2E Walk-in", customerMobile: null, packageId: null, referenceImageUploadKey: null, customerUserId: null },
  })
  expect(created.status()).toBe(201)
  ;({ id: requestId, code } = (await created.json()) as { id: string; code: string })
  expect((await admin.put(`/api/engagement/design-requests/${requestId}/designer`, { data: { designerId } })).status()).toBe(200)
  page = await browser.newPage()
})

test.afterAll(async () => {
  await page.close()
  await admin.dispose()
})

test.afterEach(async ({}, testInfo) => {
  await testInfo.attach("screen", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" })
})

test("DSG-UI-001 A signed-out visitor sees the designer sign-in", async () => {
  await page.goto("./")

  await expect(signInHeading()).toBeVisible()
  await expect(page.getByText("Dekovino Designer")).toBeVisible()
})

test("DSG-UI-002 The designer signs in and the work desk shows the API's live counts", async () => {
  const overview = page.waitForResponse(r => r.url().endsWith("/api/designer/overview"))

  await signIn(page, accounts.designer, samplePassword)

  const data = (await (await overview).json()) as { metrics: { key: string; value: number }[] }
  await expect(page.getByRole("heading", { name: "Your design desk" })).toBeVisible()
  for (const metric of data.metrics) {
    await expect(page.locator(`[data-metric="${metric.key}"] strong`)).toHaveText(String(metric.value))
  }
  await expect(page.getByText("Assigned requests")).toBeVisible()
})

test("DSG-UI-003 The request the admin assigned is on the request board", async () => {
  await page.getByRole("button", { name: "Open request board" }).click()
  await expect(page.getByRole("heading", { name: "Request board" })).toBeVisible()
  await page.getByRole("complementary", { name: "Design requests" }).getByRole("button", { name: new RegExp(title) }).click()

  await expect(board()).toBeVisible()
  await expect(board().getByText("Assigned", { exact: true })).toBeVisible()
  await expect(board().getByText("E2E Walk-in")).toBeVisible()
})

test("DSG-UI-004 Start design moves it to In progress", async () => {
  await board().getByRole("button", { name: "Start design" }).click()

  await expect(page.getByText(`${code} is in progress.`)).toBeVisible()
  await expect(board().getByText("In progress", { exact: true })).toBeVisible()
  expect((await asAdmin()).status).toBe("InProgress")
})

test("DSG-UI-005 Nudge end user records a reminder", async () => {
  await board().getByRole("button", { name: "Nudge end user" }).click()

  await expect(page.getByText(`E2E Walk-in was reminded about ${code}.`)).toBeVisible()
})

test("DSG-UI-006 Return is only possible after the final image is attached", async () => {
  await expect(board().getByRole("button", { name: "Return to customer" })).toBeDisabled()

  const attached = page.waitForResponse(r => r.url().endsWith(`/api/designer/design-requests/${requestId}/result`))
  await board().getByLabel("Final image").setInputFiles({ name: "final-design.png", mimeType: "image/png", buffer: tinyPng })

  expect((await attached).status()).toBe(200)
  await expect(board().getByText("Ready to return", { exact: true })).toBeVisible()
  await expect(board().getByRole("link", { name: "Open the attached image" })).toBeVisible()
  const saved = await asAdmin()
  expect(saved.isReadyToReturn).toBe(true)
  expect(saved.hasResultImage).toBe(true)
})

test("DSG-UI-007 Return to customer completes the request", async () => {
  await board().getByRole("button", { name: "Return to customer" }).click()

  await expect(page.getByText(`${code} was returned to E2E Walk-in.`)).toBeVisible()
  await expect(board().getByText("Completed", { exact: true })).toBeVisible()
  expect((await asAdmin()).status).toBe("Delivered")
})

test("DSG-UI-008 The assignment is in the designer's notifications and opens the request", async () => {
  await page.getByRole("button", { name: /^Notifications, \d+ unread$/ }).click()

  const item = page.getByRole("listitem").filter({ hasText: code }).first()
  await expect(item).toBeVisible()
  await item.getByRole("button", { name: "Open request" }).click()
  await expect(board()).toBeVisible()
})

test("DSG-UI-009 A reload keeps the designer signed in", async () => {
  await page.reload()

  await expect(board()).toBeVisible()
})

test("DSG-UI-010 Signing out ends the session; an admin account can't use the designer app", async () => {
  await openAccountMenu(page)
  await page.getByRole("button", { name: "Sign out" }).click()
  await expect(signInHeading()).toBeVisible()

  await signIn(page, accounts.admin, samplePassword)
  await expect(page.getByRole("heading", { name: "This account can't use this app" })).toBeVisible()
  await page.getByRole("button", { name: "Sign out" }).click()
  await expect(signInHeading()).toBeVisible()
})

test("DSG-UI-011 The API logged no unexpected errors during the run", async () => {
  test.skip(!serverLogPath, "E2E_API_LOG is not set, so the API log can't be read.")
  expect(serverLog()).not.toBe("")
  expect(unexpectedServerErrors()).toEqual([])
})
