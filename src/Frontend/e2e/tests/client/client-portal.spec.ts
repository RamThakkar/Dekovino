import { expect, test, type APIRequestContext, type Page } from "@playwright/test"
import { accounts, apiAs, openAccountMenu, samplePassword, serverLog, serverLogPath, signIn, unexpectedServerErrors } from "../../support/qa"

// One client representative's session, in order. Before it starts, the admin raises an
// enquiry and a direct order for the sample company (Alpha) through the API, so the run
// never depends on what other suites did to the sample data. The API confirms each step.
test.describe.configure({ mode: "serial" })

let page: Page
let admin: APIRequestContext
let client: APIRequestContext
const stamp = Date.now()
const subject = `E2E kitchen question ${stamp}`
let enquiry = { id: "", code: "" }
let order = { id: "", code: "" }
const signInHeading = () => page.getByRole("heading", { name: "Sign in to the Client workspace" })
const detail = () => page.locator(".detail-card")

test.beforeAll(async ({ browser }) => {
  admin = await apiAs(accounts.admin)
  client = await apiAs(accounts.client)
  const company = (await (await client.get("/api/client/profile")).json()) as { id: string }
  const products = (await (await admin.get(`/api/catalogue/clients/${company.id}/products?status=Published&pageSize=1`)).json()) as { items: { id: string; finishes: string[] }[] }
  const product = products.items[0]
  expect(product, "the sample company has a published product").toBeTruthy()

  const raised = await admin.post("/api/engagement/enquiries", {
    data: { clientId: company.id, subject, question: "Is this finish suitable near a hob?", customerName: "E2E Asker", customerMobile: null, productId: product!.id, customerUserId: null },
  })
  expect(raised.status()).toBe(201)
  ;({ id: enquiry.id, code: enquiry.code } = (await raised.json()) as { id: string; code: string })

  const placed = await admin.post("/api/ordering/orders", {
    data: { clientId: company.id, route: "Direct", dealerId: null, productId: product!.id, quantity: 6, customerName: `E2E Buyer ${stamp}`, customerMobile: null,
      deliveryAddress: "1 E2E Street, Ahmedabad", deliveryPincode: "380015", total: null, customerUserId: null, finish: product!.finishes[0] ?? null },
  })
  expect(placed.status()).toBe(201)
  const summary = ((await placed.json()) as { summary: { id: string; code: string } }).summary
  order = { id: summary.id, code: summary.code }
  page = await browser.newPage()
})

test.afterAll(async () => {
  await page.close()
  await admin.dispose()
  await client.dispose()
})

