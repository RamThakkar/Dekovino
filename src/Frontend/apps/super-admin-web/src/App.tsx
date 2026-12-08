import { appLinks } from "@dekovino/portal-kit/app-links"
import { completeDemoOrder } from "@dekovino/portal-kit/demo-records"
import {
  BannerConsole, CategoryConsole, DashboardAccessConsole, DesignRequestConsole, DesignerConsole, ECatalogueConsole, EnquiryConsole, OrderConsole,
  PackageConsole, PartnerConsole, PincodeConsole, ProductConsole, PromotionConsole, UserConsole,
} from "@dekovino/admin-console"
import { useLocalData, type DemoNotice } from "@dekovino/portal-kit/feedback-state"
import { AccountMenu } from "@dekovino/portal-kit/AccountMenu"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import { SampleDataNotice } from "@dekovino/portal-kit/SampleDataNotice"
import { useEffect, useState, type ReactNode } from "react"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { useSession, useTheme } from "@dekovino/app-shell"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { initialData, modules, primaryNavigation, type DemoData, type ModuleId } from "./data"
import { PaymentsPage } from "./payments-page"
import { BrandManagement } from "./brand-management"
import { OverviewContent } from "./overview"


// Every screen reads and saves through the API except notifications and payments, which
// still show browser-local sample data and say so.
const apiSections = new Set<ModuleId>(modules.map(item => item.id).filter(id => id !== "notifications" && id !== "payments"))

const storageKey = "dk-admin-demo-v1"
const productSeedKey = "dk-admin-products-workbook-v2"
function readData(): DemoData {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || "null") as DemoData | null
    if (stored && Array.isArray(stored.orders) && Array.isArray(stored.products) && Array.isArray(stored.notifications)) {
      const previous = JSON.stringify(stored)
      const updated = previous
        .replaceAll("DEMO-", "SAMPLE-")
        .replaceAll("Demo Surface Co.", "Sample Surface Co.")
        .replaceAll("Demo Customer", "Sample Customer")
        .replaceAll("Demo Dealer", "Sample Dealer")
        .replaceAll("Demo Designer", "Sample Designer")
        .replaceAll("demo-banner.jpg", "sample-banner.jpg")
        .replaceAll("Fictional product record for the Admin preview.", "Sample laminate design for catalogue review.")
        .replaceAll("Fictional room upload", "Sample room image")
        .replaceAll("Fictional shop address", "Sample showroom address")
        .replaceAll('"terms":"Preview only"', '"terms":"Valid for the selected collection until the offer end date."')
        .replaceAll("ORD-001 is beyond the configured confirmation TAT.", "Order ORD-001 is overdue for dealer confirmation.")
      if (updated !== previous) localStorage.setItem(storageKey, updated)
      const restored = JSON.parse(updated) as DemoData
      if (!localStorage.getItem(productSeedKey)) {
        const seen = new Set(restored.products.map(product => product.designId))
        const additions = initialData.products.filter(product => product.designId.startsWith("ALP-") && !seen.has(product.designId))
        const usedIds = new Set(restored.products.map(product => product.id))
        let nextId = Math.max(2, ...restored.products.map(product => Number(product.id.split("-").at(-1)) || 0)) + 1
        restored.products.push(...additions.map(product => {
          if (!usedIds.has(product.id)) { usedIds.add(product.id); return structuredClone(product) }
          const copy = { ...product, id: `PRD-${String(nextId++).padStart(3, "0")}` }; usedIds.add(copy.id); return copy
        }))
        localStorage.setItem(productSeedKey, "loaded")
      }
      restored.orders = restored.orders.map(row => ({...row, dealerMobile: row.dealerMobile || (row.route === "Direct" ? "Not applicable" : restored.dealers.find(d=>d.name===row.dealer)?.mobile || "Not provided"), brandName: row.brandName || "Not provided", deliveryAddress: row.deliveryAddress || "Not provided", currentOrderStatus: row.currentOrderStatus || "Order placed"}));
      restored.orders = restored.orders.map(completeDemoOrder);
      return { ...restored, ranges: Array.isArray(stored.ranges) ? stored.ranges : structuredClone(initialData.ranges), users: Array.isArray(stored.users) ? stored.users : structuredClone(initialData.users) }
    }
  } catch { /* Reset corrupt preview data to the fictional scenario. */ }
  localStorage.setItem(productSeedKey, "loaded")
  const fresh = structuredClone(initialData); fresh.orders = fresh.orders.map(row=>({...row,dealerMobile:row.route === "Direct" ? "Not applicable" : fresh.dealers.find(d=>d.name===row.dealer)?.mobile || "Not provided",brandName:"Not provided",deliveryAddress:"Not provided",currentOrderStatus:"Order placed"})); fresh.orders = fresh.orders.map(completeDemoOrder); return fresh
}

