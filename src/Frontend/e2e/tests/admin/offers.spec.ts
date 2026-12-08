import { expect, test, type APIRequestContext, type Page } from "@playwright/test"
import { accounts, apiAs, samplePassword, signIn, unexpectedServerErrors, waitForAuthWindow } from "../../support/qa"

// One QA session through promo codes, discounted ranges and package prices on the real API.
// Every change made on screen is checked through the API, and everything the run adds
// (named with the run number) is removed again at the end.
test.describe.configure({ mode: "serial" })

const run = Date.now().toString().slice(-8)
const promoName = `QA Promo ${run}`
const rangeName = `QA Range ${run}`
const packageName = `QA Package ${run}`
const nextYear = `${new Date().getFullYear() + 1}-12-31`

type Paged<T> = { items: T[]; totalCount: number }
type Ref = { id: string; name: string; code: string }
type Scope = { client: Ref; category: Ref; brand: Ref; product: Ref & { designCode: string }; catalogue: Ref }

let page: Page
let admin: APIRequestContext
let scope: Scope

const open = (hash: string) => page.evaluate(next => { location.hash = next }, hash)
async function json<T>(path: string): Promise<T> {
  const response = await admin.get(path)
  expect(response.status(), `GET ${path}`).toBe(200)
  return (await response.json()) as T
}
/** A dropdown by the start of its name (a select's name also carries its chosen option). */
const dropdown = (name: RegExp) => page.getByRole("combobox", { name })
const recordId = () => new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get("record") ?? ""

async function chooseScope() {
  await dropdown(/^Client/).selectOption({ label: scope.client.name })
  await dropdown(/^Product category/).selectOption({ label: scope.category.name })
  await dropdown(/^Brand/).selectOption({ label: `${scope.brand.name} (${scope.brand.code})` })
  await dropdown(/^Product(?! category)/).selectOption({ label: `${scope.product.name} (${scope.product.designCode})` })
}

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage()
  admin = await apiAs(accounts.admin)
  // A sample client with a brand that has a product and an e-catalogue in the same category.
  const clients = await json<Paged<Ref>>("/api/partners/clients?pageSize=100")
  search: for (const client of clients.items) {
    const catalogues = await json<Paged<{ id: string; name: string; code: string; category: Ref | null; brand: Ref | null }>>(`/api/catalogue/clients/${client.id}/e-catalogues?pageSize=100`)
    const brands = await json<Paged<Ref & { status: string; categories: (Ref & { isActive: boolean })[] }>>(`/api/catalogue/clients/${client.id}/brands?pageSize=100`)
    for (const catalogue of catalogues.items) {
      const brand = brands.items.find(item => item.id === catalogue.brand?.id && item.status === "Active")
      const category = brand?.categories.find(item => item.id === catalogue.category?.id && item.isActive)
      if (!brand || !category) continue
      const products = await json<Paged<Ref & { designCode: string }>>(`/api/catalogue/clients/${client.id}/products?brandId=${brand.id}&categoryId=${category.id}&pageSize=1`)
      const product = products.items[0]
      if (product) { scope = { client, category, brand, product, catalogue }; break search }
    }
  }
  expect(scope, "a sample client with a brand, product and e-catalogue").toBeDefined()
})

test.afterAll(async () => {
  test.setTimeout(180_000)
  for (const kind of ["promo-codes", "discounted-ranges"]) {
    const left = await json<Paged<{ id: string }>>(`/api/marketing/${kind}?search=${run}&pageSize=100`).catch(() => ({ items: [], totalCount: 0 }))
    for (const item of left.items) await admin.delete(`/api/marketing/${kind}/${item.id}`)
  }
  const packages = await json<Paged<{ id: string }>>(`/api/billing/packages?search=${run}&pageSize=100`).catch(() => ({ items: [], totalCount: 0 }))
  for (const item of packages.items) await admin.delete(`/api/billing/packages/${item.id}`)
  await admin.dispose()
  await page.close()
  // Sign-in and refresh share 10 a minute per address; leave the next suite a full window.
  await waitForAuthWindow()
})