test.afterEach(async ({}, testInfo) => {
  await testInfo.attach("screen", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" })
})

const enquiryState = async () => ((await (await client.get(`/api/client/enquiries/${enquiry.id}`)).json()) as { status: string; answer: string | null })
const orderState = async () => ((await (await client.get(`/api/client/orders/${order.id}`)).json()) as { summary: { status: string; confirmedQuantity: number | null; deliveryDays: number | null; total: number | null } }).summary

test("CLT-UI-001 A signed-out visitor sees the client sign-in", async () => {
  await page.goto("./")

  await expect(signInHeading()).toBeVisible()
  await expect(page.getByText("CLIENT", { exact: true })).toBeVisible()
})

test("CLT-UI-002 The company signs in and the overview shows the API's live counts", async () => {
  const overview = page.waitForResponse(r => r.url().endsWith("/api/client/overview"))

  await signIn(page, accounts.client, samplePassword)

  const data = (await (await overview).json()) as { metrics: { key: string; value: number }[] }
  await expect(page.getByRole("heading", { name: /need a representative|queue is clear/ })).toBeVisible()
  for (const metric of data.metrics) {
    await expect(page.locator(`[data-metric="${metric.key}"] strong`)).toHaveText(String(metric.value))
  }
  await expect(page.getByText("Brand scope")).toBeVisible()
})

test("CLT-UI-003 A short answer is refused; a full answer is saved and the enquiry closed", async () => {
  await page.getByRole("button", { name: /Customer enquiries/ }).first().click()
  await page.getByRole("button", { name: new RegExp(enquiry.code) }).click()
  await expect(detail()).toContainText("Is this finish suitable near a hob?")

  // A new enquiry is "New"; the client marks it In review before answering.
  await page.getByRole("button", { name: "Mark in review" }).click()
  await expect(page.getByText(`${enquiry.code} is now In review.`)).toBeVisible()
  expect((await enquiryState()).status).toBe("InReview")

  await page.getByLabel("Answer").fill("Yes.")
  await page.getByRole("button", { name: "Save answer" }).click()
  await expect(page.getByRole("alert")).toContainText("at least 20 characters")

  await page.getByLabel("Answer").fill("Yes, it suits kitchen shutters; keep 300 mm from the hob.")
  await page.getByRole("button", { name: "Save answer" }).click()
  await expect(page.getByText(`${enquiry.code} answered.`)).toBeVisible()
  expect(await enquiryState()).toMatchObject({ status: "Answered", answer: "Yes, it suits kitchen shutters; keep 300 mm from the hob." })

  await page.getByRole("button", { name: "Close enquiry" }).click()
  await expect(page.getByText(`${enquiry.code} closed.`)).toBeVisible()
  expect((await enquiryState()).status).toBe("Closed")
})

test("CLT-UI-004 A direct order is confirmed with quantity, delivery days and a price", async () => {
  await page.getByRole("button", { name: /Direct orders/ }).first().click()
  await page.getByRole("button", { name: new RegExp(order.code) }).click()

  await page.getByLabel("Available quantity").fill("6")
  await page.getByLabel("Delivery estimate (days)").fill("31")
  await page.getByLabel("Total price (₹)").fill("15000")
  await page.getByRole("button", { name: "Confirm terms" }).click()
  await expect(page.getByRole("alert")).toContainText("from 1 to 30 days")

  await page.getByLabel("Delivery estimate (days)").fill("4")
  await page.getByRole("button", { name: "Confirm terms" }).click()
  await expect(page.getByText(`${order.code} confirmed.`)).toBeVisible()
  expect(await orderState()).toMatchObject({ status: "Confirmed", confirmedQuantity: 6, deliveryDays: 4, total: 15000 })
})

test("CLT-UI-005 After payment the company marks it out for delivery, then delivered", async () => {
  await expect(detail()).toContainText("Waiting for the customer to pay")
  expect((await admin.post(`/api/ordering/orders/${order.id}/status`, { data: { status: "PaymentDone", note: "E2E payment" } })).status()).toBe(200)

  await page.reload()
  await page.getByRole("button", { name: "Mark out for delivery" }).click()
  await expect(page.getByText(`${order.code} is out for delivery.`)).toBeVisible()
  expect((await orderState()).status).toBe("OutForDelivery")

  await page.getByRole("button", { name: "Mark delivered" }).click()
  await expect(page.getByText(`${order.code} is delivered.`)).toBeVisible()
  expect((await orderState()).status).toBe("Delivered")
})

test("CLT-UI-006 A dealer waiting for activation is reminded", async () => {
  const pending = ((await (await client.get("/api/client/dealers?status=PendingActivation&pageSize=1")).json()) as { items: { id: string; name: string; brands: { id: string; name: string }[] }[] }).items[0]
  test.skip(!pending?.brands.length, "no dealer of the sample company is waiting for activation")
  const brands = ((await (await client.get("/api/client/brands?pageSize=100")).json()) as { items: { id: string; name: string; categories: { name: string }[] }[] }).items
  const brand = brands.find(item => item.id === pending!.brands[0]!.id)!
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

  await page.getByRole("button", { name: /Dealer activation/ }).first().click()
  await expect(page.getByRole("heading", { name: "Product Category" })).toBeVisible()
  await page.getByRole("button", { name: new RegExp(`^${escape(brand.categories[0]?.name ?? "Other brands")}$`) }).click()
  await page.getByRole("button", { name: new RegExp(`^${escape(brand.name)}\\s*Brand ID`) }).click()
  await page.getByLabel("Search dealers").fill(pending!.name)
  await page.getByRole("button", { name: new RegExp(pending!.name) }).click()
  await page.getByRole("button", { name: "Send reminder" }).click()

  await expect(page.getByText(`${pending!.name} was reminded to activate.`)).toBeVisible()
  const saved = (await (await client.get(`/api/client/dealers/${pending!.id}`)).json()) as { lastReminderAtUtc: string | null }
  expect(saved.lastReminderAtUtc).toBeTruthy()
})

test("CLT-UI-007 Only the company's own records are listed", async () => {
  const company = (await (await client.get("/api/client/profile")).json()) as { id: string }
  const orders = page.waitForResponse(r => r.url().includes("/api/client/orders?") && r.request().method() === "GET")

  await page.getByRole("button", { name: /Dealer orders/ }).first().click()

  const listed = (await (await orders).json()) as { items: { client: { id: string } }[] }
  expect(listed.items.every(item => item.client.id === company.id)).toBe(true)
})

test("CLT-UI-008 A request to the platform admin is sent from the account menu", async () => {
  await openAccountMenu(page)
  await page.getByRole("button", { name: "Reset password" }).click()
  await page.getByRole("textbox", { name: "Note (optional)" }).fill(`E2E request ${stamp}`)
  const sent = page.waitForResponse(r => r.url().endsWith("/api/client/requests") && r.request().method() === "POST")
  await page.getByRole("button", { name: "Send request" }).click()

  expect((await sent).status()).toBe(201)
  await expect(page.getByText(/sent to the administrator/)).toBeVisible()
})

test("CLT-UI-009 A reload keeps the company signed in", async () => {
  await page.reload()

  await expect(page.getByRole("heading", { name: "Dealer orders" })).toBeVisible()
})

test("CLT-UI-010 Signing out ends the session; a designer account can't use the client app", async () => {
  await openAccountMenu(page)
  await page.getByRole("button", { name: "Sign out" }).click()
  await expect(signInHeading()).toBeVisible()

  await signIn(page, accounts.designer, samplePassword)
  // The sign-in worked but the account is for another app: the form stays, with a message (no 403 page).
  await expect(page.getByRole("alert")).toContainText("can't open")
  await expect(signInHeading()).toBeVisible()
})

test("CLT-UI-011 The API logged no unexpected errors during the run", async () => {
  test.skip(!serverLogPath, "E2E_API_LOG is not set, so the API log can't be read.")
  expect(serverLog()).not.toBe("")
  expect(unexpectedServerErrors()).toEqual([])
})
