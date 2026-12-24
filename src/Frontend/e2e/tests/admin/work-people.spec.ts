import { expect, test, type APIRequestContext, type Page } from "@playwright/test"
import { accounts, apiAs, samplePassword, signIn, unexpectedServerErrors, waitForAuthWindow } from "../../support/qa"

// One QA session through the order console, enquiries, custom designs, users, designers,
// dashboard access and pincodes on the real API. The admin raises the order, enquiry and
// design request through the API first, so the run never depends on other tests' data;
// every change made on screen is then checked through the API.
test.describe.configure({ mode: "serial" })

const run = Date.now().toString().slice(-8)
const nextYear = `${new Date().getFullYear() + 1}-12-31`

type Paged<T> = { items: T[]; totalCount: number }
let page: Page
let admin: APIRequestContext
const made = { orderId: "", orderCode: "", enquiryId: "", designId: "", designerId: "", grantId: "", alphaUserId: "", alphaClientId: "" }

const open = (hash: string) => page.evaluate(next => { location.hash = next }, hash)
const dropdown = (name: RegExp) => page.getByRole("combobox", { name })
async function json<T>(path: string): Promise<T> {
  const response = await admin.get(path)
  expect(response.status(), `GET ${path}`).toBe(200)
  return (await response.json()) as T
}
async function post<T>(path: string, data: unknown): Promise<T> {
  const response = await admin.post(path, { data })
  expect(response.status(), `POST ${path}: ${await response.text()}`).toBe(201)
  return (await response.json()) as T
}

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage()
  admin = await apiAs(accounts.admin)
  // The sample company (Alpha) and its sign-in user.
  const users = await json<Paged<{ id: string; email: string | null; clientId: string | null }>>(`/api/access/user-management?search=${encodeURIComponent(accounts.client)}`)
  const alpha = users.items.find(item => item.email === accounts.client)!
  made.alphaUserId = alpha.id
  made.alphaClientId = alpha.clientId!
  // A direct order for one of Alpha's products, delivered to a pincode an existing order uses.
  const products = await json<Paged<{ id: string }>>(`/api/catalogue/clients/${made.alphaClientId}/products?pageSize=1`)
  const existing = await json<Paged<{ id: string }>>("/api/ordering/orders?pageSize=1")
  const deliveryPincode = (await json<{ deliveryPincode: string }>(`/api/ordering/orders/${existing.items[0]!.id}`)).deliveryPincode
  const order = await post<{ summary: { id: string; code: string } }>("/api/ordering/orders", {
    clientId: made.alphaClientId, route: "Direct", dealerId: null, productId: products.items[0]!.id, quantity: 3,
    customerName: `QA Customer ${run}`, customerMobile: null, deliveryAddress: "QA address", deliveryPincode, total: null, customerUserId: null, finish: null,
  })
  made.orderId = order.summary.id
  made.orderCode = order.summary.code
  made.enquiryId = (await post<{ id: string }>("/api/engagement/enquiries", {
    clientId: made.alphaClientId, subject: `QA question ${run}`, question: "Is this laminate fire rated?", customerName: `QA Customer ${run}`, customerMobile: null, productId: null, customerUserId: null,
  })).id
  made.designId = (await post<{ id: string }>("/api/engagement/design-requests", {
    title: `QA design ${run}`, brief: null, customerName: `QA Customer ${run}`, customerMobile: null, packageId: null, referenceImageUploadKey: null, customerUserId: null,
  })).id
})

test.afterAll(async () => {
  test.setTimeout(180_000)
  if (made.designerId) await admin.delete(`/api/access/designers/${made.designerId}`)
  if (made.grantId) await admin.delete(`/api/access/dashboard-access/${made.grantId}`)
  await admin.dispose()
  await page.close()
  // Sign-in and refresh share 10 a minute per address; leave the next suite a full window.
  await waitForAuthWindow()
})