test.afterEach(async ({}, testInfo) => {
  await testInfo.attach("screen", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" })
})

test("ADM-OFR-001 Promo codes lists the promo codes the API returns", async () => {
  await page.goto("./")
  await signIn(page, accounts.admin, samplePassword)
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible()

  await open("offers")
  const listed = await json<Paged<{ code: string }>>("/api/marketing/promo-codes?pageSize=100")
  const table = page.getByRole("region", { name: "Promo codes", exact: true })
  await expect(table).toContainText(`${listed.items.length} ${listed.items.length === 1 ? "record" : "records"}`)
  for (const item of listed.items.slice(0, 5)) await expect(table).toContainText(item.code)
  await expect(page.getByRole("note")).toHaveCount(0)
})

test("ADM-OFR-002 Add promo code saves the discount, expiry and product it applies to", async () => {
  await page.getByRole("button", { name: "Add promo code" }).click()
  await page.getByLabel("Offer name").fill(promoName)
  await page.getByLabel("Expiry date").fill(nextYear)
  await page.getByLabel("Discount type").selectOption({ label: "Amount (₹)" })
  await page.getByLabel("Discount value").fill("250")
  await chooseScope()
  await page.getByLabel("Eligibility conditions").fill("Orders over ₹10,000")
  await page.getByRole("button", { name: "Save changes" }).click()

  await expect(page.getByText(new RegExp(`${promoName} saved \\(`))).toBeVisible()
  const saved = await json<{ name: string; discountType: string; discountValue: number; validTill: string; condition: string; status: string; client: Ref; product: Ref }>(`/api/marketing/promo-codes/${recordId()}`)
  expect(saved).toMatchObject({
    name: promoName, discountType: "Amount", discountValue: 250, validTill: nextYear, condition: "Orders over ₹10,000", status: "Active",
    client: { id: scope.client.id }, product: { id: scope.product.id },
  })
})

test("ADM-OFR-003 A second promo code with the same name for the client is refused", async () => {
  await open("offers")
  await page.getByRole("button", { name: "Add promo code" }).click()
  await page.getByLabel("Offer name").fill(promoName)
  await page.getByLabel("Expiry date").fill(nextYear)
  await page.getByLabel("Discount value").fill("5")
  await chooseScope()
  await page.getByRole("button", { name: "Save changes" }).click()

  await expect(page.getByRole("alert")).toContainText(promoName)
  expect((await json<Paged<unknown>>(`/api/marketing/promo-codes?search=${encodeURIComponent(promoName)}`)).totalCount).toBe(1)
  await page.getByRole("button", { name: "Cancel" }).click()
})

test("ADM-OFR-004 Edit details changes the discount; the client stays locked", async () => {
  const found = await json<Paged<{ id: string }>>(`/api/marketing/promo-codes?search=${encodeURIComponent(promoName)}`)
  const id = found.items[0]!.id
  await open(`offers?record=${id}`)
  await page.getByRole("button", { name: "Edit details" }).click()
  await expect(dropdown(/^Client/)).toBeDisabled()
  await page.getByLabel("Discount value").fill("300")
  await page.getByRole("button", { name: "Save changes" }).click()

  await expect(page.getByLabel("Promo codes details")).toContainText("₹300")
  expect((await json<{ discountValue: number }>(`/api/marketing/promo-codes/${id}`)).discountValue).toBe(300)
})

test("ADM-OFR-005 Remove promo code deletes it", async () => {
  const id = recordId()
  await page.getByRole("button", { name: "Remove promo code" }).click()
  await page.getByRole("button", { name: "Confirm removal" }).click()

  await expect(page.getByText(`${promoName} removed.`)).toBeVisible()
  expect((await admin.get(`/api/marketing/promo-codes/${id}`)).status()).toBe(404)
})

test("ADM-OFR-006 A discounted range needs its e-catalogue, then saves with it", async () => {
  await open("ranges")
  await page.getByRole("button", { name: "Add discounted range" }).click()
  await page.getByLabel("Offer name").fill(rangeName)
  await page.getByLabel("Expiry date").fill(nextYear)
  await page.getByLabel("Discount value").fill("15")
  await chooseScope()
  await page.getByRole("button", { name: "Save changes" }).click()
  await expect(page.getByRole("alert")).toContainText("Choose the e-catalogue of the range.")

  await dropdown(/^E-catalogue/).selectOption({ label: scope.catalogue.name })
  await page.getByRole("button", { name: "Save changes" }).click()
  await expect(page.getByText(new RegExp(`${rangeName} saved \\(`))).toBeVisible()
  const saved = await json<{ kind: string; discountType: string; discountValue: number; catalogue: Ref }>(`/api/marketing/discounted-ranges/${recordId()}`)
  expect(saved).toMatchObject({ kind: "DiscountedRange", discountType: "Percentage", discountValue: 15, catalogue: { id: scope.catalogue.id } })

  await page.getByRole("button", { name: "Remove discounted range" }).click()
  await page.getByRole("button", { name: "Confirm removal" }).click()
  await expect(page.getByText(`${rangeName} removed.`)).toBeVisible()
})

test("ADM-OFR-007 Package prices: add a package, switch it off, then remove it", async () => {
  await open("packages")
  await page.getByRole("button", { name: "Add package" }).click()
  await page.getByLabel("Package name").fill(packageName)
  await page.getByLabel("Price in ₹").fill("799")
  await page.getByLabel("Valid for (days)").fill("45")
  await page.getByRole("button", { name: "Save package" }).click()
  await expect(page.getByText(`${packageName} saved.`)).toBeVisible()
  const id = recordId()
  const listed = await json<Paged<{ id: string; price: number; validityDays: number; isActive: boolean }>>(`/api/billing/packages?search=${run}`)
  expect(listed.items.find(item => item.id === id)).toMatchObject({ price: 799, validityDays: 45, isActive: true })

  await page.getByRole("button", { name: "Edit package" }).click()
  await page.getByRole("checkbox", { name: /Active/ }).uncheck()
  const updated = page.waitForResponse(r => r.request().method() === "PUT" && r.url().includes("/api/billing/packages/"))
  await page.getByRole("button", { name: "Save package" }).click()
  expect((await updated).status()).toBe(200)
  await expect(page.getByLabel("Package details")).toContainText("Inactive")
  const inactive = await json<Paged<{ id: string }>>(`/api/billing/packages?search=${run}&isActive=false`)
  expect(inactive.items.map(item => item.id)).toContain(id)

  await page.getByRole("button", { name: "Remove package" }).click()
  await page.getByRole("button", { name: "Confirm removal" }).click()
  await expect(page.getByText(`${packageName} removed.`)).toBeVisible()
  expect((await json<Paged<unknown>>(`/api/billing/packages?search=${run}`)).totalCount).toBe(0)
})

test("ADM-OFR-008 These screens no longer say sample data; payments still does", async () => {
  for (const section of ["offers", "ranges", "packages"]) {
    await open(section)
    await expect(page.getByRole("note")).toHaveCount(0)
  }
  await open("payments")
  await expect(page.getByRole("note")).toContainText("Sample data.")
})

test("ADM-OFR-009 The session left no unexpected errors in the API log", async () => {
  expect(unexpectedServerErrors()).toEqual([])
})
