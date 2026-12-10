// Builds the staging data set from the approved prototype (the app on Vercel, commit f8f18aa):
//   src/Backend/Hosts/Dekovino.Api/Database/SampleData/prototype/prototype-data.json
//   src/Backend/Hosts/Dekovino.Api/Database/SampleData/prototype/files/...   (its images and PDFs)
// The API loads it into an empty staging database (SampleData:Set = "prototype"), through the same
// services the screens use, and uploads every file to S3.
//
//   git worktree add ../proto f8f18aa --detach
//   node scripts/sample-data/build-prototype-data.mjs ../proto
//
// Sources: the prototype's catalogue-seed.json (68 supplied samples, 31 brands, 10 categories,
// PDFs), mock-data.js (rooms with their surfaces, the storefront offer), verified-catalogue.js
// (the brand ranges on Explore Products) and prototype-records.json (the clients, dealers,
// orders, enquiries, designs and offers its admin, client and designer apps hold in the browser).
// The prototype's dates are around 17 Nov 2026; they are kept relative to that day, so the data
// looks the same whenever it is loaded.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import vm from "node:vm"

const here = dirname(fileURLToPath(import.meta.url))
const repo = resolve(here, "../..")
const proto = resolve(process.argv[2] ?? join(repo, "../proto"))
const web = join(proto, "src/Frontend/apps/customer-web")
const requests = join(proto, "src/Frontend/apps/designer-web/public/assets/requests")
const out = join(repo, "src/Backend/Hosts/Dekovino.Api/Database/SampleData/prototype")
if (!existsSync(join(web, "catalogue-seed.json"))) throw new Error(`No prototype at ${proto} (expected ${web}/catalogue-seed.json).`)

const seed = JSON.parse(readFileSync(join(web, "catalogue-seed.json"), "utf8"))
const script = name => { const window = {}; vm.runInNewContext(readFileSync(join(web, name), "utf8"), { window }); return window }
const mock = script("mock-data.js").dkData
const verified = script("verified-catalogue.js").dkVerifiedGroups
const records = JSON.parse(readFileSync(join(here, "prototype-records.json"), "utf8"))

// ---- rules the API applies (so the load never stops halfway on staging) --------------------
const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
const gstValid = value => {
  const g = String(value ?? "").trim().toUpperCase()
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return false
  let sum = 0
  for (let i = 0; i < 14; i++) { const p = alphabet.indexOf(g[i]) * (i % 2 === 0 ? 1 : 2); sum += Math.floor(p / 36) + (p % 36) }
  return alphabet[(36 - (sum % 36)) % 36] === g[14]
}
const gst = value => (gstValid(value) ? String(value).trim().toUpperCase() : null)
const phone = value => {
  const v = String(value ?? "").trim()
  const digits = v.replace(/\D/g, "").length
  return v && /^\+?[0-9 ()-]+$/.test(v) && digits >= 10 && digits <= 15 ? v : null
}
const pincode = value => (/^[1-9][0-9]{5}$/.test(String(value ?? "").trim()) ? String(value).trim() : null)
const slug = value => String(value).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
const cut = (value, max) => (value == null ? null : String(value).slice(0, max))

// Dates: the prototype's "today" is 17 Nov 2026.
const protoToday = Date.UTC(2026, 10, 17)
const day = value => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? "")); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null }
const daysAgo = value => { const d = day(value); return d == null ? 0 : Math.round((protoToday - d) / 86_400_000) }
const daysFromNow = (value, min = 1) => { const d = day(value); return d == null ? null : Math.max(min, Math.round((d - protoToday) / 86_400_000)) }

