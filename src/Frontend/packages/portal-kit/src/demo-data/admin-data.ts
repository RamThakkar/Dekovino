export type CollectionId = "products" | "banners" | "offers" | "ranges" | "designs" | "designers" | "clients" | "dealers" | "enquiries" | "access" | "orders" | "packages"
export type ModuleId = "catalogues" | "categories" | "pincodes" | "overview" | CollectionId | "users" | "onboard-clients" | "brand-management" | "payments" | "notifications"
export type Row = { id: string; [key: string]: string }
export type UserRecord = { id: string; name: string; role: string; roleId: string; email: string; whatsapp: string; modules: string[]; permissionType: "Custom"; permissions?: Record<string, {view:boolean;edit:boolean;add:boolean}> }
export type Notice = { id: string; text: string; time: string; recipient: string }
export type DemoData = Record<CollectionId, Row[]> & { users: UserRecord[]; notifications: Notice[] }
export type FieldDef = { key: string; label: string; required?: boolean; kind?: "date" | "number" | "email" | "textarea" | "file" | "select"; options?: string[] }

// Workbook examples for the Admin Products directory. These are not client accounts.
export const productClients = [
  "Alpha Design", "Royale Laminates", "Prime Surface Solutions", "Urban Wood Décor", "Elite Laminate Industries",
  "Nova Decorative Panels", "Heritage Laminates", "Vista Surface Designs", "Apex Laminates", "Woodcraft Décor",
  "Spectrum Laminates", "Classic Surface Studio", "Greenleaf Decorative", "Imperial Laminate Works", "Matrix Surface Solutions",
  "Auro Laminates", "Signature Décor Panels", "Vertex Laminate Studio", "Elegant Surface Collection", "Horizon Decorative Products",
].map((name, index) => ({ id: `CLI-${String(index + 1).padStart(4, "0")}`, name }))
export const productTypes = ["Decorative Laminates", "Compact Laminates", "Specialty Laminates"]
export const productCatalogues = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon"].map((name, index) => ({
  id: `BRD-${String(index + 1).padStart(3, "0")}`, name: `Catalogue ${name}`, client: "Alpha Design", category: "Decorative Laminates",
}))

export const modules: { id: ModuleId; label: string; icon: string; group: string; description: string }[] = [
  { id: "overview", label: "Overview", icon: "LayoutDashboard", group: "Workspace", description: "Review orders, enquiries and design requests that need attention." },
  { id: "catalogues", label: "Upload e-catalogue", icon: "FileUp", group: "Platform", description: "Upload a client catalogue PDF." },
  { id: "products", label: "Products", icon: "PanelsTopLeft", group: "Platform", description: "Add and update product designs, finishes, images and catalogue details." },
  { id: "categories", label: "Product categories", icon: "FolderTree", group: "Platform", description: "Add, rename, reorder and switch off product categories." },
  { id: "pincodes", label: "Pincodes", icon: "MapPin", group: "Platform", description: "Choose where the storefront delivers." },
  { id: "banners", label: "Banners", icon: "Image", group: "Platform", description: "Set banner images, display order and expiry dates." },
  { id: "offers", label: "Promo codes", icon: "BadgePercent", group: "Platform", description: "Set offer types, eligible products, dates and terms." },
  { id: "ranges", label: "Discounted range", icon: "Tags", group: "Platform", description: "Choose which products and catalogues belong in the discounted range." },
  { id: "designs", label: "Custom designs", icon: "ScanEye", group: "Platform", description: "Track design requests, their status and the assigned designer." },
  { id: "packages", label: "Package prices", icon: "CreditCard", group: "Platform", description: "Set prices and validity periods for custom design packages." },
  { id: "users", label: "User Management", icon: "UsersRound", group: "Users", description: "Review user records and assign demo module access." },
  { id: "designers", label: "Designer access", icon: "UserRoundCog", group: "Users", description: "Add designers and choose which work areas they can access." },
  { id: "onboard-clients", label: "Onboard clients", icon: "Building2", group: "Clients", description: "Add a company and its brands, or import clients from a CSV file." },
  { id: "clients", label: "Manage clients", icon: "Building2", group: "Clients", description: "Update company details, brands and account access." },
  { id: "brand-management", label: "Brand Management", icon: "Tags", group: "Clients", description: "Manage brands, access validity and brand catalogs for each client." },
  { id: "enquiries", label: "Enquiries", icon: "MessageSquareText", group: "Clients", description: "See customer questions and which client is responsible for each reply." },
  { id: "access", label: "Dashboard access", icon: "ShieldCheck", group: "Clients", description: "Choose the dashboards a client can view and when access expires." },
  { id: "dealers", label: "Dealer management", icon: "Store", group: "Dealers", description: "Update dealer details, assigned brands, service areas and access." },
  { id: "orders", label: "Order console", icon: "ShoppingBag", group: "Buy orders", description: "Track dealer and direct orders, overdue confirmations and follow-ups." },
  { id: "payments", label: "Payments & subscriptions", icon: "WalletCards", group: "Payments & subscriptions", description: "View the planned payment, purchase order and invoice services." },
  { id: "notifications", label: "Notifications", icon: "Bell", group: "Notifications", description: "See order alerts and follow-up requests recorded in this workspace." },
]

