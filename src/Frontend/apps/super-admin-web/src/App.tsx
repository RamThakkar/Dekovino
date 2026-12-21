import { appLinks } from "@dekovino/portal-kit/app-links"
import {
  BannerConsole, CategoryConsole, DashboardAccessConsole, DesignRequestConsole, DesignerConsole, ECatalogueConsole, EnquiryConsole, OrderConsole,
  NotificationConsole, PackageConsole, SystemHealthConsole, PartnerConsole, PaymentConsole, PincodeConsole, ProductConsole, PromotionConsole, UserConsole,
} from "@dekovino/admin-console"
import { AccountMenu } from "@dekovino/portal-kit/AccountMenu"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { useUnreadNotifications } from "@dekovino/api-client"
import { ChangePasswordDialog, ErrorPage, useNoticeToasts, useApi, useSession, useTheme, useUnknownPage, useTransient } from "@dekovino/app-shell"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { modules, primaryNavigation, type ModuleId } from "./navigation"
import { BrandManagement } from "./brand-management"
import { OverviewContent } from "./overview"



function currentModule(): ModuleId {
  const id = location.hash.replace(/^#/, "").split("?")[0] as ModuleId
  return modules.some(module => module.id === id) ? id : "overview"
}


function SectionHeading({ eyebrow, title, description, action, onBack, backLabel }: { eyebrow: string; title: string; description: string; action?: ReactNode; onBack?: () => void; backLabel?: string }) {
  return <div className="section-heading"><div><p className="eyebrow">{eyebrow}</p><ModuleTitle Icon={LocalIcon} onBack={onBack || (currentModule() === "overview" ? undefined : () => { location.hash = "overview" })} label={backLabel || "Back to dashboard"}>{title}</ModuleTitle><p>{description}</p></div>{action}</div>
}

function App() {
  const { user, signOut, signedInHere } = useSession()
  // Someone who has just signed in starts at Overview, even if the address still points at the page they were last on
  // (a reload with a live session keeps its place; a link to one record, which has a "?", is kept too).
  const [section, setSection] = useState<ModuleId>(() => {
    if (signedInHere && !location.hash.includes("?") && currentModule() !== "overview") history.replaceState(null, "", `${location.pathname}${location.search}#overview`)
    return currentModule()
  })
  const [mobileNav, setMobileNav] = useState(false)
  const [changingPassword, setChangingPassword] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem("dk-admin-sidebar-collapsed") === "true")
  const [subnavOpen, setSubnavOpen] = useState(false)
  const [message, setMessage] = useTransient("", 6000)
  const api = useApi()
  // The bell counts the admin's own unread notifications.
  const liveNotices = useUnreadNotifications(api.myNotifications)
  const unread = liveNotices.count
  useNoticeToasts(liveNotices.items, liveNotices.ready)
  const { theme, setTheme } = useTheme()
  const unknownPage = useUnknownPage(id => modules.some(item => item.id === id))
  const module = modules.find(item => item.id === section) || modules[0]
  const secondaryPages = modules.filter(item => item.group === module.group && (module.group === "Platform" || module.group === "Clients" || module.group === "Users"))

  useEffect(() => { localStorage.setItem("dk-admin-sidebar-collapsed", String(sidebarCollapsed)) }, [sidebarCollapsed])
  // A new screen opens at the top of the page (the page's own smooth scrolling would animate it, so jump).
  const opened = useRef(section)
  useEffect(() => {
    if (opened.current === section) return
    opened.current = section
    window.scrollTo({ top: 0, behavior: "instant" })
  }, [section])
  useEffect(() => {
    const update = () => { setSection(currentModule()); setMobileNav(false); setSubnavOpen(false); setMessage("") }
    window.addEventListener("hashchange", update)
    window.addEventListener("popstate", update)
    return () => { window.removeEventListener("hashchange", update); window.removeEventListener("popstate", update) }
  }, [setMessage])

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

  function overview() {
    return <><SectionHeading eyebrow="Admin workspace" title="Overview" description="Review the work that needs attention across orders, enquiries and design requests." /><OverviewContent go={go} /></>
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
        <div className="topbar-actions"><Button variant="ghost" size="icon" className="notification-trigger" aria-label={`Notifications, ${unread} unread`} aria-current={section === "notifications" ? "page" : undefined} onClick={() => go("notifications")}><LocalIcon name="Bell" size={19} />{unread > 0 && <span className="notification-count">{unread}</span>}</Button><Button variant="ghost" size="icon" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}><LocalIcon name={theme === "dark" ? "Sun" : "Moon"} size={19} /></Button><AccountMenu onChangePassword={() => setChangingPassword(true)} name={user?.fullName || user?.email || "Signed in"} role={user?.roles.join(", ") || "Admin"} Icon={LocalIcon} note={null} onSignOut={() => void signOut()} />{changingPassword && <ChangePasswordDialog onClose={() => setChangingPassword(false)} />}</div>
      </header>
      <main id="main" className="main-content" tabIndex={-1}>
        {message && <div className="feedback" role="status"><LocalIcon name="CircleCheck" size={18} /><span>{message}</span><Button variant="ghost" size="icon-sm" aria-label="Dismiss message" onClick={() => setMessage("")}><LocalIcon name="X" size={16} /></Button></div>}
        {secondaryNavigation()}
        {unknownPage && <ErrorPage code={404} home="#overview" primary={{ label: "Back to Dashboard", href: "#overview" }} secondary={{ label: "Go to the Storefront", href: appLinks.customer }} />}
        {section === "overview" ? overview() : <ApiScreen section={section} />}
      </main>
    </div>
    {mobileNav && <button className="nav-backdrop" aria-label="Close category menu" onClick={() => setMobileNav(false)} />}
  </div>
}

/** Every screen reads and saves through the API (packages/admin-console and Brand Management). */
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
    case "payments": return <PaymentConsole Icon={LocalIcon} />
    case "notifications": return <NotificationConsole Icon={LocalIcon} />
    case "system": return <SystemHealthConsole Icon={LocalIcon} />
    default: return null
  }
}

export default App
