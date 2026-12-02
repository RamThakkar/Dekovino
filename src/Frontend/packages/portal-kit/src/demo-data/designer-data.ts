export type ModuleId = "catalogues" | "ranges" | "onboard-clients" | "overview" | "notifications" | "designs" | "products" | "banners" | "promotions" | "clients" | "enquiries" | "dealers" | "orders"
export type RecordRow = { id: string; name: string; status: string; meta: string; detail: string; date?: string }
export type DesignRequest = RecordRow & { customer: string; requested: string; started: string; completed: string; original: string; result: string; notes: string }
export type DemoState = {
  signedIn: boolean
  records: Record<Exclude<ModuleId, "overview" | "designs" | "notifications">, RecordRow[]>
  designs: DesignRequest[]
  activity: string[]
}

export const modules: { id: ModuleId; label: string; short: string; icon: string; note: string }[] = [
  { id: "overview", label: "Work desk", short: "Desk", icon: "LayoutDashboard", note: "Assigned work and module access" },
  { id: "designs", label: "Design requests", short: "Designs", icon: "PanelsTopLeft", note: "Return customer visualisations" },
  { id: "catalogues", label: "Upload e-catalogue", short: "Catalogues", icon: "FileUp", note: "Upload catalogue PDFs" },
  { id: "ranges", label: "Discounted range", short: "Ranges", icon: "Tags", note: "Maintain discounted products" },
  { id: "onboard-clients", label: "Onboard clients", short: "Onboard", icon: "Building2", note: "Onboard client companies" },
  { id: "products", label: "Products", short: "Products", icon: "Layers3", note: "Manage catalogue data" },
  { id: "banners", label: "Banners", short: "Banners", icon: "GalleryHorizontalEnd", note: "Maintain promotional banners" },
  { id: "promotions", label: "Promotions", short: "Promos", icon: "BadgePercent", note: "Promo and discounted ranges" },
  { id: "clients", label: "Clients", short: "Clients", icon: "Building2", note: "Maintain client records" },
  { id: "enquiries", label: "Enquiries & access", short: "Enquiries", icon: "MessagesSquare", note: "View enquiries and dashboard grants" },
  { id: "dealers", label: "Dealers", short: "Dealers", icon: "Store", note: "Maintain dealer records" },
  { id: "notifications", label: "Notifications", short: "Notices", icon: "Bell", note: "Request updates and activity" },
  { id: "orders", label: "Order watch", short: "Orders", icon: "PackageSearch", note: "Monitor and send nudges" },
]

export const initialState: DemoState = {
  signedIn: false,
  activity: ["REQ-103 final image attached", "Oakline catalogue description updated", "Dealer nudge recorded for ORD-883"],
  designs: [
    { id: "REQ-104", name: "Warm oak living room", customer: "Ananya Rao", status: "In progress", meta: "Requested 14 Nov · due date not defined", detail: "Replace the feature wall with warm oak slats and retain the television console.", requested: "2026-11-14", started: "2026-11-16", completed: "", original: "living-room-original.jpg", result: "", notes: "Customer asked for a calm, low-contrast finish." },
    { id: "REQ-103", name: "Sage kitchen refresh", customer: "Rohan Mehta", status: "Ready to return", meta: "Requested 12 Nov · final file attached", detail: "Apply sage cabinetry and a light ash worktop to the supplied image.", requested: "2026-11-12", started: "2026-11-13", completed: "", original: "kitchen-original.jpg", result: "sage-kitchen-final.webp", notes: "No acceptance criteria or revision rules are defined." },
    { id: "REQ-099", name: "Walnut wardrobe study", customer: "Mira Kapoor", status: "Completed", meta: "Returned 10 Nov", detail: "Visualise fluted walnut panels on the central wardrobe shutters.", requested: "2026-11-07", started: "2026-11-08", completed: "2026-11-10", original: "wardrobe-original.jpg", result: "walnut-wardrobe-final.jpg", notes: "Handoff recorded in this browser." },
  ],
  records: {
    catalogues: [], ranges: [], "onboard-clients": [],
    products: [
      { id: "PRD-241", name: "Nordic Ash 611", status: "Published", meta: "Arbor · Nordic Living", detail: "1220 × 2440 mm · Suede finish · 84 available" },
      { id: "PRD-237", name: "Forest Walnut 204", status: "Needs review", meta: "Verde · Wood Stories", detail: "1220 × 2440 mm · Natural finish · 16 available" },
    ],
    banners: [
      { id: "BAN-018", name: "Winter grain edit", status: "Active", meta: "Sequence 1 · expires 30 Nov", detail: "winter-grain-banner.webp", date: "2026-11-30" },
      { id: "BAN-016", name: "Kitchen collection", status: "Expired", meta: "Sequence 2 · expired 12 Nov", detail: "kitchen-collection.jpg", date: "2026-11-12" },
    ],
    promotions: [
      { id: "PRO-042", name: "OAK10", status: "Active", meta: "10% · Nordic Living catalogue", detail: "Valid through 28 Nov · minimum order condition not defined", date: "2026-11-28" },
      { id: "RNG-011", name: "Forest Walnut range", status: "Discounted range", meta: "Verde · Wood Stories", detail: "Expires 05 Dec", date: "2026-12-05" },
    ],
    clients: [
      { id: "CLI-031", name: "Arbor Surfaces", status: "Active", meta: "2 brands · onboarded 03 Mar", detail: "Operations contact: kavya@sample.invalid" },
      { id: "CLI-022", name: "Verde Laminates", status: "Active", meta: "1 brand · valid through 31 Dec", detail: "Dealer list: 8 browser-local sample records" },
    ],
    enquiries: [
      { id: "ENQ-220", name: "Finish availability", status: "Open", meta: "Arbor · received 16 Nov", detail: "Viewing only. Answering and status editing are not granted." },
      { id: "ACC-041", name: "Verde sales dashboard", status: "Granted", meta: "Valid through 31 Dec", detail: "Dashboard access grant for Verde Laminates" },
    ],
    dealers: [
      { id: "DLR-081", name: "Mitra Decor", status: "Active", meta: "Arbor Surfaces · Bengaluru 560038", detail: "Activation through 31 Dec · ID proof handling unresolved" },
      { id: "DLR-067", name: "Studio Grain", status: "Review", meta: "Verde Laminates · Chennai 600020", detail: "Activation renewal authority is unresolved" },
    ],
    orders: [
      { id: "ORD-883", name: "Nordic Ash · 18 sheets", status: "Dealer confirmation overdue", meta: "Ananya Rao · Mitra Decor", detail: "Payment recorded · quantity confirmation pending" },
      { id: "ORD-879", name: "Forest Walnut · 10 sheets", status: "Client review", meta: "Mira Kapoor · Studio Grain", detail: "Designer may monitor and nudge; cannot confirm quantity or delivery" },
      { id: "ORD-861", name: "Ivory Linen · 6 sheets", status: "Completed", meta: "Rohan Mehta · Mitra Decor", detail: "Delivery recorded by the authorised fulfilment role" },
    ],
  },
}
