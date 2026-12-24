import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test"
import { accounts, apiAs, samplePassword, signIn, tinyPng, unexpectedServerErrors, waitForAuthWindow } from "../../support/qa"

// One QA session through products, categories, banners and e-catalogues on the real API.
// Every change made on screen is checked through the API. Products and banners it adds are
// removed again; categories and e-catalogues can't be deleted (the API has no delete), so
// they carry the run number.
test.describe.configure({ mode: "serial" })

const run = Date.now().toString().slice(-8)
const product = { name: `QA Oak ${run}`, designCode: `QA-${run}` }
const bannerName = `QA Banner ${run}`
const categoryName = `QA Category ${run}`
const catalogueName = `QA Catalogue ${run}`

type Paged<T> = { items: T[]; totalCount: number }
type Ref = { id: string; name: string; code: string }
type Brand = Ref & { status: string; categories: { id: string; name: string; isActive: boolean }[] }

let page: Page
let admin: APIRequestContext
let client: Ref
let brand: Brand
let productId = ""

const open = (hash: string) => page.evaluate(next => { location.hash = next }, hash)
async function json<T>(path: string): Promise<T> {
  const response = await admin.get(path)
  expect(response.status(), `GET ${path}`).toBe(200)
  return (await response.json()) as T
}
/** The image really loaded (not a broken-image icon). */
const loaded = (image: Locator) => expect.poll(() => image.evaluate(element => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage()
  admin = await apiAs(accounts.admin)
  // A sample client with an active brand in an active category: what a product needs.
  const clients = await json<Paged<Ref>>("/api/partners/clients?pageSize=100")
  for (const candidate of clients.items) {
    const brands = await json<Paged<Brand>>(`/api/catalogue/clients/${candidate.id}/brands?pageSize=100`)
    const usable = brands.items.find(item => item.status === "Active" && item.categories.some(category => category.isActive))
    if (usable) { client = candidate; brand = usable; break }
  }
  expect(brand, "a sample client with an active brand").toBeDefined()
})

test.afterAll(async () => {
  test.setTimeout(180_000)
  const products = await json<Paged<{ id: string }>>(`/api/catalogue/clients/${client.id}/products?search=${run}&pageSize=100`).catch(() => ({ items: [], totalCount: 0 }))
  for (const item of products.items) await admin.delete(`/api/catalogue/products/${item.id}`)
  const banners = await json<Paged<{ id: string }>>(`/api/catalogue/banners?search=${run}&pageSize=100`).catch(() => ({ items: [], totalCount: 0 }))
  for (const item of banners.items) await admin.delete(`/api/catalogue/banners/${item.id}`)
  await admin.dispose()
  await page.close()
  // Sign-in and refresh share 10 a minute per address; leave the next suite a full window.
  await waitForAuthWindow()
})