export const primaryNavigation: { label: string; icon: string; landing: ModuleId }[] = [
  { label: "Clients", icon: "Building2", landing: "onboard-clients" },
  { label: "Platform", icon: "PanelsTopLeft", landing: "products" },
  { label: "Users", icon: "UsersRound", landing: "users" },
  { label: "Dealers", icon: "Store", landing: "dealers" },
  { label: "Buy orders", icon: "ShoppingBag", landing: "orders" },
  { label: "Payments & subscriptions", icon: "WalletCards", landing: "payments" },
]

export const editable: CollectionId[] = ["products", "banners", "offers", "ranges", "designers", "clients", "dealers", "access", "packages"]

export const fields: Partial<Record<CollectionId, FieldDef[]>> = {
  products: [
    { key: "client", label: "Client name", required: true }, { key: "clientId", label: "Client ID" }, { key: "category", label: "Product category", required: true },
    { key: "brand", label: "Brand name" }, { key: "catalogue", label: "Catalog name", required: true }, { key: "catalogueId", label: "Catalog ID", required: true },
    { key: "name", label: "Design name", required: true }, { key: "designId", label: "Design ID", required: true },
    { key: "texture", label: "Texture" }, { key: "finish", label: "Product finish" }, { key: "dimensions", label: "Dimensions" },
    { key: "quantity", label: "Available quantity", kind: "number" }, { key: "description", label: "Description", kind: "textarea" },
    { key: "thumbnail", label: "Thumbnail image", kind: "file" }, { key: "fullSheet", label: "Full sheet image", kind: "file" }, { key: "sample", label: "Sample image", kind: "file" },
    { key: "catalogueFile", label: "E-catalogue link" },
    { key: "discount", label: "Discount applicable", kind: "select", options: ["No", "Yes"] },
    { key: "discountType", label: "Discount type", kind: "select", options: ["Percentage", "Amount"] },
    { key: "discountValue", label: "Discount value", kind: "number" },
  ],
  banners: [
    { key: "name", label: "Banner name", required: true }, { key: "image", label: "Banner image", kind: "file" },
    { key: "sequence", label: "Display order", kind: "number", required: true }, { key: "expiry", label: "Expiry date", kind: "date", required: true },
  ],
  offers: [
    { key: "name", label: "Offer name", required: true },
    { key: "type", label: "Discount type", required: true, kind: "select", options: ["Percentage off", "Fixed amount", "Buy one, get one", "Free shipping", "Price bundling", "Overstock", "Clearance"] },
    { key: "value", label: "Discount value", kind: "number" }, { key: "validTill", label: "Offer end date", kind: "date", required: true },
    { key: "scope", label: "Applies to", required: true }, { key: "condition", label: "Eligibility conditions", kind: "textarea" },
    { key: "terms", label: "Terms and conditions", kind: "textarea" },
  ],
  ranges: [
    { key: "name", label: "Product or catalogue", required: true },
    { key: "type", label: "Range type", required: true, kind: "select", options: ["Product", "Catalogue"] },
    { key: "brand", label: "Brand" },
  ],
  designers: [
    { key: "name", label: "Name", required: true }, { key: "employeeId", label: "Employee ID", required: true },
    { key: "whatsapp", label: "WhatsApp number" }, { key: "modules", label: "Granted modules", required: true },
  ],
  clients: [
    { key: "name", label: "Company name", required: true }, { key: "email", label: "Login email", required: true, kind: "email" },
    { key: "gst", label: "GST number" }, { key: "brands", label: "Brands", required: true },
    { key: "enquiryMobile", label: "Enquiry contact number" }, { key: "salesMobile", label: "Sales contact number" },
    { key: "onboarded", label: "Onboarding date", kind: "date" }, { key: "validTill", label: "Access end date", kind: "date" },
  ],
  dealers: [
    { key: "name", label: "Dealer name", required: true }, { key: "client", label: "Client", required: true },
    { key: "brand", label: "Assigned brand", required: true }, { key: "mobile", label: "Login mobile number", required: true },
    { key: "code", label: "Dealer code" }, { key: "email", label: "Email", kind: "email" },
    { key: "address", label: "Shop address", kind: "textarea" }, { key: "gst", label: "GST number" },
    { key: "pincodes", label: "Service pincodes", required: true }, { key: "validTill", label: "Access end date", kind: "date" },
  ],
  access: [
    { key: "name", label: "Client user", required: true },
    { key: "dashboard", label: "Dashboard access", required: true, kind: "select", options: ["Sales overview", "Product overview", "Enquiry overview"] },
    { key: "validTill", label: "Access end date", required: true, kind: "date" },
  ],
  packages: [
    { key: "name", label: "Package", required: true }, { key: "price", label: "Price in ₹", kind: "number", required: true },
    { key: "days", label: "Valid for (days)", kind: "number", required: true },
  ],
}

