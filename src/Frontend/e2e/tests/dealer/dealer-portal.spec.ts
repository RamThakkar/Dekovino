import { expect, test, type APIRequestContext, type Page } from "@playwright/test"
import { accounts, apiAs, openAccountMenu, samplePassword, unexpectedServerErrors } from "../../support/qa"

// One dealer's session in the temporary Dealer web app, in order. Before it starts, the admin places a
// dealer-route order for the sample dealer through the API, so the run never depends on other suites.
test.describe.configure({ mode: "serial" })

let page: Page
let admin: APIRequestContext
let dealer: APIRequestContext | undefined
let mobile = ""
let brandName = ""
const newPassword = "E2eDealer!Pass2026"
const stamp = Date.now()
let order = { id: "", code: "" }
const detail = () => page.locator(".detail-card")
const orderState = async () => ((await (await dealer!.get(`/api/dealer/orders/${order.id}`)).json()) as { summary: { status: string; confirmedQuantity: number | null; deliveryDays: number | null } }).summary

test.beforeAll(async ({ browser }) => {
  admin = await apiAs(accounts.admin)
  const client = await apiAs(accounts.client)
  const company = (await (await client.get("/api/client/profile")).json()) as { id: string }
  await client.dispose()
  const products = (await (await admin.get(`/api/catalogue/clients/${company.id}/products?status=Published&pageSize=100`)).json()) as { items: { id: string; brand: { id: string } | null; finishes: string[] }[] }
  const product = products.items.find(item => item.brand)
  expect(product, "the sample company has a published product with a brand").toBeTruthy()

  // A new dealer for the run (a temporary password: the first sign-in asks for a new one), so the run never depends on other suites.
  mobile = `+9190${String(stamp).slice(-8)}`
  const created = await admin.post(`/api/partners/clients/${company.id}/dealers`, {
    data: { name: `E2E Dealer ${stamp}`, mobile, email: null, referenceCode: null, address: "1 E2E Street, Ahmedabad", gst: null, brandIds: [product!.brand!.id],
      servicePincodes: ["380015"], onboardedOn: new Date().toISOString().slice(0, 10), accessValidTill: new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10), password: samplePassword, idProofUploadKey: null },
  })
  expect(created.status(), await created.text()).toBe(201)
  const dealerId = ((await created.json()) as { id: string }).id
  brandName = (await ((await admin.get(`/api/partners/dealers/${dealerId}`)).json()) as { brands: { name: string }[] }).brands[0]!.name

  const placed = await admin.post("/api/ordering/orders", {
    data: { clientId: company.id, route: "Dealer", dealerId, productId: product!.id, quantity: 8, customerName: `E2E Dealer Buyer ${stamp}`, customerMobile: null,
      deliveryAddress: "2 E2E Street, Ahmedabad", deliveryPincode: "380015", total: null, customerUserId: null, finish: product!.finishes[0] ?? null },
  })
  expect(placed.status(), await placed.text()).toBe(201)
  const summary = ((await placed.json()) as { summary: { id: string; code: string } }).summary
  order = { id: summary.id, code: summary.code }
  page = await browser.newPage()
})

test.afterAll(async () => {
  await page.close()
  await admin.dispose()
  await dealer?.dispose()
})