test.afterEach(async ({}, testInfo) => {
  await testInfo.attach("screen", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" })
})

test("ADM-CAT-001 Products lists the client's products from the API, with their images", async () => {
  await page.goto("./")
  await signIn(page, accounts.admin, samplePassword)
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible()

  await open("products")
  // Client > category > brand, as in the approved design.
  const category = brand.categories.find(item => item.isActive)!
  await page.getByLabel("Choose client").getByRole("button", { name: new RegExp(client.name) }).click()
  await page.getByLabel("Choose category").getByRole("button", { name: new RegExp(category.name) }).click()
  await page.getByLabel("Choose brand").getByRole("button", { name: new RegExp(brand.code) }).click()
  await expect(page.getByRole("heading", { name: `${brand.name} products` })).toBeVisible()
  const listed = await json<Paged<{ designCode: string }>>(`/api/catalogue/clients/${client.id}/products?categoryId=${category.id}&brandId=${brand.id}&pageSize=12`)
  const table = page.getByRole("region", { name: "Products", exact: true })
  await expect(page.getByText("surfaces in your catalogue")).toContainText(String(listed.totalCount))
  for (const item of listed.items.slice(0, 5)) await expect(table).toContainText(item.designCode)
  if (listed.items.length) await loaded(table.locator("img").first())
  await expect(page.getByRole("note")).toHaveCount(0)
})

test("ADM-CAT-002 Add product uploads the image and saves the product", async () => {
  const category = brand.categories.find(item => item.isActive)!
  await page.getByRole("button", { name: "Add product" }).click()
  await page.getByLabel("Name", { exact: true }).fill(product.name)
  await page.getByLabel("Design ID").fill(product.designCode)
  // Added from inside Client > Category > Brand: those three are view only.
  await expect(page.getByLabel("Category", { exact: true })).toHaveValue(category.name)
  await expect(page.getByLabel("Category", { exact: true })).not.toBeEditable()
  await expect(page.getByLabel("Brand", { exact: true })).toHaveValue(brand.name)
  await expect(page.getByLabel("Brand", { exact: true })).not.toBeEditable()
  await page.getByText("Choose finishes").click()
  await page.getByLabel(/^Matt/).check()
  await page.getByLabel(/^Suede/).check()
  // "Add new finish" adds a name to the list and ticks it for this product.
  await page.getByRole("button", { name: "Add new finish" }).click()
  await page.getByLabel("New finish name").fill("Walnut texture")
  await page.getByLabel("New finish name").press("Enter")
  await expect(page.getByLabel("Walnut texture")).toBeChecked()
  await page.getByLabel("Available Qty").fill("40")
  await page.getByLabel("Image 1", { exact: true }).setInputFiles({ name: "oak.png", mimeType: "image/png", buffer: tinyPng })
  await page.getByRole("button", { name: "Save changes" }).click()

  await expect(page.getByText(`Product ${product.name} created.`)).toBeVisible()
  productId = new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get("record") ?? ""
  const saved = await json<{ name: string; designCode: string; finishes: string[]; quantity: number; status: string; brand: Ref; category: Ref; imageUrl: string }>(`/api/catalogue/products/${productId}`)
  expect(saved).toMatchObject({ name: product.name, designCode: product.designCode, finishes: ["Matt", "Suede", "Walnut texture"], quantity: 40, status: "Draft", brand: { id: brand.id }, category: { id: category.id } })
  await loaded(page.getByRole("img", { name: `${product.name} design` }))
})

test("ADM-CAT-003 Edit product publishes it", async () => {
  await page.getByRole("button", { name: "Edit product" }).click()
  await page.getByLabel("Status").selectOption("Published")
  await page.getByRole("button", { name: "Save changes" }).click()

  await expect(page.getByLabel("Product details")).toContainText("Published")
  expect((await json<{ status: string }>(`/api/catalogue/products/${productId}`)).status).toBe("Published")
})

test("ADM-CAT-004 A taken design code is refused with the API's message", async () => {
  const category = brand.categories.find(item => item.isActive)!
  await open(`products?client=${client.id}&category=${category.id}&brand=${brand.id}`)
  await page.getByRole("button", { name: "Add product" }).click()
  await page.getByLabel("Name", { exact: true }).fill(`${product.name} copy`)
  await page.getByLabel("Design ID").fill(product.designCode)
  await page.getByLabel("Image 1", { exact: true }).setInputFiles({ name: "oak.png", mimeType: "image/png", buffer: tinyPng })
  await page.getByRole("button", { name: "Save changes" }).click()

  await expect(page.getByRole("alert")).toContainText(product.designCode)
  const found = await json<Paged<unknown>>(`/api/catalogue/clients/${client.id}/products?search=${encodeURIComponent(product.designCode)}`)
  expect(found.totalCount).toBe(1)
  await page.getByRole("button", { name: "Cancel" }).click()
})

test("ADM-CAT-005 Remove product takes it out of the client's catalogue", async () => {
  const category = brand.categories.find(item => item.isActive)!
  await open(`products?client=${client.id}&category=${category.id}&brand=${brand.id}&record=${productId}`)
  await page.getByRole("button", { name: "Remove product" }).click()
  await page.getByRole("button", { name: "Confirm removal" }).click()

  await expect(page.getByText(`Product ${product.name} deleted.`)).toBeVisible()
  const found = await json<Paged<unknown>>(`/api/catalogue/clients/${client.id}/products?search=${encodeURIComponent(product.designCode)}`)
  expect(found.totalCount).toBe(0)
})

test("ADM-CAT-006 Product categories: no Platform tab; a category is added, renamed and removed from the Brand form's Product Category list", async () => {
  await open("products")
  await expect(page.getByRole("navigation", { name: "Platform pages" }).getByRole("link", { name: "Product categories" })).toHaveCount(0)

  await open(`brand-management?client=${client.id}`)
  await page.getByRole("button", { name: "Add New Brand" }).click()
  await page.getByRole("button", { name: /^Choose product category/ }).click()
  await page.getByRole("button", { name: "Add new category" }).click()
  await page.getByLabel("New category name").fill(categoryName)
  await page.getByRole("button", { name: "Add item" }).click()
  await expect(page.locator(".checkbox-dropdown-toggle")).toHaveText(categoryName)
  await expect(page.getByText(`${categoryName} · Category thumbnail`)).toBeVisible()

  const all = await json<{ id: string; name: string; isActive: boolean }[]>("/api/catalogue/categories?includeInactive=true")
  expect(all.find(item => item.name === categoryName)).toMatchObject({ isActive: true })

  // A spelling mistake is fixed with the pencil, in the same list.
  const fixed = `${categoryName} fixed`
  await page.getByRole("button", { name: `Edit ${categoryName}` }).click()
  await page.getByLabel(`Rename ${categoryName}`).fill(fixed)
  await page.getByRole("button", { name: "Save", exact: true }).click()
  await expect(page.getByRole("radio", { name: fixed })).toBeVisible()
  expect((await json<{ name: string }[]>("/api/catalogue/categories")).map(item => item.name)).toContain(fixed)

  // A category in use is refused with the reason; an unused one is removed from the list with the bin.
  const used = all.find(item => item.isActive && item.name === "Laminates")!
  await page.getByRole("button", { name: `Delete ${used.name}` }).click()
  await page.getByRole("button", { name: "Remove", exact: true }).click()
  await expect(page.getByText(/is used by a brand or product/)).toBeVisible()
  await page.getByRole("button", { name: `Delete ${fixed}` }).click()
  await page.getByRole("button", { name: "Remove", exact: true }).click()
  await expect(page.getByText(`${fixed} is removed.`)).toBeVisible()
  await expect(page.getByRole("radio", { name: fixed })).toHaveCount(0)
  expect((await json<{ name: string }[]>("/api/catalogue/categories")).map(item => item.name)).not.toContain(fixed)
})

test("ADM-CAT-007 Banners: an outside link is refused; a banner with an image is saved, then removed", async () => {
  await open("banners")
  await page.getByRole("button", { name: "Add banner" }).click()
  await page.getByLabel("Name", { exact: true }).fill(bannerName)
  await page.getByLabel("Display order").fill("9")
  await page.getByLabel("Destination", { exact: true }).fill("https://example.com")
  await page.getByLabel("Banner image").setInputFiles({ name: "banner.png", mimeType: "image/png", buffer: tinyPng })
  await page.getByRole("button", { name: "Save changes" }).click()
  await expect(page.getByRole("alert")).toContainText("Use an internal storefront link")

  await page.getByLabel("Destination", { exact: true }).fill("#catalogue")
  await page.getByRole("button", { name: "Save changes" }).click()
  await expect(page.getByText(`Banner ${bannerName} created.`)).toBeVisible()
  const saved = await json<Paged<{ name: string; sequence: number; link: string; status: string }>>(`/api/catalogue/banners?search=${run}`)
  expect(saved.items[0]).toMatchObject({ name: bannerName, sequence: 9, link: "#catalogue", status: "Draft" })
  await loaded(page.getByRole("img", { name: `${bannerName} banner` }))

  await page.getByRole("button", { name: "Remove banner" }).click()
  await page.getByRole("button", { name: "Confirm removal" }).click()
  await expect(page.getByText(`Banner ${bannerName} deleted.`)).toBeVisible()
  expect((await json<Paged<unknown>>(`/api/catalogue/banners?search=${run}`)).totalCount).toBe(0)
})

test("ADM-CAT-008 Upload e-catalogue saves the PDF for the client's brand", async () => {
  const category = brand.categories.find(item => item.isActive)!
  await open("catalogues")
  await page.getByRole("combobox", { name: /^Client/ }).selectOption({ value: client.id })
  await page.getByLabel("Product Category").selectOption({ label: category.name })
  await page.getByRole("combobox", { name: /^Brand/ }).selectOption({ label: `${brand.name} (${brand.code})` })
  const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n")
  await page.getByLabel("Upload File").setInputFiles({ name: `${catalogueName}.pdf`, mimeType: "application/pdf", buffer: pdf })
  await page.getByRole("button", { name: "Upload e-catalogue" }).click()

  const message = page.getByText(/ uploaded \(CAT-/)
  await expect(message).toBeVisible()
  const code = /\((CAT-[^)]+)\)/.exec((await message.textContent()) ?? "")![1]!
  const listed = await json<Paged<{ code: string; name: string; brand: Ref; category: Ref }>>(`/api/catalogue/clients/${client.id}/e-catalogues?pageSize=100`)
  const saved = listed.items.find(item => item.code === code)
  expect(saved).toMatchObject({ brand: { id: brand.id }, category: { id: category.id } })
  // Every uploaded catalogue is listed below the form, with its client.
  await expect(page.getByRole("region", { name: "E-catalogues", exact: true })).toContainText(saved!.name)
})

test("ADM-CAT-009 The catalogue screens no longer say sample data", async () => {
  for (const section of ["products", "banners", "catalogues"]) {
    await open(section)
    await expect(page.getByRole("note")).toHaveCount(0)
  }
})

test("ADM-CAT-010 Import CSV: the template has every Add product field, and a filled one creates the products", async () => {
  const category = brand.categories.find(item => item.isActive)!
  await open(`products?client=${client.id}&category=${category.id}&brand=${brand.id}`)
  await page.getByRole("button", { name: "Import CSV" }).click()
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download CSV template" }).click()])
  const stream = await download.createReadStream()
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(chunk as Buffer)
  expect(Buffer.concat(chunks).toString("utf8").split(/\r?\n/)[0]).toBe(
    '"name","designCode","quantity","discountApplicable","discountType","discountValue","dimensions","finishes","description","thumbnail","image","fullSheet","status"')

  const names = [`${run} import oak`, `${run} import marble`]
  const csv = [
    "name,designCode,quantity,discountApplicable,discountType,discountValue,dimensions,finishes,description,thumbnail,image,fullSheet,status",
    `${names[0]},${run}-IM1,25,No,,,8 x 4 ft,Matt;Suede,Imported oak,oak-close.png,oak.png,oak-full.png,Draft`,
    `${names[1]},${run}-IM2,,Yes,Percentage,15,,Gloss,,,marble.png,,Published`,
  ].join("\n")
  await page.getByLabel("Products CSV").setInputFiles({ name: "products.csv", mimeType: "text/csv", buffer: Buffer.from(csv) })
  await page.getByLabel("Product images").setInputFiles(["oak", "oak-close", "oak-full", "marble"].map(name => ({ name: `${name}.png`, mimeType: "image/png", buffer: tinyPng })))
  await page.getByRole("button", { name: "Import products" }).click()
  await expect(page.getByText("2 of 2 products imported.")).toBeVisible()

  const found = await json<Paged<{ id: string; name: string }>>(`/api/catalogue/clients/${client.id}/products?search=${encodeURIComponent(`${run} import`)}&pageSize=10`)
  expect(found.totalCount).toBe(2)
  const oak = await json<{ quantity: number; finishes: string[]; status: string; discount: unknown; thumbnailUrl: string | null; fullSheetUrl: string | null }>(`/api/catalogue/products/${found.items.find(item => item.name === names[0])!.id}`)
  expect(oak).toMatchObject({ quantity: 25, finishes: ["Matt", "Suede"], status: "Draft" })
  expect(oak.thumbnailUrl).toBeTruthy()
  expect(oak.fullSheetUrl).toBeTruthy()
  const marble = await json<{ discountType: string; discountValue: number; status: string }>(`/api/catalogue/products/${found.items.find(item => item.name === names[1])!.id}`)
  expect(marble).toMatchObject({ discountType: "Percentage", discountValue: 15, status: "Published" })
})

test("ADM-CAT-011 The session left no unexpected errors in the API log", async () => {
  expect(unexpectedServerErrors()).toEqual([])
})