test.afterEach(async ({}, testInfo) => {
  await testInfo.attach("screen", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" })
})

test("ADM-OPS-001 The order console lists the orders the API returns", async () => {
  await page.goto("./")
  await signIn(page, accounts.admin, samplePassword)
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible()

  await open("orders")
  // The console opens on dealer orders; this run's order is a direct one.
  await page.getByRole("button", { name: "Direct", exact: true }).click()
  const listed = await json<Paged<{ code: string }>>("/api/ordering/orders?route=Direct&pageSize=100")
  const table = page.getByRole("region", { name: "Orders", exact: true })
  await expect(table).toContainText(`${listed.totalCount} ${listed.totalCount === 1 ? "order" : "orders"} · Select a row to view details`)
  await expect(table).toContainText(made.orderCode)
  await expect(page.getByRole("region", { name: "Details", exact: true })).toContainText("Select a row")
  await expect(page.getByRole("note")).toHaveCount(0)
})

test("ADM-OPS-002 Payment needs a quote first; with the quote the order moves to payment done", async () => {
  await open(`orders?record=${made.orderId}`)
  await expect(page.getByRole("region", { name: `Order ${made.orderCode}`, exact: true })).toBeVisible()
  await expect(page.getByRole("region", { name: "Orders", exact: true })).toContainText(made.orderCode)
  await dropdown(/^Current Order Status/).selectOption({ label: "Payment Done" })
  await page.getByRole("button", { name: "Update status" }).click()
  await expect(page.getByRole("alert")).toContainText("quoted total")

  await page.getByLabel("Quoted total (₹)").fill("4500")
  await page.getByRole("button", { name: "Save quote" }).click()
  await expect(page.getByText(`The quote for ${made.orderCode} is saved.`)).toBeVisible()
  await dropdown(/^Current Order Status/).selectOption({ label: "Payment Done" })
  await page.getByLabel("Note (optional)").fill("QA payment")
  await page.getByRole("button", { name: "Update status" }).click()
  await expect(page.getByText(`${made.orderCode} is now payment done.`)).toBeVisible()

  const saved = await json<{ summary: { status: string; total: number }; history: { to: string; note: string | null }[] }>(`/api/ordering/orders/${made.orderId}`)
  expect(saved.summary).toMatchObject({ status: "PaymentDone", total: 4500 })
  expect(saved.history.at(-1)).toMatchObject({ to: "PaymentDone", note: "QA payment" })
})

test("ADM-OPS-003 Enquiries: the platform can read an enquiry but not answer it", async () => {
  await open(`enquiries?record=${made.enquiryId}`)
  await expect(page.getByLabel("Enquiry details")).toContainText("Is this laminate fire rated?")
  await expect(page.getByText("The client replies to this enquiry and updates its status.")).toBeVisible()
  await expect(page.getByLabel("Answer for the customer")).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Save answer" })).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Close enquiry" })).toHaveCount(0)
  expect(await json<{ status: string }>(`/api/engagement/enquiries/${made.enquiryId}`)).not.toMatchObject({ status: "Answered" })
})

test("ADM-OPS-004 Custom designs: a new request is assigned to the sample designer", async () => {
  const designers = await json<Paged<{ id: string; name: string; email: string | null; status: string }>>("/api/access/designers?pageSize=100")
  const meera = designers.items.find(item => item.email === accounts.designer)!
  await open(`designs?record=${made.designId}`)
  await dropdown(/^Assign to/).selectOption({ value: meera.id })
  await page.getByRole("button", { name: "Save designer" }).click()

  await expect(page.getByText(new RegExp(`is assigned to ${meera.name}`))).toBeVisible()
  expect(await json<{ status: string; designer: { id: string } }>(`/api/engagement/design-requests/${made.designId}`)).toMatchObject({ status: "Assigned", designer: { id: meera.id } })
})

test("ADM-PPL-001 Designer access: add a designer with a work area, then revoke access", async () => {
  await open("designers")
  await page.getByRole("button", { name: "Add designer" }).click()
  await page.getByLabel("Name", { exact: true }).fill(`QA Designer ${run}`)
  await page.getByLabel("Employee ID").fill(`QA-${run}`)
  await page.locator("input[name=workAreas]").first().check()
  await page.getByRole("button", { name: "Save designer" }).click()
  await expect(page.getByText(`Designer QA Designer ${run} created.`)).toBeVisible()
  made.designerId = new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get("record") ?? ""

  await page.getByRole("button", { name: "Revoke access" }).click()
  await expect(page.getByText(`QA Designer ${run}'s access is revoked.`)).toBeVisible()
  const found = await json<Paged<{ id: string; status: string; workAreas: unknown[] }>>(`/api/access/designers?search=${run}`)
  expect(found.items.find(item => item.id === made.designerId)).toMatchObject({ status: "Revoked" })
})

