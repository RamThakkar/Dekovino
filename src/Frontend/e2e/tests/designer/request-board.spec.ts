import { expect, test, type APIRequestContext, type Page } from "@playwright/test"
import { accounts, apiAs, guestApi, openAccountMenu, serverLog, serverLogPath, signIn, samplePassword, tinyPng, unexpectedServerErrors } from "../../support/qa"

// One designer's session, in order: sign-in, the work desk, then a request the admin
// assigned is worked from start to return in the browser, and the API confirms each step.
test.describe.configure({ mode: "serial" })

let page: Page
let admin: APIRequestContext
let requestId = ""
let code = ""
const title = `E2E feature wall ${Date.now()}`
const signInHeading = () => page.getByRole("heading", { name: "Sign in to your desk" })
const board = () => page.getByRole("region", { name: `Request ${code}` })
const asAdmin = async () => (await (await admin.get(`/api/engagement/design-requests/${requestId}`)).json()) as {
  status: string; isReadyToReturn: boolean; hasResultImage: boolean; startedAtUtc: string | null
  hotspots: { name: string; surfaceType?: string | null; points: unknown[]; holes?: unknown[][] | null; suggestedProductIds: string[]; pickProductId: string | null }[]
}
let design = { id: "", name: "", designCode: "" }

/** Uploads a file through the API's upload ticket and returns its key. */
async function upload(api: APIRequestContext, purpose: string, name: string) {
  const ticket = await api.post("/api/files/uploads", { data: { purpose, fileName: name, contentType: "image/png", sizeBytes: tinyPng.length } })
  expect(ticket.status(), await ticket.text()).toBe(200)
  const { uploadKey, url, method, headers } = (await ticket.json()) as { uploadKey: string; url: string; method: string; headers: Record<string, string> }
  const sent = await api.fetch(url, { method, headers, data: tinyPng })
  expect(sent.ok(), `upload ${sent.status()}`).toBe(true)
  return uploadKey
}