test.afterEach(async ({}, testInfo) => {
  await testInfo.attach("screen", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" })
})

test("DLR-UI-001 A signed-out visitor sees the dealer sign-in", async () => {
  await page.goto("./")
  await expect(page.getByRole("heading", { name: "Sign in to the Dealer workspace" })).toBeVisible()
  await expect(page.getByLabel("Login ID (Mobile No.)")).toBeVisible()
  await expect(page.getByRole("button", { name: "Sign in securely" })).toBeVisible()
})

test("DLR-UI-002 The first sign-in asks for a new password, then the dealer activates the brand and sees the overview", async () => {
  await page.getByLabel("Login ID (Mobile No.)").fill(mobile)
  await page.getByLabel("Password", { exact: true }).fill(samplePassword)
  await page.getByRole("button", { name: "Sign in securely" }).click()
  await expect(page.getByRole("heading", { name: "Set a new password" })).toBeVisible()
  await page.getByLabel("Current password").fill(samplePassword)
  await page.getByLabel("New password", { exact: true }).fill(newPassword)
  await page.getByLabel("Confirm the new password").fill(newPassword)
  await page.getByRole("button", { name: "Save password" }).click()

  await expect(page.getByRole("heading", { name: /^Good (morning|afternoon|evening)/ })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Ready for orders" })).toBeVisible()
  for (const name of ["Overview", "Buy order requests", "Pending fulfilment", "Completed orders", "Access & brands"]) {
    await expect(page.getByRole("complementary", { name: "Dealer workspace navigation" }).getByRole("button", { name })).toBeVisible()
  }
  dealer = await apiAs(mobile, newPassword, "mobile")

  // Only orders of active brands reach the dealer: switch the brand on.
  await page.getByRole("complementary", { name: "Dealer workspace navigation" }).getByRole("button", { name: "Access & brands" }).click()
  const toggle = page.getByRole("switch", { name: `${brandName} active` })
  await expect(toggle).toHaveAttribute("aria-checked", "false")
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-checked", "true")
  await page.getByRole("complementary", { name: "Dealer workspace navigation" }).getByRole("button", { name: "Overview" }).click()
  await expect(page.getByRole("heading", { name: "An order needs your response" })).toBeVisible()
})

test("DLR-UI-003 A buy order request is confirmed with quantity and delivery days", async () => {
  await page.getByRole("complementary", { name: "Dealer workspace navigation" }).getByRole("button", { name: "Buy order requests" }).click()
  await page.getByRole("button", { name: new RegExp(order.code) }).click()
  await expect(detail()).toContainText("Requested quantity")

  await page.getByLabel("Expected delivery days").fill("31")
  await page.getByLabel("Available quantity").fill("8")
  await page.getByLabel("Total price (₹)").fill("12000")
  await page.getByRole("button", { name: "Confirm availability" }).click()
  await expect(page.getByRole("alert")).toContainText("from 1 to 30 days")

  await page.getByLabel("Expected delivery days").fill("4")
  await page.getByRole("button", { name: "Confirm availability" }).click()
  await expect(page.getByText(`${order.code} confirmed.`)).toBeVisible()
  expect(await orderState()).toMatchObject({ status: "Confirmed", confirmedQuantity: 8, deliveryDays: 4 })
})

test("DLR-UI-004 After payment the dealer sees the order under Pending fulfilment and delivers it today", async () => {
  expect((await admin.post(`/api/ordering/orders/${order.id}/status`, { data: { status: "PaymentDone", note: "E2E payment" } })).status()).toBe(200)
  await page.getByRole("complementary", { name: "Dealer workspace navigation" }).getByRole("button", { name: "Pending fulfilment" }).click()
  await page.getByRole("button", { name: new RegExp(order.code) }).click()
  await expect(detail()).toContainText("Mobile")
  await page.getByRole("button", { name: "Order will be delivered today" }).click()
  await expect(page.getByText(`${order.code} will be delivered today.`)).toBeVisible()
  expect((await orderState()).status).toBe("OutForDelivery")
})

test("DLR-UI-005 Access & brands lists the dealer's brands, and a brand can be switched off and on", async () => {
  await page.getByRole("complementary", { name: "Dealer workspace navigation" }).getByRole("button", { name: "Access & brands" }).click()
  await expect(page.getByRole("heading", { name: "Brand activation" })).toBeVisible()
  const toggles = page.getByRole("switch")
  await expect(toggles.first()).toBeVisible()
  const first = toggles.first()
  await expect(first).toHaveAttribute("aria-checked", "true")
  await first.click()
  await expect(first).toHaveAttribute("aria-checked", "false")
  await first.click()
  await expect(first).toHaveAttribute("aria-checked", "true")
})

test("DLR-UI-006 The dealer signs out", async () => {
  await openAccountMenu(page)
  await page.getByRole("button", { name: "Sign out" }).click()
  await expect(page.getByRole("heading", { name: "Sign in to the Dealer workspace" })).toBeVisible()
})

test("DLR-UI-007 The session left no unexpected errors in the API log", async () => {
  expect(unexpectedServerErrors()).toEqual([])
})
