import { expect, test, type APIRequestContext, type Page } from "@playwright/test"
import { accounts, apiAs, samplePassword, signIn, unexpectedServerErrors, waitForAuthWindow } from "../../support/qa"

// One QA session through the order console, enquiries, custom designs, users, designers,
// dashboard access and pincodes on the real API. The admin raises the order, enquiry and
// design request through the API first, so the run never depends on other tests' data;
// every change made on screen is then checked through the API.
test.describe.configure({ mode: "serial" })

const run = Date.now().toString().slice(-8)
const nextYear = `${new Date().getFullYear() + 1}-12-31`
const pincode = `5${run.slice(-5)}`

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
  await admin.delete(`/api/serviceability/pincodes/${pincode}`)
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

test("ADM-OPS-003 Enquiries: the platform answers a customer's question", async () => {
  await open(`enquiries?record=${made.enquiryId}`)
  await expect(page.getByLabel("Enquiry details")).toContainText("Is this laminate fire rated?")
  await page.getByLabel("Answer for the customer").fill("Yes, this laminate is rated class B1 for fire safety.")
  await page.getByRole("button", { name: "Save answer" }).click()

  await expect(page.getByLabel("Enquiry details")).toContainText("class B1")
  expect(await json<{ status: string; answer: string }>(`/api/engagement/enquiries/${made.enquiryId}`)).toMatchObject({ status: "Answered" })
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

test("ADM-PPL-002 User Management: create a user with module access", async () => {
  await open("users")
  await page.getByRole("button", { name: "Add User" }).click()
  await page.getByLabel("Name", { exact: true }).fill(`QA User ${run}`)
  await dropdown(/^User Role/).selectOption({ label: "Employee" })
  await page.getByLabel("Employee ID").fill(`QA-U-${run}`)
  await page.getByLabel("Email").fill(`qa.user.${run}@sample.dekovino.local`)
  await page.getByLabel("Mobile Number (WhatsApp)").fill(`+9196${run}`)
  await page.getByLabel("Password", { exact: true }).fill(`Qa-User-${run}!`)
  await page.getByLabel("Confirm password").fill(`Qa-User-${run}!`)
  // The first module that has an Add right; ticking Add also ticks View.
  const options = await json<{ modules: { key: string; label: string; canAdd: boolean }[] }>("/api/access/user-management/options")
  const module = options.modules.find(item => item.canAdd)!
  await page.getByLabel(`${module.label}: add`).check()
  await page.getByRole("button", { name: "Create user" }).click()

  await expect(page.getByText(`User QA User ${run} created.`)).toBeVisible()
  const found = await json<Paged<{ email: string; modules: { key: string; view: boolean; add: boolean }[] }>>(`/api/access/user-management?search=${run}`)
  // The search also finds this run's designer (designers are users too), so pick by email.
  const created = found.items.find(item => item.email === `qa.user.${run}@sample.dekovino.local`)
  expect(created, "the new user").toBeDefined()
  expect(created!.modules.find(item => item.key === module.key)).toMatchObject({ view: true, add: true })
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

test("ADM-PPL-004 Pincodes: register one, then switch delivery off", async () => {
  await open("pincodes")
  await page.getByRole("button", { name: "Add pincode" }).click()
  await page.getByRole("textbox", { name: "Pincode", exact: true }).fill(pincode)
  await page.getByLabel("Region").fill(`QA region ${run}`)
  await page.getByRole("button", { name: "Save pincode" }).click()
  await expect(page.getByText(`Pincode ${pincode} created.`)).toBeVisible()

  await page.getByLabel("Search pincodes").fill(pincode)
  await page.getByRole("row", { name: new RegExp(pincode) }).getByRole("button", { name: "Switch off" }).click()
  await expect(page.getByText(`Pincode ${pincode} is switched off.`)).toBeVisible()
  expect(await json<{ isServiceable: boolean }>(`/api/serviceability/pincodes/${pincode}`)).toMatchObject({ isServiceable: false })
})

test("ADM-PPL-005 Lists page through the server's rows and search as the user types", async () => {
  // Enough rows for four pages of 12 (the run's own, so the test never depends on sample data).
  const base = 600000 + Number(run.slice(-4)) * 10
  for (let i = 0; i < 45; i++) {
    const response = await admin.post("/api/serviceability/pincodes", { data: { code: String(base + i), region: `QA paging ${run}`, isServiceable: true } })
    expect([201, 409], await response.text()).toContain(response.status())
  }
  await open("overview")
  await open("pincodes")
  const total = (await json<Paged<unknown>>("/api/serviceability/pincodes?pageSize=1")).totalCount
  const pages = page.getByRole("navigation", { name: "pincodes pages" })
  await expect(pages).toContainText(`1–12 of ${total.toLocaleString("en-IN")}`)
  await pages.getByRole("button", { name: "Next page" }).click()
  await expect(pages).toContainText(`13–24 of ${total.toLocaleString("en-IN")}`)
  await expect(pages.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page")

  // Typing sends one request once typing pauses (not one per letter), back on page 1.
  const searches: string[] = []
  page.on("request", request => {
    const url = new URL(request.url())
    if (url.pathname.endsWith("/api/serviceability/pincodes") && url.searchParams.get("search")) searches.push(url.search)
  })
  const region = `QA paging ${run}`
  await page.getByLabel("Search pincodes").pressSequentially(region, { delay: 40 })
  const table = page.getByRole("region", { name: "Pincodes", exact: true })
  await expect(table).toContainText("45 records")
  await expect(pages).toContainText("1–12 of 45")
  expect(searches, searches.join("\n")).toHaveLength(1)
  expect(searches[0]).toContain("pageNumber=1")

  await pages.getByRole("button", { name: "Page 4" }).click()
  await expect(pages).toContainText("37–45 of 45")
  await expect(table.getByRole("row")).toHaveCount(10)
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