// ---- files: copied next to the data, referenced by their path under files/ -------------------
const files = new Map()
function file(path, base = web) {
  if (!path) return null
  const source = join(base, path)
  if (!existsSync(source)) return null
  const target = path.replace(/^assets\//, "")
  files.set(target, source)
  return target
}
const requestImage = name => { if (!existsSync(join(requests, name))) return null; files.set(`requests/${name}`, join(requests, name)); return `requests/${name}` }

// ---- catalogue ---------------------------------------------------------------------------------
const categoryName = Object.fromEntries(seed.categories.map(c => [c.id, c.name]))
const categories = seed.categories.map(c => ({ slug: c.id, name: c.name }))
const brandInfo = Object.fromEntries(seed.brands.map(b => [b.id, b]))
const brandName = id => (id === "unassigned" ? "Supplied samples" : brandInfo[id]?.name ?? id)

// Every catalogue record in the prototype belongs to its first client, Sample Surface Co.
// (CLI-001: CatalogueConsole treats a product without a client as CLI-001's).
const sampleBrands = new Map()
const brand = (name, category, { thumbnail = null, colour = "#8A6E4B" } = {}) => {
  const b = sampleBrands.get(name) ?? { name, categories: [], validForDays: 365, activate: true, colour, catalogues: [], thumbnail: null }
  if (!b.categories.includes(category)) b.categories.push(category)
  b.thumbnail ??= thumbnail
  sampleBrands.set(name, b)
  return b
}

const sampleProducts = []
for (const p of seed.products) {
  const owner = brand(brandName(p.brandId ?? "unassigned"), p.categoryId, { thumbnail: file(p.thumbnail) })
  sampleProducts.push({
    name: cut(p.name, 200), designCode: cut(p.source || p.id, 64), brand: owner.name, category: p.categoryId, catalogue: null,
    group: cut(p.group, 100), description: cut(p.description, 2000), dimensions: null, finishes: p.finishes ?? null, quantity: null,
    discountType: null, discountValue: null, status: p.status === "Published" ? "Published" : "Draft", colour: "#C9B79C",
    image: file(p.image), thumbnail: file(p.thumbnail),
  })
}

// The brand ranges on Explore Products (verified-catalogue.js): one product per listed range.
const rangeCodes = new Map()
for (const g of verified) {
  const name = brandName(g.brand)
  const owner = brand(name, g.category, { thumbnail: file(g.image) ?? file(`assets/verified/${g.category}.jpg`) })
  g.items.forEach((item, index) => {
    const prefix = `${slug(name).toUpperCase().slice(0, 12)}-${slug(g.category).toUpperCase().slice(0, 6)}`
    const n = (rangeCodes.get(prefix) ?? 0) + 1
    rangeCodes.set(prefix, n)
    const host = (() => { try { return new URL(g.source).host.replace(/^www\./, "") } catch { return null } })()
    sampleProducts.push({
      name: cut(item, 200), designCode: `${prefix}-${String(n).padStart(2, "0")}`, brand: name, category: g.category, catalogue: null,
      group: cut(categoryName[g.category], 100),
      description: cut(`${name} ${categoryName[g.category]?.toLowerCase() ?? ""} range${host ? `, listed on ${host}` : ""}. Confirm specifications, price and availability with the brand.`, 2000),
      dimensions: null, finishes: ["To be confirmed"], quantity: null, discountType: null, discountValue: null, status: "Published", colour: "#B8A58A",
      image: file(g.images?.[index]) ?? file(g.image) ?? file(`assets/verified/${g.category}.jpg`), thumbnail: null,
    })
  })
}

// E-catalogue PDFs the prototype hosts (three more are links to the brands' own sites: not files).
for (const c of [...seed.catalogues, ...mock.catalogues.filter(c => !c.external)]) {
  const pdf = file(c.file)
  if (!pdf) continue
  const owner = brand(brandName(c.brandId), c.categoryId)
  owner.catalogues.push({ name: cut(c.brand && c.brandId !== "unassigned" ? `${c.brand} ${c.name}` : c.name, 200), category: c.categoryId, file: pdf })
}

// ---- the prototype's clients and their records (prototype-records.json) ----------------------
const { admin, clientCompany: company, designerWorkspace: desk } = records
const texture = text => {
  const t = String(text).toLowerCase()
  if (/marble|stone|travertine|mineral/.test(t)) return "b-506"
  if (/grey|gray|linen|ivory|neutral|solid/.test(t)) return /linen|woven|fabric/.test(t) ? "216" : "104"
  return "607" // wood grains: oak, teak, walnut, ash
}
const swatch = text => ({ image: file(`assets/supplied/${texture(text)}.jpg`), thumbnail: file(`assets/supplied/${texture(text)}-thumb.jpg`) })
const finishOf = text => (text ? [String(text).replace(/\s*finish$/i, "")] : null)
const quantityOf = text => { const n = parseInt(String(text ?? "").replace(/\D/g, ""), 10); return Number.isFinite(n) ? n : null }
const draftOrPublished = status => (/publish|active/i.test(status ?? "") ? "Published" : "Draft")

const sampleSurface = admin.clients[0]
const sampleCollection = brand("Sample collection", "laminates")
const clients = [{
  key: "sample-surface", name: sampleSurface.name, email: sampleSurface.email, gst: gst(sampleSurface.gst),
  enquiryMobile: phone(sampleSurface.enquiryMobile), salesMobile: phone(sampleSurface.salesMobile),
  onboardedDaysAgo: daysAgo(sampleSurface.onboarded), validForDays: daysFromNow(sampleSurface.validTill), withIdProof: false,
  brands: [], dealers: [], products: [],
}]
const [surface] = clients
for (const p of admin.products.filter(x => x.client === surface.name)) {
  surface.products.push({
    name: p.name, designCode: p.designId, brand: sampleCollection.name, category: "laminates", catalogue: null, group: null,
    description: p.description ?? null, dimensions: p.dimensions ?? null, finishes: finishOf(p.finish), quantity: quantityOf(p.quantity),
    discountType: null, discountValue: null, status: draftOrPublished(p.status), colour: "#C9B79C", ...swatch(`${p.name} ${p.description}`),
  })
}
surface.products.push(...sampleProducts)
surface.brands = [...sampleBrands.values()]
const sampleDealer = admin.dealers[0]
surface.dealers.push({
  name: sampleDealer.name, mobile: phone(sampleDealer.mobile) ?? "+919000021000", email: sampleDealer.email, code: sampleDealer.code,
  address: sampleDealer.address, brands: [sampleCollection.name], pincodes: [pincode(sampleDealer.pincodes) ?? "600001"],
  validForDays: /pending/i.test(sampleDealer.status) ? null : daysFromNow(sampleDealer.validTill), gst: gst(sampleDealer.gst),
})

// Alpha Design: the workbook client whose five designs the admin product list shows.
const alphaProducts = admin.products.filter(x => x.client === "Alpha Design")
if (alphaProducts.length) {
  const catalogues = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon"].map(n => `Catalogue ${n}`)
  clients.push({
    key: "alpha-design", name: "Alpha Design", email: "alpha-design@example.invalid", gst: null, enquiryMobile: null, salesMobile: null,
    onboardedDaysAgo: daysAgo("2026-11-01"), validForDays: daysFromNow("2027-11-01"), withIdProof: false,
    brands: catalogues.map(name => ({ name, categories: ["laminates"], validForDays: 365, activate: true, colour: "#8A6E4B", catalogues: [], thumbnail: null })),
    dealers: [],
    products: alphaProducts.map(p => ({
      name: p.name, designCode: p.designId, brand: p.catalogue || catalogues[0], category: "laminates", catalogue: null, group: p.texture ?? null,
      description: p.description ?? null, dimensions: p.dimensions ?? null, finishes: finishOf(p.finish), quantity: null,
      discountType: p.discount === "Yes" && p.discountType ? p.discountType : null, discountValue: p.discount === "Yes" && p.discountValue ? Number(p.discountValue) : null,
      status: draftOrPublished(p.status), colour: "#C9B79C", ...swatch(`${p.name} ${p.texture}`),
    })),
  })
}

// Arbor Surfaces and Verde Laminates (the designer workspace's clients).
const rec = desk.records
const arbor = { key: "arbor", name: "Arbor Surfaces", email: "kavya@arbor.example.invalid", gst: null, enquiryMobile: null, salesMobile: null,
  onboardedDaysAgo: daysAgo("2026-03-03"), validForDays: daysFromNow("2027-12-31"), withIdProof: false,
  brands: ["Nordic Living", "Arbor Studio"].map(name => ({ name, categories: ["laminates"], validForDays: 365, activate: true, colour: "#8A6E4B", catalogues: [], thumbnail: null })),
  dealers: [], products: [] }
const verde = { key: "verde", name: "Verde Laminates", email: "verde-laminates@example.invalid", gst: null, enquiryMobile: null, salesMobile: null,
  onboardedDaysAgo: daysAgo("2026-04-12"), validForDays: daysFromNow("2027-12-31"), withIdProof: false,
  brands: [{ name: "Wood Stories", categories: ["laminates"], validForDays: 365, activate: true, colour: "#8A6E4B", catalogues: [], thumbnail: null }],
  dealers: [], products: [] }
const product = (owner, brandOf, r, code) => {
  const [size, finish, stock] = String(r.detail ?? "").split("·").map(s => s.trim())
  owner.products.push({
    name: r.name, designCode: code, brand: brandOf, category: "laminates", catalogue: null, group: null, description: null,
    dimensions: size || null, finishes: finishOf(finish), quantity: quantityOf(stock), discountType: null, discountValue: null,
    status: draftOrPublished(r.status), colour: "#C9B79C", ...swatch(r.name),
  })
}
for (const r of rec.products) {
  const owner = /arbor/i.test(r.meta) ? arbor : verde
  product(owner, String(r.meta).split("·")[1]?.trim() || owner.brands[0].name, r, r.id)
}
// "Ivory Linen" is only in the order watch (ORD-861, Mitra Decor, an Arbor dealer).
product(arbor, "Nordic Living", { name: "Ivory Linen", status: "Published", detail: "" }, "PRD-252")
let dealerIndex = 0
for (const d of rec.dealers) {
  const owner = /arbor/i.test(d.meta) ? arbor : verde
  const pin = /(\d{6})/.exec(d.meta)?.[1]
  owner.dealers.push({
    name: d.name, mobile: `+91 90000 ${21000 + ++dealerIndex}`, email: `${slug(d.name)}@example.invalid`, code: `DEMO-${d.id}`,
    address: `${24 + dealerIndex}, Demo Avenue, ${/bengaluru/i.test(d.meta) ? "Bengaluru" : "Chennai"}`, brands: [owner.brands[0].name],
    pincodes: [pin ?? "600001"], validForDays: /active/i.test(d.status) ? daysFromNow("2026-12-31") : null, gst: null,
  })
}
clients.push(arbor, verde)

// Royal Laminates Pvt. Ltd. (the client portal's company, CO-ROY-01).
const royal = { key: "royal", name: "Royal Laminates Pvt. Ltd.", email: "royal-laminates-pvt-ltd@example.invalid", gst: null, enquiryMobile: null, salesMobile: null,
  onboardedDaysAgo: daysAgo("2026-09-01"), validForDays: daysFromNow("2027-09-01"), withIdProof: false,
  brands: ["Royale Laminates", "Royale Studio"].map(name => ({ name, categories: ["laminates"], validForDays: 365, activate: true, colour: "#8A6E4B",
    catalogues: [], thumbnail: null })),
  dealers: company.dealers.map(d => ({
    name: d.name, mobile: phone(d.contact), email: d.email, code: d.id, address: null, brands: [d.brand], pincodes: [pincode(d.pincode) ?? "600001"],
    validForDays: d.active ? daysFromNow("2027-09-01") : null, gst: gst(d.gst),
  })),
  products: [] }
const royalItems = new Map()
for (const x of [...company.enquiries, ...company.dealerOrders, ...company.directOrders]) {
  const label = x.product ?? x.item
  const [name, code] = String(label).split("·").map(s => s.trim())
  if (!royalItems.has(code)) royalItems.set(code, { name, code, brand: x.brand })
}
for (const { name, code, brand: owner } of royalItems.values()) {
  royal.products.push({ name, designCode: code, brand: owner, category: "laminates", catalogue: null, group: null, description: null,
    dimensions: "8 × 4 ft", finishes: null, quantity: null, discountType: null, discountValue: null, status: "Published", colour: "#C9B79C", ...swatch(name) })
}
clients.push(royal)

// ---- the rest ------------------------------------------------------------------------------------
const codeOf = text => String(text).split("·").map(s => s.trim()).at(-1)
const mobileOfDealer = (owner, name) => owner.dealers.find(d => d.name === name)?.mobile ?? null
const nameToCode = (owner, name) => owner.products.find(p => p.name === name)?.designCode

const pins = new Map([
  ["600001", "Chennai (Parrys)"], ["600004", "Chennai (Mylapore)"], ["600017", "Chennai (T Nagar)"], ["600018", "Chennai (Alwarpet)"],
  ["600020", "Chennai (Adyar)"], ["600028", "Chennai (Raja Annamalai Puram)"], ["600042", "Chennai (Velachery)"], ["560038", "Bengaluru (Indiranagar)"],
  ["382418", "Ahmedabad (Naroda)"],
])
for (const c of clients) for (const d of c.dealers) for (const p of d.pincodes) if (!pins.has(p)) pins.set(p, "Service area")

const orders = []
const stepsTo = status => {
  if (/payment (confirmed|done|recorded)/i.test(status)) return ["Confirmed", "PaymentDone"]
  if (/confirmed|awaiting payment/i.test(status)) return ["Confirmed"]
  return null
}
for (const o of admin.orders) {
  const route = o.route === "Dealer" ? "Dealer" : "Direct"
  orders.push({ client: "sample-surface", route, dealer: route === "Dealer" ? mobileOfDealer(surface, o.dealer) : null, product: nameToCode(surface, o.design),
    quantity: Number(o.quantity), customer: o.customer, mobile: null, address: o.deliveryAddress.replace(/,?\s*\d{6}$/, ""),
    pincode: /(\d{6})$/.exec(o.deliveryAddress)?.[1] ?? "600001", total: Number(o.total) || null, steps: stepsTo(o.status) })
}
for (const o of company.dealerOrders) {
  orders.push({ client: "royal", route: "Dealer", dealer: royal.dealers.find(d => d.code === o.dealerId)?.mobile, product: codeOf(o.item),
    quantity: o.quantity, customer: "Walk-in customer", mobile: null, address: o.address.replace(/,?\s*\d{6}$/, ""),
    pincode: /(\d{6})$/.exec(o.address)?.[1] ?? "600001", total: o.amount, steps: stepsTo(o.status) })
}
for (const o of company.directOrders) {
  orders.push({ client: "royal", route: "Direct", dealer: null, product: codeOf(o.item), quantity: o.confirmed ?? o.requested, customer: o.customer, mobile: null,
    address: o.address.replace(/,?\s*\d{6}$/, ""), pincode: /(\d{6})$/.exec(o.address)?.[1] ?? "600001", total: o.amount, steps: stepsTo(o.status) })
}
for (const o of rec.orders) {
  const [design, sheets] = o.name.split("·").map(s => s.trim())
  const [customer, dealerName] = o.meta.split("·").map(s => s.trim())
  const owner = [arbor, verde].find(c => c.dealers.some(d => d.name === dealerName)) ?? arbor
  const productCode = owner.products.find(p => p.name.startsWith(design))?.designCode ?? owner.products[0].designCode
  const dealer = owner.dealers.find(d => d.name === dealerName)
  orders.push({ client: owner.key, route: "Dealer", dealer: dealer?.mobile ?? null, product: productCode, quantity: quantityOf(sheets) ?? 1, customer,
    mobile: null, address: dealer?.address ?? "24, Demo Avenue, Chennai", pincode: dealer?.pincodes[0] ?? "600001", total: null,
    steps: /completed|delivered/i.test(o.status) ? ["Confirmed"] : null })
}

const enquiries = []
for (const e of admin.enquiries) {
  enquiries.push({ client: "sample-surface", subject: cut(e.name, 200), question: e.question, customer: e.customer, mobile: null,
    product: nameToCode(surface, e.name.replace(/\s*enquiry$/i, "")) ?? null, reply: null })
}
for (const e of company.enquiries) {
  enquiries.push({ client: "royal", subject: cut(e.product, 200), question: e.query, customer: e.customer, mobile: phone(e.phone), product: codeOf(e.product),
    reply: e.answer && e.answer.trim().length >= 20 ? e.answer : null })
}
for (const e of rec.enquiries.filter(x => x.id.startsWith("ENQ"))) {
  enquiries.push({ client: "arbor", subject: e.name, question: `${e.name}: which finishes and sheet sizes are available?`, customer: "Customer", mobile: null, product: null, reply: null })
}

const designer = admin.designers[0]
const designerUser = admin.users[0]
const designers = [{ name: designer.name, employeeId: designer.employeeId, email: designerUser?.email ?? null, whatsApp: phone(designer.whatsapp),
  workAreas: ["products"] }]
const packages = admin.packages.map(p => ({ name: p.name, description: null, price: Number(p.price), validityDays: Number(p.days) }))
const designRequests = [
  ...admin.designs.map(d => ({ title: d.name, brief: null, customer: d.customer, mobile: null, package: packages[0]?.name ?? null,
    designer: designer.employeeId, status: "InProgress", image: requestImage("living-room.jpg") })),
  ...desk.designs.map(d => ({ title: d.name, brief: cut([d.detail, d.notes].filter(Boolean).join(" "), 2000), customer: d.customer, mobile: null,
    package: null, designer: designer.employeeId, status: "InProgress",
    image: requestImage(/kitchen/i.test(d.name) ? "kitchen.jpg" : /wardrobe|bed/i.test(d.name) ? "bedroom.jpg" : "living-room.jpg") })),
]

// Promotions: the admin's promo codes and discounted ranges, and the storefront's Greenlam offer.
const promoProduct = seed.products.find(p => p.id === "104")
const pd = { product: promoProduct.source, catalogue: "Bravia Acrylic" }
const promotions = [
  ...records.offers.map(o => ({ kind: "PromoCode", client: "sample-surface", name: o.name, discountType: /amount/i.test(o.type) ? "Amount" : "Percentage",
    discountValue: Number(o.value), validForDays: daysFromNow(o.validTill, 7), condition: cut(o.condition ?? o.terms, 500), ...pd })),
  ...records.ranges.map(o => ({ kind: "DiscountedRange", client: "sample-surface", name: o.name, discountType: /amount/i.test(o.type) ? "Amount" : "Percentage",
    discountValue: Number(o.value) || 10, validForDays: daysFromNow(o.validTill, 7), condition: cut(o.condition ?? o.terms, 500), ...pd })),
]
for (const offer of mock.promotions) {
  const target = sampleProducts.find(p => p.brand === brandName(offer.brandId) && p.category === offer.categoryId)
  if (!target) continue
  promotions.push({ kind: "PromoCode", client: "sample-surface", name: offer.code, discountType: "Percentage", discountValue: Number(/(\d+)%/.exec(offer.title)?.[1] ?? 10),
    validForDays: 90, condition: cut(`${offer.title}. ${offer.terms}`, 500), product: target.designCode, catalogue: null })
}

// Dashboard grants need a client user to receive them.
const users = [
  { name: "Sample Surface sales", role: "Client Sales", reference: "client:sample-surface", email: "sales@sample-surface.example.invalid", whatsApp: "+91 90000 30001",
    modules: [{ key: "overview", view: true, add: false, edit: false }] },
  { name: "Verde sales", role: "Client Sales", reference: "client:verde", email: "sales@verde.example.invalid", whatsApp: "+91 90000 30002",
    modules: [{ key: "overview", view: true, add: false, edit: false }] },
]
const dashboardGrants = [
  { userEmail: users[0].email, dashboard: "sales-overview", validForDays: daysFromNow(admin.access[0]?.validTill ?? "2027-11-01") },
  { userEmail: users[1].email, dashboard: "sales-overview", validForDays: daysFromNow("2026-12-31") },
]

const notices = [
  ...admin.notifications.map(n => ({ kind: "dealer-follow-up", subject: cut(n.text, 200), recipientName: n.recipient, note: null, client: "sample-surface" })),
  ...company.notices.map(n => ({ kind: n.kind === "password" ? "client-password-changed" : "client-account-created", subject: cut(n.title, 200),
    recipientName: "Royal Laminates Pvt. Ltd.", note: cut(n.detail, 500), client: "royal" })),
]

// The storefront banner (the shared catalogue's banner, the one the Vercel home page shows).
const banners = [{ name: "Find the finish that makes the room.", description: "Explore the supplied surface samples and picture them in your room.",
  action: "Browse supplied samples", link: "#designs", sequence: 1, expiresInDays: null, status: "Published", colour: "#2F4A5A", image: file("assets/interior.jpg") }]

// Visualizer rooms: each surface is a box with a clip polygon inside it; ours is a polygon on the photo.
const round = v => Math.round(Math.min(1, Math.max(0, v)) * 100000) / 100000
const scenes = mock.roomTypes.flatMap(type => type.images.map(img => ({
  name: cut(img.name, 100), roomType: cut(type.name, 50), image: file(img.image),
  hotspots: img.surfaces.map(s => ({ id: cut(s.id, 40), name: cut(s.name, 80), surfaceType: cut(s.name, 50),
    points: (s.clip ?? [[0, 0], [1, 0], [1, 1], [0, 1]]).map(([cx, cy]) => [round(s.x + cx * s.w), round(s.y + cy * s.h)]) })),
}))).filter(s => s.image)

const data = {
  categories, pincodes: [...pins].map(([code, region]) => ({ code, region, serviceable: true })), clients, banners, packages, promotions, users, designers,
  dashboardGrants, orders, designRequests, enquiries, notices, scenes,
}

// ---- checks: what the API would refuse -----------------------------------------------------------
const problems = []
for (const c of clients) {
  const brands = new Set(c.brands.map(b => b.name))
  const codes = new Set()
  for (const p of c.products) {
    if (!brands.has(p.brand)) problems.push(`${c.name}: ${p.designCode} has unknown brand ${p.brand}`)
    const b = c.brands.find(x => x.name === p.brand)
    if (b && !b.categories.includes(p.category)) problems.push(`${c.name}: brand ${p.brand} is not in ${p.category}`)
    if (codes.has(p.designCode)) problems.push(`${c.name}: design code ${p.designCode} twice`)
    codes.add(p.designCode)
    if (!p.image) problems.push(`${c.name}: ${p.designCode} has no image`)
  }
  for (const d of c.dealers) { if (!d.mobile) problems.push(`${c.name}: dealer ${d.name} has no valid mobile`); for (const b of d.brands) if (!brands.has(b)) problems.push(`${c.name}: dealer ${d.name} brand ${b}`) }
}
const mobiles = clients.flatMap(c => c.dealers.map(d => d.mobile.replace(/[^\d+]/g, "")))
if (new Set(mobiles).size !== mobiles.length) problems.push("Two dealers share a mobile number")
for (const o of orders) {
  const c = clients.find(x => x.key === o.client)
  if (!c.products.some(p => p.designCode === o.product)) problems.push(`order: product ${o.product} not in ${c.name}`)
  if (o.route === "Dealer" && !c.dealers.some(d => d.mobile === o.dealer)) problems.push(`order: dealer ${o.dealer} not in ${c.name}`)
  if (o.steps?.includes("PaymentDone") && !o.total) problems.push(`order ${o.product}: paid without a total`)
}
for (const e of enquiries) if (e.product && !clients.find(c => c.key === e.client).products.some(p => p.designCode === e.product)) problems.push(`enquiry product ${e.product}`)
for (const s of scenes) for (const h of s.hotspots) if (h.points.length < 3) problems.push(`scene ${s.name}: hotspot ${h.id} has ${h.points.length} points`)
const tooBig = [...files].filter(([target, source]) => statSync(source).size > (target.endsWith(".pdf") ? 20 : 12) * 1024 * 1024)
for (const [target] of tooBig) problems.push(`file over the upload limit: ${target}`)
if (problems.length) { console.error(problems.join("\n")); process.exit(1) }

// ---- write ---------------------------------------------------------------------------------------
rmSync(out, { recursive: true, force: true })
mkdirSync(join(out, "files"), { recursive: true })
let bytes = 0
for (const [target, source] of files) { mkdirSync(dirname(join(out, "files", target)), { recursive: true }); copyFileSync(source, join(out, "files", target)); bytes += statSync(source).size }
writeFileSync(join(out, "prototype-data.json"), `${JSON.stringify(data, null, 1)}\n`)
const products = clients.reduce((n, c) => n + c.products.length, 0)
console.log(`${clients.length} clients, ${clients.reduce((n, c) => n + c.brands.length, 0)} brands, ${products} products, ` +
  `${clients.reduce((n, c) => n + c.brands.reduce((m, b) => m + b.catalogues.length, 0), 0)} PDFs, ${scenes.length} rooms, ${orders.length} orders, ` +
  `${enquiries.length} enquiries, ${designRequests.length} design requests; ${files.size} files, ${(bytes / 1048576).toFixed(1)} MB`)