test("ADM-PPL-002 User Management: add a user (no modules), then give module access in Manage Access", async () => {
  await open("users?section=add")
  await page.getByLabel(/^Name/).fill(`QA User ${run}`)
  await dropdown(/^User Role/).selectOption({ label: "Employee" })
  await page.getByLabel(/^Employee ID/).fill(`QA-U-${run}`)
  await page.getByLabel(/^Email/).fill(`qa.user.${run}@sample.dekovino.local`)
  await page.getByLabel(/^Mobile Number/).fill(`+9196${run}`)
  await page.getByLabel(/^Password/).fill(`Qa-User-${run}!`)
  await expect(page.getByText(/New users start without module access/)).toBeVisible()
  await page.getByRole("button", { name: "Create User" }).click()
  await expect(page.getByText(`User QA User ${run} created.`)).toBeVisible()

  const email = `qa.user.${run}@sample.dekovino.local`
  const find = async () => (await json<Paged<{ email: string; modules: { key: string; view: boolean; add: boolean }[] }>>(`/api/access/user-management?search=${run}`)).items.find(item => item.email === email)
  expect((await find())?.modules, "a new user starts with no modules").toEqual([])

  // Manage Access: the detail opens on its own after saving; add a module with an Add right (ticking Add also ticks View).
  const options = await json<{ modules: { key: string; label: string; canAdd: boolean }[] }>("/api/access/user-management/options")
  const module = options.modules.find(item => item.canAdd)!
  await page.getByRole("button", { name: /Manage module access/ }).click()
  await dropdown(/^Add module/).selectOption({ value: module.key })
  await page.getByLabel(`${module.label}: add`).check()
  await expect(page.getByLabel(`${module.label}: view`)).toBeChecked()
  await page.getByRole("button", { name: "Save changes" }).click()
  await expect(page.getByText(/Module access for QA User .* is saved\./)).toBeVisible()
  expect((await find())!.modules.find(item => item.key === module.key)).toMatchObject({ view: true, add: true })
})

test("ADM-PPL-009 Users: the three sections of the design are there; Account Recovery offers a reset link and reactivation", async () => {
  await open("users")
  const sections = page.getByRole("group", { name: "User sections" })
  for (const name of ["Add User", "Manage Access", "Account Recovery & Reactivation"]) await expect(sections.getByRole("button", { name })).toBeVisible()
  await sections.getByRole("button", { name: "Account Recovery & Reactivation" }).click()
  const names = await dropdown(/^Select user/).locator("option").allInnerTexts()
  await dropdown(/^Select user/).selectOption({ label: names.find(text => text.includes(`QA User ${run}`))! })
  await expect(page.getByRole("button", { name: "Reset Password" })).toBeEnabled()
  await expect(page.getByRole("button", { name: "Reactivate Account" })).toBeDisabled()
})

test("ADM-PPL-003 Dashboard access: grant the sample company a dashboard until next year", async () => {
  const dashboards = await json<{ key: string; label: string }[]>("/api/access/dashboard-access/dashboards")
  const granted = await json<Paged<{ dashboard: { key: string }; user: { id: string } | null }>>(`/api/access/dashboard-access?clientId=${made.alphaClientId}&pageSize=100`)
  const free = dashboards.find(item => !granted.items.some(grant => grant.user?.id === made.alphaUserId && grant.dashboard.key === item.key))
  test.skip(!free, "The sample company already has every dashboard.")
  const clients = await json<Paged<{ id: string; name: string }>>("/api/partners/clients?pageSize=100")

  await open("access")
  await page.getByRole("button", { name: "Add dashboard grant" }).click()
  await dropdown(/^Client/).selectOption({ label: clients.items.find(item => item.id === made.alphaClientId)!.name })
  await dropdown(/^User/).selectOption({ value: made.alphaUserId })
  await dropdown(/^Dashboard/).selectOption({ value: free!.key })
  await page.getByLabel("Access end date").fill(nextYear)
  await page.getByRole("button", { name: "Save access" }).click()

  await expect(page.getByText(new RegExp(`Dashboard access for .* created: ${free!.label} until`))).toBeVisible()
  made.grantId = new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get("record") ?? ""
  const saved = await json<Paged<{ id: string; validTill: string; status: string }>>(`/api/access/dashboard-access?clientId=${made.alphaClientId}&pageSize=100`)
  expect(saved.items.find(item => item.id === made.grantId)).toMatchObject({ validTill: nextYear, status: "Active" })
})