export const initialData: DemoData = {
  products: [
    { id: "PRD-001", name: "Warm woodgrain", designId: "SAMPLE-W01", client: "Sample Surface Co.", category: "Laminates", catalogue: "Sample collection", catalogueId: "SAMPLE-CAT-01", finish: "Matt", dimensions: "8 × 4 ft", quantity: "120", description: "Warm oak-inspired woodgrain with a matt finish.", discount: "No", status: "Draft" },
    { id: "PRD-002", name: "Soft stone", designId: "SAMPLE-S02", client: "Sample Surface Co.", category: "Laminates", catalogue: "Sample collection", catalogueId: "SAMPLE-CAT-01", finish: "Suede", dimensions: "8 × 4 ft", quantity: "64", description: "Soft stone texture with a suede finish.", discount: "Yes", status: "Draft" },
    { id: "PRD-003", client: "Alpha Design", clientId: "CLI-0001", category: "Decorative Laminates", brand: "", catalogue: "Catalogue Alpha", catalogueId: "BRD-001", name: "Woodgrain Oak", designId: "ALP-001", texture: "Natural Woodgrain", thumbnail: "thumbnail image.jpg", fullSheet: "woodgrain_oak_full.jpg", sample: "woodgrain_oak_sample.jpg", description: "Natural oak-inspired woodgrain design with realistic texture.", dimensions: "8 ft × 4 ft", finish: "Matte", discount: "Yes", discountType: "Percentage", discountValue: "10", status: "Draft" },
    { id: "PRD-004", client: "Alpha Design", clientId: "CLI-0001", category: "Decorative Laminates", brand: "", catalogue: "Catalogue Alpha", catalogueId: "BRD-001", name: "Natural Walnut", designId: "ALP-002", texture: "Woodgrain", thumbnail: "thumbnail image.jpg", fullSheet: "natural_walnut_full.jpg", sample: "natural_walnut_sample.jpg", description: "Rich walnut finish with warm brown tones and elegant grain patterns.", dimensions: "8 ft × 4 ft", finish: "Suede", discount: "No", status: "Draft" },
    { id: "PRD-005", client: "Alpha Design", clientId: "CLI-0001", category: "Decorative Laminates", brand: "", catalogue: "Catalogue Alpha", catalogueId: "BRD-001", name: "Classic Teak", designId: "ALP-003", texture: "Woodgrain", thumbnail: "thumbnail image.jpg", fullSheet: "classic_teak_full.jpg", sample: "classic_teak_sample.jpg", description: "Classic teak-inspired design suitable for furniture and interior applications.", dimensions: "8 ft × 4 ft", finish: "Textured", discount: "Yes", discountType: "Amount", discountValue: "150", status: "Draft" },
    { id: "PRD-006", client: "Alpha Design", clientId: "CLI-0001", category: "Decorative Laminates", brand: "", catalogue: "Catalogue Alpha", catalogueId: "BRD-001", name: "Ash Grey", designId: "ALP-004", texture: "Solid Colour", thumbnail: "thumbnail image.jpg", fullSheet: "ash_grey_full.jpg", sample: "ash_grey_sample.jpg", description: "Contemporary grey shade for modern and minimal interior spaces.", dimensions: "8 ft × 4 ft", finish: "Matte", discount: "No", status: "Draft" },
    { id: "PRD-007", client: "Alpha Design", clientId: "CLI-0001", category: "Decorative Laminates", brand: "", catalogue: "Catalogue Alpha", catalogueId: "BRD-001", name: "Ivory Marble", designId: "ALP-005", texture: "Marble", thumbnail: "thumbnail image.jpg", fullSheet: "ivory_marble_full.jpg", sample: "ivory_marble_sample.jpg", description: "Elegant ivory marble pattern with subtle natural-looking veins.", dimensions: "8 ft × 4 ft", finish: "High Gloss", discount: "Yes", discountType: "Percentage", discountValue: "15", status: "Draft" },
  ],
  banners: [{ id: "BAN-001", name: "Room inspiration", image: "sample-banner.jpg", sequence: "1", expiry: "2026-12-31", status: "Scheduled" }],
  offers: [{ id: "OFF-001", name: "Sample percentage offer", type: "Percentage off", value: "10", validTill: "2026-12-31", scope: "Sample Surface Co. → Sample collection", terms: "Valid for the selected collection until the offer end date.", status: "Draft" }],
  ranges: [{ id: "RNG-001", name: "Sample collection", type: "Catalogue", brand: "Sample Surface Co.", status: "Active" }],
  designs: [{ id: "REQ-001", name: "Living room visualization", customer: "Sample Customer", raised: "2026-11-12", designer: "Sample Designer", status: "In progress", image: "Sample room image" }],
  designers: [{ id: "DSN-001", name: "Sample Designer", employeeId: "SAMPLE-EMP-01", whatsapp: "0000000000", modules: "Custom designs, Products", status: "Active" }],
  users: [{ id: "USR-001", name: "Sample Designer", role: "Designer", roleId: "SAMPLE-EMP-01", email: "designer@example.invalid", whatsapp: "+91 90000 00000", modules: ["Custom designs", "Products"], permissionType: "Custom" }],
  clients: [{ id: "CLI-001", name: "Sample Surface Co.", email: "client@example.invalid", gst: "SAMPLE-GST", brands: "Sample collection", enquiryMobile: "0000000000", salesMobile: "0000000000", onboarded: "2026-11-01", validTill: "2027-11-01", status: "Active" }],
  dealers: [{ id: "DLR-001", name: "Sample Dealer", client: "Sample Surface Co.", brand: "Sample collection", mobile: "0000000000", code: "SAMPLE-D01", email: "dealer@example.invalid", address: "Sample showroom address", gst: "SAMPLE-GST", pincodes: "600001", validTill: "2027-11-01", status: "Pending activation" }],
  enquiries: [{ id: "ENQ-001", name: "Warm woodgrain enquiry", customer: "Sample Customer", client: "Sample Surface Co.", raised: "2026-11-12", status: "Awaiting Client", question: "Is a physical sample available?" }],
  access: [{ id: "ACC-001", name: "Sample Surface Co.", dashboard: "Sales overview", validTill: "2027-11-01", status: "Active" }],
  orders: [
    { id: "ORD-001", name: "Dealer buy order", customer: "Sample Customer", client: "Sample Surface Co.", dealer: "Sample Dealer", route: "Dealer", design: "Warm woodgrain", quantity: "2", total: "Quote pending", placed: "2026-11-12", status: "Awaiting Dealer", tat: "Overdue", payment: "Not started" },
    { id: "ORD-002", name: "Direct buy order", customer: "Sample Customer", client: "Sample Surface Co.", dealer: "—", route: "Direct", design: "Soft stone", quantity: "1", total: "Quote pending", placed: "2026-11-13", status: "Awaiting Client", tat: "Within TAT", payment: "Not started" },
  ],
  packages: [{ id: "PKG-001", name: "Room visualization", price: "499", days: "30", status: "Active" }, { id: "PKG-002", name: "Professional custom design", price: "1499", days: "30", status: "Active" }],
  notifications: [{ id: "N-001", text: "Order ORD-001 is overdue for dealer confirmation.", time: "2026-11-14 09:30", recipient: "Admin" }],
}
