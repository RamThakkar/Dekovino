// The admin app's screens and navigation. Every screen reads and saves through the API.
export type ModuleId = "overview" | "catalogues" | "products" | "categories" | "pincodes" | "banners" | "offers" | "ranges" | "designs" | "packages" | "users" | "designers" | "onboard-clients" | "clients" | "brand-management" | "enquiries" | "access" | "dealers" | "orders" | "payments" | "notifications" | "system"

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
  { id: "payments", label: "Payments & subscriptions", icon: "WalletCards", group: "Payments & subscriptions", description: "Online payments, tax invoices (PDF and monthly CSV) and the order billing queue." },
  { id: "system", label: "System health", icon: "Activity", group: "System health", description: "See whether the platform is working and whether messages went out." },
  { id: "notifications", label: "Notifications", icon: "Bell", group: "Notifications", description: "See order alerts and follow-up requests recorded in this workspace." },
]

export const primaryNavigation: { label: string; icon: string; landing: ModuleId }[] = [
  { label: "Clients", icon: "Building2", landing: "onboard-clients" },
  { label: "Platform", icon: "PanelsTopLeft", landing: "products" },
  { label: "Users", icon: "UsersRound", landing: "users" },
  { label: "Dealers", icon: "Store", landing: "dealers" },
  { label: "Buy orders", icon: "ShoppingBag", landing: "orders" },
  { label: "Payments & subscriptions", icon: "WalletCards", landing: "payments" },
  { label: "System health", icon: "Activity", landing: "system" },
]
