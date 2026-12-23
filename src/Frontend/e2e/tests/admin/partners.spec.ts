import { expect, test, type APIRequestContext, type Page } from "@playwright/test"
import { accounts, apiAs, samplePassword, signIn, tinyPng, unexpectedServerErrors, waitForAuthWindow } from "../../support/qa"

// One QA session through client, brand and dealer management on the real API: every change
// made on screen is checked through the API afterwards. The records it creates carry a run
// number, and the session removes them again at the end.
test.describe.configure({ mode: "serial" })

const run = Date.now().toString().slice(-8)
const company = { name: `QA Surfaces ${run}`, email: `qa.client.${run}@sample.dekovino.local`, password: `Qa-Client-${run}!` }
const brandName = `QA Gloss ${run}`
const dealer = { name: `QA Interiors ${run}`, mobile: `+9197${run}` }
const imported = [`QA Import A ${run}`, `QA Import B ${run}`]
const nextYear = `${new Date().getFullYear() + 1}-12-31`

let page: Page
let admin: APIRequestContext
let clientId = ""

type Client = { id: string; name: string; email: string; gst: string | null; status: string; accessValidTill: string | null; hasSignIn: boolean; idProofUrl: string | null }
type Paged<T> = { items: T[]; totalCount: number }

const open = (hash: string) => page.evaluate(next => { location.hash = next }, hash)
async function json<T>(path: string): Promise<T> {
  const response = await admin.get(path)
  expect(response.status(), `GET ${path}`).toBe(200)
  return (await response.json()) as T
}
const client = () => json<Client>(`/api/partners/clients/${clientId}`)
async function moreActions(item: string) {
  await page.getByRole("button", { name: "More actions" }).click()
  await page.getByRole("menuitem", { name: item }).click()
}

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage()
  admin = await apiAs(accounts.admin)
})

test.afterAll(async () => {
  test.setTimeout(180_000)
  // Leave the sample data as it was, even when a case failed half-way.
  const leftovers = await json<Paged<{ id: string }>>(`/api/partners/clients?search=${run}&pageSize=100`).catch(() => ({ items: [], totalCount: 0 }))
  for (const item of leftovers.items) {
    const dealers = await json<Paged<{ id: string }>>(`/api/partners/clients/${item.id}/dealers?pageSize=100`).catch(() => ({ items: [], totalCount: 0 }))
    for (const d of dealers.items) await admin.delete(`/api/partners/dealers/${d.id}`)
    await admin.delete(`/api/partners/clients/${item.id}`)
  }
  await admin.dispose()
  await page.close()
  // This suite signs in four times (the admin twice, the new client twice).
  await waitForAuthWindow()
})

