// The designer app's screens and navigation. Every screen reads and saves through the API.
export type ModuleId = "catalogues" | "ranges" | "onboard-clients" | "overview" | "notifications" | "designs" | "scenes" | "products" | "banners" | "promotions" | "clients" | "enquiries" | "dealers" | "orders" | "packages"

export const modules: { id: ModuleId; label: string; short: string; icon: string; note: string }[] = [
  { id: "overview", label: "Work desk", short: "Desk", icon: "LayoutDashboard", note: "Assigned work and module access" },
  { id: "designs", label: "Design requests", short: "Designs", icon: "PanelsTopLeft", note: "Return customer visualisations" },
  { id: "scenes", label: "Scene library", short: "Scenes", icon: "Images", note: "Sample rooms for the visualizer" },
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
  { id: "packages", label: "Package prices", short: "Packages", icon: "Package", note: "Maintain design package prices" },
  { id: "orders", label: "Order watch", short: "Orders", icon: "PackageSearch", note: "Monitor and send nudges" },
]

/** The Platform page's tabs, in the approved design's order. Each tab is one of the screens above. */
export const platformTabs: { id: ModuleId; label: string }[] = [
  { id: "catalogues", label: "Upload e-catalogue" },
  { id: "products", label: "Products" },
  { id: "banners", label: "Banners" },
  { id: "promotions", label: "Promo codes" },
  { id: "ranges", label: "Discounted range" },
  { id: "designs", label: "Custom designs" },
  { id: "packages", label: "Package prices" },
  { id: "scenes", label: "Scene library" },
]
export const isPlatformModule = (id: string) => platformTabs.some(tab => tab.id === id)
