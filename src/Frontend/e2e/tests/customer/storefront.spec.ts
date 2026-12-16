import { expect, test, type APIRequestContext, type Page } from "@playwright/test"
import { accounts, apiAs, samplePassword, tinyPng, unexpectedServerErrors, waitForAuthWindow } from "../../support/qa"

// One QA session through the customer storefront on the real API. A guest browses, signs in
// with a mobile code (Development's fixed code 123456) as a new customer, orders a design of
// the sample company (Alpha) to a pincode no dealer serves, so the order goes to the company.
// The company confirms it through the API, and the customer pays it on the test gateway.
test.describe.configure({ mode: "serial" })

const run = Date.now().toString().slice(-6)
const mobile = `98${run}11`.slice(0, 10)
const name = `QA Customer ${run}`
// A pincode the platform delivers to but no dealer serves (registered in beforeAll).
const pincode = `9${run.slice(-5)}`

let page: Page
let admin: APIRequestContext
let client: APIRequestContext
let product: { id: string; name: string }
let orderId = ""

const order = async () => ((await (await client.get(`/api/client/orders/${orderId}`)).json()) as { summary: { status: string; route: string; total: number | null } }).summary

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage()
  admin = await apiAs(accounts.admin)
  client = await apiAs(accounts.client)
  const registered = await admin.post("/api/serviceability/pincodes", { data: { code: pincode, region: "QA region", isServiceable: true } })
  expect([201, 409], await registered.text()).toContain(registered.status())
  const company = (await (await client.get("/api/client/profile")).json()) as { id: string }
  // A published Alpha design the store shows as in stock.
  const products = (await (await admin.get(`/api/catalogue/clients/${company.id}/products?status=Published&pageSize=20`)).json()) as { items: { id: string }[] }
  for (const item of products.items) {
    const shown = await admin.get(`/api/store/products/${item.id}`)
    if (!shown.ok()) continue
    const detail = (await shown.json()) as { product: { id: string; name: string; inStock: boolean } }
    if (detail.product.inStock) { product = detail.product; break }
  }
  expect(product, "a published, in-stock Alpha product").toBeDefined()
})

test.afterAll(async () => {
  test.setTimeout(180_000)
  await admin.dispose()
  await client.dispose()
  await page.close()
  await waitForAuthWindow()
})