function currentModule(): ModuleId {
  const id = location.hash.replace(/^#/, "").split("?")[0] as ModuleId
  return modules.some(module => module.id === id) ? id : "overview"
}


function SectionHeading({ eyebrow, title, description, action, onBack, backLabel }: { eyebrow: string; title: string; description: string; action?: ReactNode; onBack?: () => void; backLabel?: string }) {
  return <div className="section-heading"><div><p className="eyebrow">{eyebrow}</p><ModuleTitle Icon={LocalIcon} onBack={onBack || (currentModule() === "overview" ? undefined : () => { location.hash = "overview" })} label={backLabel || "Back to dashboard"}>{title}</ModuleTitle><p>{description}</p></div>{action}</div>
}

function EmptyList({ search, label = "records", actionLabel }: { search: boolean; label?: string; actionLabel?: string }) { return <Empty className="empty-result"><EmptyHeader><EmptyMedia variant="icon"><LocalIcon name={search ? "SearchX" : "Inbox"} size={18} /></EmptyMedia><EmptyTitle>{search ? "No matching results" : `No ${label.toLowerCase()} yet`}</EmptyTitle><EmptyDescription>{search ? "Try a different keyword or status." : actionLabel ? `Choose ${actionLabel} to create the first one.` : "New items will appear here when available."}</EmptyDescription></EmptyHeader></Empty> }

function App() {
  const [section, setSection] = useState<ModuleId>(currentModule)
  // Notifications and payments are not wired yet; they still read the browser-local sample data.
  const [data] = useState<DemoData>(readData)
  const [mobileNav, setMobileNav] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem("dk-admin-sidebar-collapsed") === "true")
  const [subnavOpen, setSubnavOpen] = useState(false)
  const [message, setMessage] = useState("")
  const [externalNotices] = useLocalData<DemoNotice[]>("dk-feedback-notifications-v1",()=>[])
  const allNotices = [...externalNotices,...data.notifications]
  const { theme, setTheme } = useTheme()
  const { user, signOut } = useSession()
  const module = modules.find(item => item.id === section) || modules[0]
  const secondaryPages = modules.filter(item => item.group === module.group && (module.group === "Platform" || module.group === "Clients" || module.group === "Users"))

  useEffect(() => { localStorage.setItem("dk-admin-sidebar-collapsed", String(sidebarCollapsed)) }, [sidebarCollapsed])
  useEffect(() => {
    const update = () => { setSection(currentModule()); setMobileNav(false); setSubnavOpen(false); setMessage("") }
    window.addEventListener("hashchange", update)
    window.addEventListener("popstate", update)
    return () => { window.removeEventListener("hashchange", update); window.removeEventListener("popstate", update) }
  }, [])

  // Each screen keeps its place in the hash and follows hash changes, so moving between
  // screens is a real hash change.
  function go(id: ModuleId) { location.hash = id; setSection(id); setMobileNav(false); setSubnavOpen(false); setMessage("") }
  function secondaryNavigation() {
    if (!secondaryPages.length) return null
    return <>
      <nav className="subnav-desktop" aria-label={`${module.group} pages`}>{secondaryPages.map(item => <a key={item.id} href={`#${item.id}`} aria-current={section === item.id ? "page" : undefined}>{item.label}</a>)}</nav>
      <div className="subnav-mobile"><button type="button" aria-expanded={subnavOpen} aria-controls="subnav-mobile-list" onClick={() => setSubnavOpen(!subnavOpen)}><span><small>{module.group} page</small><strong>{module.label}</strong></span><LocalIcon name="ChevronDown" size={18} /></button>{subnavOpen && <nav id="subnav-mobile-list" aria-label={`${module.group} pages`}>{secondaryPages.map(item => <a key={item.id} href={`#${item.id}`} aria-current={section === item.id ? "page" : undefined} onClick={() => setSubnavOpen(false)}>{item.label}</a>)}</nav>}</div>
    </>
  }

  function paymentsPage() {
    return <PaymentsPage orders={data.orders} packages={data.packages} onOpenOrders={() => go("orders")} onOpenOrder={() => go("orders")} onOpenPackages={() => go("packages")} />
  }

  function overview() {
    return <><SectionHeading eyebrow="Admin workspace" title="Overview" description="Review the work that needs attention across orders, enquiries and design requests." /><OverviewContent go={go} /></>
  }

  function notifications() {
    return <><SectionHeading eyebrow="Admin workspace" title="Notifications" description="Review order alerts and follow-up requests recorded in this workspace." /><Card><CardHeader><CardTitle>Recent activity</CardTitle><CardDescription>{allNotices.length} {allNotices.length === 1 ? "item" : "items"} recorded</CardDescription></CardHeader><CardContent>{allNotices.length ? <div className="notice-list">{allNotices.map(item => <article key={item.id}><span className="attention-mark"><LocalIcon name="Bell" size={17} /></span><div><strong>{item.text}</strong><small>For: {item.recipient} · {item.time}</small></div></article>)}</div> : <EmptyList search={false} label="notifications" />}</CardContent></Card></>
  }


  return <div className="admin-layout" data-sidebar-collapsed={sidebarCollapsed}>
    <a className="skip-link" href="#main" onClick={event => { event.preventDefault(); document.getElementById("main")?.focus() }}>Skip to main content</a>
    <aside className="sidebar" id="admin-sidebar" data-open={mobileNav}>
      <div className="sidebar-brand"><img src="./assets/logo.png" alt="DEKOVINO" /><Badge variant="outline">ADMIN</Badge><Button variant="ghost" size="icon-sm" className="sidebar-toggle" aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} aria-controls="admin-sidebar" aria-expanded={!sidebarCollapsed} onClick={() => setSidebarCollapsed(!sidebarCollapsed)}><LocalIcon name={sidebarCollapsed ? "PanelLeftOpen" : "PanelLeftClose"} size={18} /></Button></div>
      <div className="sidebar-caption">Admin workspace</div>
      <nav aria-label="Admin categories" className="primary-nav">
        <button type="button" aria-label={sidebarCollapsed ? "Overview" : undefined} title={sidebarCollapsed ? "Overview" : undefined} aria-current={section === "overview" ? "page" : undefined} onClick={() => go("overview")}><LocalIcon name="LayoutDashboard" size={19} /><span>Overview</span></button>
        <div className="primary-nav-divider" />
        {primaryNavigation.map(item => <button type="button" key={item.label} aria-label={sidebarCollapsed ? item.label : undefined} title={sidebarCollapsed ? item.label : undefined} aria-current={module.group === item.label ? "page" : undefined} onClick={() => go(item.landing)}><LocalIcon name={item.icon} size={19} /><span>{item.label}</span></button>)}
      </nav>

    </aside>
    <div className="main-column">
      <header className="topbar">
        <div className="topbar-left"><Button variant="ghost" size="icon" className="mobile-menu" aria-label={mobileNav ? "Close category menu" : "Open category menu"} onClick={() => setMobileNav(!mobileNav)}><LocalIcon name={mobileNav ? "X" : "Menu"} size={20} /></Button><div><small>DEKOVINO / ADMIN</small><strong>{module.group === "Workspace" || module.group === "Notifications" || module.group === module.label ? module.label : `${module.group} / ${module.label}`}</strong></div></div>
        <div className="topbar-actions"><Button variant="ghost" size="icon" className="notification-trigger" aria-label={`Notifications, ${allNotices.length} items`} aria-current={section === "notifications" ? "page" : undefined} onClick={() => go("notifications")}><LocalIcon name="Bell" size={19} />{allNotices.length > 0 && <span className="notification-count">{allNotices.length}</span>}</Button><Button variant="ghost" size="icon" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}><LocalIcon name={theme === "dark" ? "Sun" : "Moon"} size={19} /></Button><details className="persona-switch"><summary><span>View as: <strong>Admin</strong></span><LocalIcon name="ChevronDown" size={16} /></summary><div className="persona-menu"><a href={appLinks.customer}>Customer</a><a href="./" aria-current="page">Admin</a><a href={appLinks.designer}>Designer</a><a href={appLinks.client}>Client</a><a href={appLinks.dealer}>Dealer</a></div></details><AccountMenu name={user?.fullName || user?.email || "Signed in"} role={user?.roles.join(", ") || "Admin"} Icon={LocalIcon} note={null} onSignOut={() => void signOut()} /></div>
      </header>
      <main id="main" className="main-content" tabIndex={-1}>
        {message && <div className="feedback" role="status"><LocalIcon name="CircleCheck" size={18} /><span>{message}</span><Button variant="ghost" size="icon-sm" aria-label="Dismiss message" onClick={() => setMessage("")}><LocalIcon name="X" size={16} /></Button></div>}
        {secondaryNavigation()}
        {!apiSections.has(section) && <SampleDataNotice Icon={LocalIcon} />}
        {section === "overview" ? overview() : section === "notifications" ? notifications() : section === "payments" ? paymentsPage() : <ApiScreen section={section} />}
      </main>
    </div>
    {mobileNav && <button className="nav-backdrop" aria-label="Close category menu" onClick={() => setMobileNav(false)} />}
  </div>
}