test.afterEach(async ({}, testInfo) => {
  await testInfo.attach("screen", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" })
})

test("ADM-PRT-001 Manage clients lists the clients the API returns", async () => {
  await page.goto("./")
  await signIn(page, accounts.admin, samplePassword)
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible()

  const listed = page.waitForResponse(r => r.url().includes("/api/partners/clients?") && r.request().method() === "GET")
  await open("clients")
  const data = (await (await listed).json()) as Paged<{ code: string }>

  const table = page.getByRole("region", { name: "Clients", exact: true })
  await expect(table).toContainText(`${data.totalCount} ${data.totalCount === 1 ? "record" : "records"}`)
  for (const item of data.items.slice(0, 5)) await expect(table).toContainText(item.code)
  await expect(page.getByRole("note")).toHaveCount(0)
})

test("ADM-PRT-002 Onboarding a client needs every field, saves the record and a working sign-in", async () => {
  await open("onboard-clients")
  await page.getByLabel("Company name").fill(company.name)
  await page.getByLabel("Login email").fill(company.email)
  // Saving with fields empty outlines them in red and sends nothing.
  await page.getByRole("button", { name: "Save client" }).click()
  await expect(page.getByLabel("GST number")).toHaveAttribute("aria-invalid", "true")
  await expect(page.getByText("GST number is required.")).toBeVisible()
  await expect(page.getByLabel("ID proof")).toHaveCount(0)
  await page.getByLabel("GST number").fill("27AAPFU0939F1ZV")
  await page.getByLabel("Enquiry contact number").fill("9876543210")
  await page.getByLabel("Sales contact number").fill("9876543211")
  await page.getByLabel("Access end date").fill(nextYear)
  await page.getByLabel("Password", { exact: true }).fill(company.password)
  await page.getByLabel("Confirm password").fill(company.password)
  const saved = page.waitForResponse(r => r.url().endsWith("/api/partners/clients") && r.request().method() === "POST")
  await page.getByRole("button", { name: "Save client" }).click()

  expect((await saved).status()).toBe(201)
  await expect(page.getByText(`Client ${company.name} created.`)).toBeVisible()
  await expect(page.getByRole("heading", { name: company.name, exact: true })).toBeVisible()
  clientId = new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get("record") ?? ""

  const record = await client()
  expect(record).toMatchObject({ name: company.name, email: company.email, hasSignIn: true, status: "Active" })
  const asClient = await apiAs(company.email, company.password)
  await asClient.dispose()
})

test("ADM-PRT-003 Edit details changes the saved record", async () => {
  await page.getByRole("button", { name: "Edit details" }).click()
  await page.getByLabel("GST number").fill("27AAPFU0939F1ZV")
  await page.getByRole("button", { name: "Save client" }).click()

  await expect(page.getByLabel("Client details")).toContainText("27AAPFU0939F1ZV")
  expect((await client()).gst).toBe("27AAPFU0939F1ZV")
})

test("ADM-PRT-004 Revoke, restore and renew change the client's access", async () => {
  await moreActions("Revoke access")
  await expect(page.getByText(`${company.name}'s access is revoked.`)).toBeVisible()
  await expect.poll(async () => (await client()).status).toBe("Revoked")

  await moreActions("Restore access")
  await expect(page.getByText(`${company.name}'s access is restored.`)).toBeVisible()
  await expect.poll(async () => (await client()).status).toBe("Active")

  await moreActions("Renew Activation")
  await page.getByLabel("New access end date").fill(nextYear)
  await page.getByRole("button", { name: "Renew Activation", exact: true }).click()
  await expect(page.getByText(`${company.name}'s access is renewed until ${nextYear}.`)).toBeVisible()
  expect((await client()).accessValidTill).toBe(nextYear)
})

test("ADM-PRT-005 A weak password is refused with the API's reason; a strong one signs in", async () => {
  await moreActions("Set/reset password")
  await page.getByLabel("New password").fill("short")
  await page.getByLabel("Confirm password").fill("short")
  await page.getByRole("button", { name: "Save password" }).click()
  await expect(page.getByRole("alert")).toContainText(/12/)

  const strong = `Qa-Reset-${run}!`
  await page.getByLabel("New password").fill(strong)
  await page.getByLabel("Confirm password").fill(strong)
  await page.getByRole("button", { name: "Save password" }).click()
  await expect(page.getByText(`${company.name}'s password is set.`, { exact: false })).toBeVisible()
  const asClient = await apiAs(company.email, strong)
  await asClient.dispose()
})

test("ADM-PRT-006 Brand Management registers a brand with a thumbnail and activates it", async () => {
  await open(`brand-management?client=${clientId}`)
  await page.getByRole("button", { name: "Add New Brand" }).click()
  await page.getByLabel("Brand Name *").fill(brandName)
  await page.getByLabel("Brand Access Validity Date *").fill(nextYear)
  await page.getByRole("button", { name: "Choose the product category" }).click()
  // A single choice: radio buttons, and the list closes once one is picked.
  await expect(page.locator(".checkbox-dropdown-panel input[type=checkbox]")).toHaveCount(0)
  await page.locator(".checkbox-dropdown-panel input[type=radio]").first().check()
  await expect(page.locator(".checkbox-dropdown-panel")).toBeHidden()
  // The chosen category's shared picture, separate from the brand thumbnail.
  await page.locator("#category-thumbnail-upload").setInputFiles({ name: "category.png", mimeType: "image/png", buffer: tinyPng })
  await page.getByLabel("Thumbnail Image").setInputFiles({ name: "thumb.png", mimeType: "image/png", buffer: tinyPng })
  await page.getByRole("button", { name: "Save Brand" }).click()
  await expect(page.getByText(new RegExp(`${brandName} added \\(BRD-`))).toBeVisible()

  const row = page.locator("tr", { has: page.getByRole("button", { name: brandName, exact: true }) })
  await row.getByRole("button", { name: /^(Activate|Renew)$/ }).click()
  await page.getByLabel(/access until/).fill(nextYear)
  await page.getByRole("button", { name: "Save access" }).click()
  await expect(page.getByText(new RegExp(`${brandName} access is active until`))).toBeVisible()

  const brands = await json<Paged<{ name: string; status: string; accessValidTill: string; thumbnailUrl: string | null }>>(`/api/catalogue/clients/${clientId}/brands`)
  expect(brands.items.find(b => b.name === brandName)).toMatchObject({ status: "Active", accessValidTill: nextYear })
  expect(brands.items.find(b => b.name === brandName)?.thumbnailUrl).not.toBeNull()
  const pictured = (await json<{ thumbnailUrl?: string | null }[]>("/api/catalogue/categories")).filter(category => category.thumbnailUrl)
  expect(pictured.length, "the category picture was saved").toBeGreaterThan(0)
})

test("ADM-PRT-007 Add dealer saves a dealer with the client's brand", async () => {
  await open(`dealers?client=${clientId}`)
  await expect(page.getByRole("heading", { name: `${company.name} dealers`, exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Add dealer" }).click()
  await page.getByLabel("Dealer name").fill(dealer.name)
  await page.getByLabel("Login mobile number").fill(dealer.mobile)
  await page.getByLabel("Service pincodes").fill("380009, 380015")
  await page.getByRole("checkbox", { name: new RegExp(brandName) }).check()
  await page.getByLabel("Password", { exact: true }).fill(company.password)
  await page.getByLabel("Confirm password").fill(company.password)
  await page.getByRole("button", { name: "Save dealer" }).click()
  await expect(page.getByText(`Dealer ${dealer.name} created.`)).toBeVisible()

  const dealers = await json<Paged<{ name: string; mobile: string; brands: { name: string }[]; servicePincodes: string[] }>>(`/api/partners/clients/${clientId}/dealers`)
  expect(dealers.items).toHaveLength(1)
  expect(dealers.items[0]).toMatchObject({ name: dealer.name, servicePincodes: ["380009", "380015"], brands: [{ name: brandName }] })
})

test("ADM-PRT-008 Import clients CSV creates every row", async () => {
  await open("clients")
  const csv = `name,email,gst,validTill\n${imported.map((name, i) => `${name},qa.import.${i}.${run}@sample.dekovino.local,27AAPFU0939F1ZV,${nextYear}`).join("\n")}\n`
  await page.getByLabel("Import clients CSV").setInputFiles({ name: "clients.csv", mimeType: "text/csv", buffer: Buffer.from(csv) })
  await expect(page.getByText(/^Imported 2 clients: /)).toBeVisible()

  const found = await json<Paged<{ name: string }>>(`/api/partners/clients?search=${encodeURIComponent(`QA Import`)}&pageSize=100`)
  for (const name of imported) expect(found.items.map(item => item.name)).toContain(name)
})

test("ADM-PRT-009 A client with dealers can't be removed; after its dealer, it can", async () => {
  await open(`clients?record=${clientId}`)
  await moreActions("Remove record")
  await page.getByRole("button", { name: "Confirm removal" }).click()
  await expect(page.getByRole("alert")).toContainText("Remove or reassign this client's dealers")
  expect((await admin.get(`/api/partners/clients/${clientId}`)).status()).toBe(200)

  await open(`dealers?client=${clientId}`)
  await page.getByRole("button", { name: `View details for ${dealer.name}` }).click()
  await moreActions("Remove record")
  await page.getByRole("button", { name: "Confirm removal" }).click()
  await expect(page.getByText(`Dealer ${dealer.name} deleted.`)).toBeVisible()

  await open(`clients?record=${clientId}`)
  await moreActions("Remove record")
  await page.getByRole("button", { name: "Confirm removal" }).click()
  await expect(page.getByText(`Client ${company.name} deleted.`)).toBeVisible()
  await expect(page.getByRole("region", { name: "Clients", exact: true })).toBeVisible()
  expect((await admin.get(`/api/partners/clients/${clientId}`)).status()).toBe(404)
})

test("ADM-PRT-010 The partner screens show no sample-data note", async () => {
  await open("clients")
  await expect(page.getByRole("note")).toHaveCount(0)
})

test("ADM-PRT-011 The session left no unexpected errors in the API log", async () => {
  expect(unexpectedServerErrors()).toEqual([])
})