test("ADM-PPL-004 Pincodes is not a Platform tab, and its old address shows the Page not found screen", async () => {
  await open("catalogues")
  const tabs = page.getByRole("navigation", { name: "Platform pages" })
  await expect(tabs.getByRole("link", { name: "Products", exact: true })).toBeVisible()
  await expect(tabs.getByRole("link", { name: "Pincodes" })).toHaveCount(0)
  await open("pincodes")
  // The client's 404 page is shown inside the app (an iframe of /errors/404-*.html).
  await expect.poll(() => page.frames().some(frame => /errors\/404-/.test(frame.url()))).toBe(true)
})

test("ADM-PAY-001 Payments lists the orders with their payment status and invoice, and the online payments", async () => {
  await open("payments")
  const orders = page.getByRole("region", { name: "Payments", exact: true })
  for (const heading of ["Order / Customer", "Amount", "Payment status", "Invoice"]) await expect(orders.getByRole("columnheader", { name: new RegExp(`^${heading}`) })).toBeVisible()
  await page.getByLabel("Search payments").fill(made.orderCode)
  await expect(orders).toContainText(made.orderCode)
  await expect(orders.getByRole("button", { name: /^Open/ }).first()).toBeVisible()
  const statuses = await page.getByLabel("Status").locator("option").allTextContents()
  expect(statuses).toEqual(["All statuses", "Paid", "Awaiting payment", "Quote pending", "Due on delivery", "Failed", "Cancelled"])

  await page.getByRole("tab", { name: "Online payments" }).click()
  const payments = await json<Paged<{ code: string }>>("/api/billing/payments?pageSize=100")
  const table = page.getByRole("region", { name: "Payments", exact: true })
  await expect(table).toContainText(`${payments.totalCount} ${payments.totalCount === 1 ? "record" : "records"}`)
  for (const item of payments.items.slice(0, 5)) await expect(table).toContainText(item.code)
})

test("ADM-NTF-001 Notifications: log a request; the notice and its deliveries show", async () => {
  const kinds = await json<{ key: string; label: string; recipient: string }[]>("/api/notifications/kinds")
  await open("notifications")
  await page.getByRole("button", { name: "Log a request" }).click()
  await dropdown(/^Kind of request/).selectOption({ value: kinds[0]!.key })
  await page.getByLabel("About").fill(`QA notice ${run}`)
  await page.getByLabel("Note (optional)").fill("Logged by the browser QA.")
  await page.getByRole("button", { name: "Log and notify" }).click()

  await expect(page.getByText(new RegExp(`${kinds[0]!.label} logged for`))).toBeVisible()
  await expect(page.getByRole("heading", { name: "Deliveries" })).toBeVisible()
  const found = await json<Paged<{ kind: string; subject: string }>>(`/api/notifications?kind=${kinds[0]!.key}&pageSize=100`)
  expect(found.items.find(item => item.subject === `QA notice ${run}`), "the logged notice").toBeDefined()
})

test("ADM-PPL-008 Buy orders can be filtered to what awaits the dealer or the client", async () => {
  await open("orders")
  for (const [label, value] of [["Awaiting Dealer", "Dealer"], ["Awaiting Client", "Client"]] as const) {
    const request = page.waitForResponse(r => r.url().includes("/api/ordering/orders?") && r.url().includes(`awaiting=${value}`))
    await dropdown(/^Status/).selectOption({ label })
    const response = await request
    expect(response.status()).toBe(200)
    const body = (await response.json()) as { items: { awaiting: string }[] }
    expect(body.items.every(item => item.awaiting === value)).toBe(true)
  }
})

test("ADM-PPL-006 No screen says sample data any more", async () => {
  for (const section of ["orders", "enquiries", "designs", "users", "designers", "access", "pincodes", "payments", "notifications"]) {
    await open(section)
    await expect(page.getByRole("note")).toHaveCount(0)
  }
})

test("ADM-PPL-007 The session left no unexpected errors in the API log", async () => {
  expect(unexpectedServerErrors()).toEqual([])
})
