import { expect, test, type APIRequestContext, type Page } from "@playwright/test"
import { accounts, apiAs, samplePassword, signIn, tinyPng, unexpectedServerErrors, waitForAuthWindow } from "../../support/qa"

// One QA session through the dealer app on the real API. The admin first places a dealer
// order for the sample dealer (Shree Laminates) through the API; the dealer then signs in with
// its mobile number and takes the order from request to delivered on screen. Every step is
// checked through the API.
test.describe.configure({ mode: "serial" })

const run = Date.now().toString().slice(-8)
type Brand = { id: string; code: string; name: string }
type Profile = { id: string; clientId: string; name: string; brands: Brand[]; activeBrandIds: string[]; servicePincodes: string[] }

let page: Page
let admin: APIRequestContext
let dealerApi: APIRequestContext
let profile: Profile
let brand: Brand
let orderId = ""
let orderCode = ""

const order = async () => (await (await admin.get(`/api/ordering/orders/${orderId}`)).json()) as { summary: { status: string; total: number | null; confirmedQuantity: number | null; deliveryDays: number | null }; challanUrl: string | null }

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage()
  admin = await apiAs(accounts.admin)
  dealerApi = await apiAs(accounts.dealerMobile, samplePassword, "mobile")
  profile = (await (await dealerApi.get("/api/dealer/profile")).json()) as Profile
  // An assigned brand that has a product, and a pincode the dealer serves.
  for (const candidate of profile.brands) {
    const products = (await (await admin.get(`/api/catalogue/clients/${profile.clientId}/products?brandId=${candidate.id}&pageSize=1`)).json()) as { items: { id: string }[] }
    if (!products.items[0]) continue
    brand = candidate
    const placed = await admin.post("/api/ordering/orders", { data: {
      clientId: profile.clientId, route: "Dealer", dealerId: profile.id, productId: products.items[0].id, quantity: 6,
      customerName: `QA Customer ${run}`, customerMobile: "+919900000077", deliveryAddress: `QA address ${run}`, deliveryPincode: profile.servicePincodes[0],
      total: null, customerUserId: null, finish: null,
    } })
    expect(placed.status(), await placed.text()).toBe(201)
    const created = (await placed.json()) as { summary: { id: string; code: string } }
    orderId = created.summary.id
    orderCode = created.summary.code
    break
  }
  expect(orderId, "a dealer brand with a product").not.toBe("")
})

test.afterAll(async () => {
  test.setTimeout(180_000)
  await admin.dispose()
  await dealerApi.dispose()
  await page.close()
  await waitForAuthWindow()
})

test.afterEach(async ({}, testInfo) => {
  await testInfo.attach("screen", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" })
})

test("DLR-UI-001 A signed-out visitor sees the dealer sign-in, by mobile number", async () => {
  await page.goto("./")
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible()
  await expect(page.getByLabel("Mobile number")).toBeVisible()
})

test("DLR-UI-002 The dealer signs in with its mobile number and has the order's brand active", async () => {
  await signIn(page, accounts.dealerMobile, samplePassword, "Mobile number")
  const gate = page.getByRole("heading", { name: "Activate your brands." })
  const workspace = page.getByRole("heading", { name: new RegExp(`${profile.name}\\.`) })
  await expect(gate.or(workspace)).toBeVisible()
  if (!profile.activeBrandIds.includes(brand.id)) {
    if (!(await gate.isVisible())) await page.evaluate(() => { location.hash = "access" })
    await page.getByRole("switch", { name: `Activate ${brand.name}` }).click()
    await expect(page.getByText(`${brand.name} is active: its orders now reach you.`)).toBeVisible()
    await page.evaluate(() => { location.hash = "overview" })
  }
  await expect(workspace).toBeVisible()
  const now = (await (await dealerApi.get("/api/dealer/profile")).json()) as Profile
  expect(now.activeBrandIds).toContain(brand.id)
})

test("DLR-UI-003 The overview counts match the API", async () => {
  const overview = (await (await dealerApi.get("/api/dealer/overview")).json()) as { metrics: { key: string; value: number }[] }
  const counts = page.getByLabel("Order counts")
  for (const key of ["dealer-need-response", "dealer-to-fulfil", "dealer-completed"]) {
    const value = overview.metrics.find(item => item.key === key)?.value ?? 0
    await expect(counts).toContainText(String(value))
  }
})

test("DLR-UI-004 A new request is confirmed with quantity, delivery days and the price", async () => {
  await page.evaluate(() => { location.hash = "requests" })
  await page.getByLabel("Search orders").fill(orderCode)
  await page.getByRole("button", { name: new RegExp(orderCode) }).click()
  await page.getByLabel("Available quantity").fill("6")
  await page.getByLabel("Expected delivery days").fill("4")
  await page.getByLabel("Total amount (₹)").fill("7200")
  await page.getByRole("button", { name: "Confirm availability" }).click()

  await expect(page.getByText("Waiting for customer payment")).toBeVisible()
  expect((await order()).summary).toMatchObject({ status: "Confirmed", total: 7200, confirmedQuantity: 6, deliveryDays: 4 })
})

test("DLR-UI-005 After payment the customer's details show, and the order goes out today", async () => {
  const paid = await admin.post(`/api/ordering/orders/${orderId}/status`, { data: { status: "PaymentDone", note: "QA payment" } })
  expect(paid.status()).toBe(200)
  await page.evaluate(id => { location.hash = `fulfilment?record=${id}` }, orderId)
  await expect(page.getByText(`QA address ${run}`)).toBeVisible()
  await page.getByRole("button", { name: "Order will be delivered today" }).click()

  await expect(page.getByLabel("Upload delivery challan")).toBeVisible()
  expect((await order()).summary.status).toBe("OutForDelivery")
})

test("DLR-UI-006 Uploading the challan completes the order", async () => {
  await page.getByLabel("Upload delivery challan").setInputFiles({ name: "challan.png", mimeType: "image/png", buffer: tinyPng })
  await page.getByRole("button", { name: "Upload and complete order" }).click()

  await expect(page.getByRole("link", { name: "View challan" })).toBeVisible()
  const done = await order()
  expect(done.summary.status).toBe("Delivered")
  expect(done.challanUrl).not.toBeNull()
})

test("DLR-UI-007 A reload keeps the dealer signed in", async () => {
  await page.reload()
  await expect(page.getByRole("link", { name: "View challan" })).toBeVisible()
})

test("DLR-UI-008 Sign out ends the session", async () => {
  await page.getByLabel("Account menu").click()
  await page.getByRole("button", { name: "Sign out" }).click()
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible()
  await page.reload()
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible()
})

test("DLR-UI-009 The API logged no unexpected errors", async () => {
  expect(unexpectedServerErrors()).toEqual([])
})