test.beforeAll(async ({ browser }) => {
  // The admin raises a request for a walk-in customer and assigns it to the sample designer.
  admin = await apiAs(accounts.admin)
  const designers = (await (await admin.get(`/api/access/designers?search=${encodeURIComponent(accounts.designer)}`)).json()) as { items: { id: string }[] }
  const designerId = designers.items[0]?.id
  expect(designerId, "the sample designer exists").toBeTruthy()
  // The walk-in customer's room photo, so the designer can mark hotspots on it.
  const photo = await upload(admin, "design-reference", "walk-in-room.png")
  const created = await admin.post("/api/engagement/design-requests", {
    data: { title, brief: "Warm oak slats behind the TV.", customerName: "E2E Walk-in", customerMobile: null, packageId: null, referenceImageUploadKey: photo, customerUserId: null },
  })
  expect(created.status()).toBe(201)
  ;({ id: requestId, code } = (await created.json()) as { id: string; code: string })
  expect((await admin.put(`/api/engagement/design-requests/${requestId}/designer`, { data: { designerId } })).status()).toBe(200)
  // A storefront design to suggest on the hotspot.
  const products = (await (await admin.get("/api/store/products?pageSize=1")).json()) as { items: { id: string; name: string; designCode: string }[] }
  expect(products.items[0], "a published design").toBeDefined()
  design = products.items[0]!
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
  await expect(page.getByText("DESIGNER WORKSPACE", { exact: true })).toBeVisible()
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

test("DSG-UI-012 The designer marks an area on the room photo, with a type and a suggested design", async () => {
  await board().getByRole("button", { name: "Create Hotspot" }).click()
  const editor = page.getByRole("region", { name: "Room hotspots" })
  await expect(editor).toBeVisible()
  await editor.getByRole("button", { name: "Draw polygon" }).click()
  const stage = editor.getByAltText(`The customer's room photo for ${code}`).locator("..")
  const box = (await stage.boundingBox())!
  for (const [x, y] of [[0.2, 0.2], [0.7, 0.2], [0.7, 0.7], [0.2, 0.7]]) await stage.click({ position: { x: box.width * x!, y: box.height * y! } })
  await editor.getByRole("button", { name: "Complete polygon" }).click()
  // A clock on the wall stays as the photo: Exclude area cuts it out of the selected polygon.
  await editor.getByRole("button", { name: "Exclude area" }).click()
  await expect(editor.getByRole("status")).toContainText("Excluding")
  for (const [x, y] of [[0.4, 0.35], [0.5, 0.35], [0.5, 0.45], [0.4, 0.45]]) await stage.click({ position: { x: box.width * x!, y: box.height * y! } })
  await editor.getByRole("button", { name: "Complete polygon" }).click()
  await expect(editor.getByRole("list", { name: "Excluded areas" }).getByRole("listitem")).toHaveCount(1)
  await editor.getByLabel("Name").fill("TV wall")
  await editor.getByLabel("Surface type (optional)").fill("Wall panel")
  await editor.getByLabel("Suggest a design").fill(design.designCode)
  await editor.getByRole("list", { name: "Designs found" }).getByRole("button").filter({ hasText: design.designCode }).first().click()
  await expect(editor.getByRole("button", { name: "Designer's pick" })).toBeVisible()

  const saved = page.waitForResponse(r => r.url().endsWith(`/api/designer/design-requests/${requestId}/hotspots`))
  await editor.getByRole("button", { name: "Save draft" }).click()
  expect((await saved).status()).toBe(200)
  await expect(page.getByText("Draft saved: 1 area.")).toBeVisible()
  const [hotspot] = (await asAdmin()).hotspots
  expect(hotspot).toMatchObject({ name: "TV wall", surfaceType: "Wall panel", suggestedProductIds: [design.id], pickProductId: design.id })
  expect(hotspot!.points).toHaveLength(4)
  expect(hotspot!.holes).toHaveLength(1)
  expect(hotspot!.holes![0]).toHaveLength(4)
})

test("DSG-UI-007 Publish to customer completes the request in one step", async () => {
  const published = page.waitForResponse(r => r.url().endsWith(`/api/designer/design-requests/${requestId}/publish`))
  await page.getByRole("region", { name: "Room hotspots" }).getByRole("button", { name: "Publish to customer" }).click()

  expect((await published).status()).toBe(200)
  await expect(page.getByText("Published to E2E Walk-in. They get a WhatsApp message and an email.")).toBeVisible()
  await page.getByRole("button", { name: "Back to request" }).click()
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

test("DSG-UI-013 Scene library: a new room is drawn, published for every visitor, then taken off", async () => {
  const name = `E2E kitchen ${Date.now()}`
  await page.evaluate(() => { location.hash = "scenes" })
  await page.getByRole("button", { name: "New room" }).click()
  const form = page.getByRole("form", { name: "New room" })
  await form.getByLabel("Room name").fill(name)
  await form.getByLabel("Room type").fill("Kitchen")
  await form.getByLabel("Room photo").setInputFiles({ name: "kitchen.png", mimeType: "image/png", buffer: tinyPng })
  await form.getByRole("button", { name: "Next: draw areas" }).click()

  const editor = page.getByRole("region", { name: "Room hotspots" })
  await expect(editor).toBeVisible()
  const stage = editor.getByAltText(`${name} room photo`).locator("..")
  // Position on the page (not the screen), so the browser scrolling to the photo doesn't count as movement.
  const onPage = async () => { const b = (await stage.boundingBox())!; const y = await page.evaluate(() => scrollY + (document.getElementById("main-content")?.scrollTop ?? 0)); return { x: b.x, y: Math.round(b.y + y), width: b.width, height: b.height } }
  const box = (await stage.boundingBox())!
  const placed = await onPage()
  await editor.getByRole("button", { name: "Draw polygon" }).click()
  // Drawing must never move or resize the photo (it used to jump when the hint line appeared).
  for (const [x, y] of [[0.2, 0.1], [0.8, 0.1], [0.8, 0.3], [0.2, 0.3]]) {
    await stage.click({ position: { x: box.width * x!, y: box.height * y! } })
    expect(await onPage()).toEqual(placed)
  }
  await editor.getByRole("button", { name: "Complete polygon" }).click()
  await editor.getByLabel("Name").fill("Upper cabinet 1")
  await editor.getByLabel("Surface type (optional)").fill("Upper cabinet")
  await editor.getByRole("button", { name: "Publish" }).click()
  await expect(page.getByText(`${name} is published: customers can try designs on it now.`)).toBeVisible()

  // Every visitor sees it: the storefront's list needs no sign-in.
  const guest = await guestApi()
  const store = async () => (await (await guest.get("/api/store/scenes")).json()) as { name: string; hotspots: { name: string; surfaceType: string | null }[] }[]
  expect((await store()).find(scene => scene.name === name)?.hotspots).toEqual([expect.objectContaining({ name: "Upper cabinet 1", surfaceType: "Upper cabinet" })])

  // HSP-027: renaming an area of a published room replaces it on the storefront; the old name does not stay beside the new one.
  await editor.getByLabel("Name").fill("Upper cabinet renamed")
  // Wait for the save itself: the first publish's message may still be on screen.
  const saved = page.waitForResponse(response => response.url().includes("/api/designer/scenes/") && response.request().method() === "POST" && response.url().endsWith("/publish"))
  await editor.getByRole("button", { name: "Save and keep published" }).click()
  expect((await saved).ok()).toBe(true)
  expect((await store()).find(scene => scene.name === name)?.hotspots.map(item => item.name)).toEqual(["Upper cabinet renamed"])
  await page.reload()
  await expect(page.getByRole("region", { name: "Room hotspots" }).getByRole("list", { name: "Hotspots" }).getByRole("listitem")).toHaveCount(1)

  await page.getByRole("button", { name: "Unpublish" }).click()
  await expect(page.getByText(`${name} is no longer on the storefront.`)).toBeVisible()
  expect((await store()).some(scene => scene.name === name)).toBe(false)
  await guest.dispose()
  await page.evaluate(id => { location.hash = `designs?request=${id}` }, requestId)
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
  // The sign-in worked but the account is for another app: the form stays, with a message (no 403 page).
  await expect(page.getByRole("alert")).toContainText("can't open")
  await expect(signInHeading()).toBeVisible()
})

test("DSG-UI-011 The API logged no unexpected errors during the run", async () => {
  test.skip(!serverLogPath, "E2E_API_LOG is not set, so the API log can't be read.")
  expect(serverLog()).not.toBe("")
  expect(unexpectedServerErrors()).toEqual([])
})