test.afterEach(async ({}, testInfo) => {
  await testInfo.attach("screen", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" })
})

test("CUS-UI-001 A guest sees the storefront and every product category", async () => {
  const categories = (await (await admin.get("/api/store/categories")).json()) as { name: string }[]
  await page.goto("./")
  // The first home visit offers to register (the approved design); the guest carries on.
  await page.getByRole("dialog", { name: "Register or sign in" }).getByRole("button", { name: "Continue as Guest" }).click()
  await expect(page.getByRole("heading", { name: "Explore Products" })).toBeVisible()
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Explore Products" }).click()
  const directory = page.locator(".category-directory")
  for (const category of categories) await expect(directory.getByRole("link", { name: new RegExp(`^${category.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) })).toBeVisible()
})

test("CUS-UI-002 A guest opens a design and signs in with a mobile code to add it to the cart", async () => {
  await page.evaluate(id => { location.hash = `product/${id}` }, product.id)
  await expect(page.getByRole("heading", { level: 1, name: product.name })).toBeVisible()
  // The design's own button (related designs below have their own).
  await page.locator(".pdp-purchase").getByRole("button", { name: "Add to cart" }).click()

  const sheet = page.getByRole("dialog", { name: "Register or sign in" })
  await sheet.getByRole("tab", { name: "Register" }).click()
  await sheet.getByLabel("Mobile number").fill(mobile)
  await sheet.getByLabel("Address pincode").fill(pincode)
  await sheet.getByLabel("Name", { exact: true }).fill(name)
  await sheet.getByRole("checkbox", { name: /terms/ }).check()
  await sheet.getByRole("button", { name: /^Register/ }).click()
  const code = page.getByRole("dialog", { name: "Enter the code" })
  await code.getByLabel("Code").fill("123456")
  await code.getByRole("button", { name: /^Continue/ }).click()
  await expect(page.getByLabel("Cart with 1 items")).toBeVisible()
})

test("CUS-UI-003 Checkout places the order, which goes to the company for an unserved pincode", async () => {
  await page.getByLabel("Cart with 1 items").click()
  await expect(page.getByRole("heading", { name: "Cart" })).toBeVisible()
  await page.getByRole("link", { name: /Continue to order request/ }).click()

  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(name)
  await page.getByLabel("Pincode", { exact: true }).fill(pincode)
  await page.getByLabel("City", { exact: true }).fill("Testville")
  await page.getByLabel("Full address").fill(`QA lane ${run}`)
  await page.getByRole("checkbox", { name: /terms and conditions/ }).check()
  await page.getByRole("button", { name: /Place order request/ }).click()

  await expect(page.getByRole("heading", { level: 1, name: "Waiting for dealer confirmation" })).toBeVisible()
  orderId = new URL(page.url()).hash.replace("#order/", "")
  expect((await order())).toMatchObject({ status: "Placed", route: "Direct" })
})

test("CUS-UI-004 Once the company confirms, the customer pays online and opens the tax invoice", async () => {
  const confirmed = await client.post(`/api/client/orders/${orderId}/confirm`, { data: { quantity: 1, deliveryDays: 4, total: 5000 } })
  expect(confirmed.status(), await confirmed.text()).toBe(200)

  await page.reload()
  await expect(page.getByRole("heading", { level: 1, name: "Confirmed · ready to pay" })).toBeVisible()
  await page.getByRole("checkbox", { name: /confirmed quantity/ }).check()
  // The QA pincode belongs to no state, so the customer picks the place of supply.
  await page.getByRole("button", { name: "Pay ₹5,000 online" }).click()
  await expect(page.getByRole("alert")).toContainText("Choose your state")
  await page.getByLabel("Your state (place of supply)").selectOption({ label: "Gujarat" })
  await page.getByRole("button", { name: "Pay ₹5,000 online" }).click()

  await expect(page.getByRole("heading", { level: 1, name: "Payment done" })).toBeVisible()
  expect((await order()).status).toBe("PaymentDone")

  // The invoice opens in the app's PDF viewer (drawn by PDF.js in the browser).
  await page.getByRole("button", { name: /^Tax invoice DKV\/\d\d-\d\d\/\d{6}$/ }).click()
  const viewer = page.getByRole("dialog", { name: /^Tax invoice DKV\// })
  await expect(viewer.getByText("Page 1 of 1")).toBeVisible()
  await expect(viewer.getByRole("link", { name: "Download PDF" })).toHaveAttribute("download", /^DKV-\d\d-\d\d-\d{6}\.pdf$/)
  await viewer.getByRole("button", { name: "Close" }).click()
  await expect(viewer).toBeHidden()
})

test("CUS-UI-005 A question about the design reaches My enquiries", async () => {
  await page.evaluate(id => { location.hash = `product/${id}` }, product.id)
  await page.getByRole("button", { name: /Ask about this product/ }).click()
  const sheet = page.getByRole("dialog", { name: `Enquire about ${product.name}` })
  await sheet.getByLabel("Your question").fill(`Is this available in 1 mm? (${run})`)
  await sheet.getByRole("checkbox", { name: /contacted/ }).check()
  await sheet.getByRole("button", { name: /Send enquiry/ }).click()
  await expect(page.getByText(/Enquiry .* sent/)).toBeVisible()

  await page.evaluate(() => { location.hash = "enquiries" })
  await expect(page.getByText(`Is this available in 1 mm? (${run})`)).toBeVisible()
})

test("CUS-UI-006 A saved design shows in the wishlist", async () => {
  await page.evaluate(id => { location.hash = `product/${id}` }, product.id)
  await page.getByRole("button", { name: "Save to wishlist" }).click()
  await expect(page.getByRole("button", { name: "Remove from wishlist" })).toBeVisible()
  await page.evaluate(() => { location.hash = "saved" })
  await expect(page.getByRole("heading", { name: product.name })).toBeVisible()
})

const roomTitle = `QA bedroom ${run}`
let designId = ""

test("CUS-UI-009 The customer buys a design package and sends a room photo", async () => {
  await page.evaluate(() => { location.hash = "custom" })
  await page.getByRole("button", { name: "Buy package" }).first().click()
  const buying = page.getByRole("dialog", { name: /^Buy / })
  await buying.getByLabel("Your state (place of supply)").selectOption({ label: "Gujarat" })
  await buying.getByRole("button", { name: /^Pay .* online$/ }).click()
  await expect(page.getByText(/is ready to use/)).toBeVisible()
  await expect(page.getByRole("button", { name: /^Tax invoice DKV\// }).first()).toBeVisible()

  await page.getByRole("button", { name: "Request a design" }).click()
  const sheet = page.getByRole("dialog", { name: "Request a custom design" })
  await sheet.getByLabel("Room or project").fill(roomTitle)
  await sheet.getByLabel("Room photo (optional)").setInputFiles({ name: "my-room.png", mimeType: "image/png", buffer: tinyPng })
  const raised = page.waitForResponse(r => r.url().endsWith("/api/customer/design-requests") && r.request().method() === "POST")
  await sheet.getByRole("button", { name: "Send request" }).click()
  const response = await raised
  expect(response.status()).toBe(200)
  const created = (await response.json()) as { id: string; code: string; hasReferenceImage: boolean }
  expect(created.hasReferenceImage).toBe(true)
  await expect(page.getByText(`Request ${created.code} sent. A designer will pick it up soon.`)).toBeVisible()
  designId = created.id
})

test("CUS-UI-010 The room returned with hotspots opens in My rooms with the designer's pick, and a version saves", async () => {
  // The admin assigns the sample designer, who marks a hotspot and returns the room (API).
  const designers = (await (await admin.get(`/api/access/designers?search=${encodeURIComponent(accounts.designer)}`)).json()) as { items: { id: string }[] }
  expect((await admin.put(`/api/engagement/design-requests/${designId}/designer`, { data: { designerId: designers.items[0]!.id } })).status()).toBe(200)
  const designer = await apiAs(accounts.designer, samplePassword)
  try {
    expect((await designer.post(`/api/designer/design-requests/${designId}/start`)).status()).toBe(200)
    const square = [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.2 }, { x: 0.8, y: 0.8 }, { x: 0.2, y: 0.8 }]
    const marked = await designer.put(`/api/designer/design-requests/${designId}/hotspots`, { data: { hotspots: [
      { id: "wall", name: "Bed wall", points: square, suggestedProductIds: [product.id], pickProductId: product.id },
    ] } })
    expect(marked.status(), await marked.text()).toBe(200)
    expect((await designer.post(`/api/designer/design-requests/${designId}/return`)).status()).toBe(200)

    await page.evaluate(id => { location.hash = `visualizer?design=${id}` }, designId)
    // The QA photos are 1x1 pixel, so the painted area is in the page but too small to be "visible".
    await expect(page.getByAltText(`${product.name} on Bed wall`)).toBeAttached()
    // The room fills the studio (the scene is sized to cover the stage).
    expect((await page.locator(".studio-scene").boundingBox())?.width ?? 0).toBeGreaterThan(300)
    await page.getByRole("button", { name: "Save room" }).click()
    await expect(page.getByText(`Version 1 of ${roomTitle} saved to your account.`)).toBeVisible()
    const saved = (await (await designer.get(`/api/designer/design-requests/${designId}`)).json()) as { looks: { assignments: Record<string, string> }[] }
    expect(saved.looks).toEqual([expect.objectContaining({ assignments: { wall: product.id } })])
  } finally {
    await designer.dispose()
  }
})

test("CUS-UI-007 Sign out returns to guest browsing", async () => {
  // The visualizer is full screen (no shop header): go back to the shop first.
  await page.evaluate(() => { location.hash = "home" })
  await page.getByLabel("Account menu").click()
  await page.getByRole("button", { name: "Sign out" }).click()
  // Wait until signing out is finished (the app then returns to the home page); only then go to a page that needs a sign-in.
  await expect(page.getByText("Signed out.")).toBeVisible()
  await page.evaluate(() => { location.hash = "orders" })
  await expect(page.getByRole("button", { name: "Register or sign in" }).first()).toBeVisible()
})

test("CUS-UI-011 A returning customer signs in with the number and code only; an unregistered number gets an error", async () => {
  await page.evaluate(() => { location.hash = "home" })
  const sheet = page.getByRole("dialog", { name: "Register or sign in" })
  if (!(await sheet.isVisible())) await page.getByRole("button", { name: "Register or sign in" }).first().click()
  // Sign in is the tab it opens on.
  await expect(sheet.getByRole("tab", { name: "Sign in" })).toHaveAttribute("aria-selected", "true")
  await sheet.getByLabel("Mobile number").fill(`97${run}00`)
  await sheet.getByRole("button", { name: /^Send code/ }).click()
  await expect(sheet.getByRole("alert")).toContainText("not registered")
  await sheet.getByLabel("Mobile number").fill(mobile)
  await sheet.getByRole("button", { name: /^Send code/ }).click()
  const code = page.getByRole("dialog", { name: "Enter the code" })
  await code.getByLabel("Code").fill("123456")
  await code.getByRole("button", { name: /^Continue/ }).click()
  await expect(page.getByText("Welcome back.")).toBeVisible()
  await expect(page.getByLabel("Account menu")).toBeVisible()
})

test("CUS-UI-008 The API logged no unexpected errors", async () => {
  expect(unexpectedServerErrors()).toEqual([])
})