/** The screens that read and save through the API (packages/admin-console and Brand Management). */
function ApiScreen({ section }: { section: ModuleId }) {
  switch (section) {
    case "onboard-clients": return <PartnerConsole key="onboard" kind="clients" Icon={LocalIcon} onboard />
    case "clients":
    case "dealers": return <PartnerConsole key={section} kind={section} Icon={LocalIcon} />
    case "brand-management": return <BrandManagement />
    case "products": return <ProductConsole Icon={LocalIcon} />
    case "categories": return <CategoryConsole Icon={LocalIcon} />
    case "banners": return <BannerConsole Icon={LocalIcon} />
    case "catalogues": return <ECatalogueConsole Icon={LocalIcon} />
    case "offers": return <PromotionConsole key="offers" kind="promo-codes" Icon={LocalIcon} />
    case "ranges": return <PromotionConsole key="ranges" kind="discounted-ranges" Icon={LocalIcon} />
    case "packages": return <PackageConsole Icon={LocalIcon} />
    case "designs": return <DesignRequestConsole Icon={LocalIcon} />
    case "orders": return <OrderConsole Icon={LocalIcon} />
    case "enquiries": return <EnquiryConsole Icon={LocalIcon} />
    case "users": return <UserConsole Icon={LocalIcon} />
    case "designers": return <DesignerConsole Icon={LocalIcon} />
    case "access": return <DashboardAccessConsole Icon={LocalIcon} />
    case "pincodes": return <PincodeConsole Icon={LocalIcon} />
    default: return null
  }
}

export default App
