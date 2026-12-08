import { useApi, useSession } from "@dekovino/app-shell"
import { useUnreadNotificationCount, useMyDesignRequests } from "@dekovino/api-client"
import { appLinks } from "@dekovino/portal-kit/app-links"
import { BannerConsole, ECatalogueConsole, EnquiryConsole, OrderConsole, PartnerConsole, ProductConsole, PromotionConsole } from "@dekovino/admin-console"
import { AccountMenu } from "@dekovino/portal-kit/AccountMenu"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { SampleDataNotice } from "@dekovino/portal-kit/SampleDataNotice"
import { useEffect, useRef, useState } from "react"
import { can } from "./access"
import { modules, type ModuleId } from "./data"
import { DesignBoard } from "./design-board"
import { NotificationsPage } from "./notifications"
import { Button } from "./ui"
import { WorkDesk } from "./work-desk"

// Every screen uses the API: the work desk, request board, notifications and the shared consoles.
const apiRoutes = new Set<string>(["overview", "designs", "notifications", "clients", "dealers", "onboard-clients", "products", "banners", "catalogues", "promotions", "ranges", "enquiries", "orders"])
const restrictedHashes = new Set(["users", "user-management", "create-user"])

function routeFromHash(): ModuleId | "restricted" {
  const value = location.hash.replace(/^#\/?/, "").split("?")[0]
  if (restrictedHashes.has(value)) return "restricted"
  return modules.some(module => module.id === value) ? value as ModuleId : "overview"
}

function Restricted({ go }: { go: () => void }) { return <section className="restricted-page"><LocalIcon name="UserRoundX" size={34} /><p className="eyebrow">Access restricted</p><h1>User creation is not available</h1><p>The in-house Designer role cannot create users. Admin owns accounts and module permissions; direct links do not expose restricted controls.</p><Button icon="ArrowLeft" onClick={go}>Return to work desk</Button></section> }

export default function App() {
  const api = useApi()
  const { user, signOut } = useSession()
  const [route, setRoute] = useState<ModuleId | "restricted">(routeFromHash)
  const [mobileNav, setMobileNav] = useState(false)
  const [dark, setDark] = useState(() => localStorage.getItem("dk-designer-theme") === "dark")
  const mainRef = useRef<HTMLElement>(null)
  const current = modules.find(item => item.id === route) || modules[0]
  const unread = useUnreadNotificationCount(api.myNotifications)
  const openRequests = useMyDesignRequests(api.designerRequests, { openOnly: true, pageSize: 1 }).data?.totalCount ?? 0
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); localStorage.setItem("dk-designer-theme", dark ? "dark" : "light") }, [dark])
  useEffect(() => {
    function change() {
      setRoute(routeFromHash())
      setMobileNav(false)
      window.scrollTo({ top: 0, behavior: "auto" })
      requestAnimationFrame(() => mainRef.current?.focus({ preventScroll: true }))
    }
    addEventListener("hashchange", change); return () => removeEventListener("hashchange", change)
  }, [])
  function go(id: ModuleId) { window.location.assign(`#${id}`) }
  function openNotifications() { if (route !== "notifications") sessionStorage.setItem("dk-designer-notification-return", location.hash || "#overview"); go("notifications") }
  function returnFromNotifications() { const target = sessionStorage.getItem("dk-designer-notification-return") || "#overview"; location.assign(/^#(?:overview|designs|products|banners|promotions|clients|dealers|enquiries|orders)(?:\?|$)/.test(target) ? target : "#overview") }
  const allowed = route !== "restricted" && can(user, route)
  const areas = modules.filter(module => !["overview", "designs", "notifications"].includes(module.id) && can(user, module.id)).length
  return <div className="app-shell">
    <a className="skip-link" href="#main-content">Skip to main content</a>
    {mobileNav && <button className="backdrop" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
    <aside className="sidebar" data-open={mobileNav}>
      <div className="brand"><img src="./assets/logo.png" alt="DEKOVINO" /><span>DESIGNER</span><button className="icon-button mobile-close" onClick={() => setMobileNav(false)} aria-label="Close menu"><LocalIcon name="X" size={20} /></button></div>
      <nav className="designer-navigation" aria-label="Designer workspace">{[
        { label: "Work", ids: ["overview", "designs", "orders"] },
        { label: "Catalogue & content", ids: ["products", "catalogues", "banners", "promotions", "ranges"] },
        { label: "Partners & access", ids: ["onboard-clients", "clients", "dealers", "enquiries"] },
      ].map(group => ({ ...group, ids: group.ids.filter(id => can(user, id as ModuleId)) })).filter(group => group.ids.length).map(group => <section key={group.label} className="sidebar-nav-group" aria-label={group.label}><h2>{group.label}</h2>{group.ids.map(id => { const module = modules.find(item => item.id === id)!; return <button key={id} aria-current={route === id ? "page" : undefined} onClick={() => go(module.id)}><LocalIcon name={module.icon} size={20} /><span>{module.label}</span>{id === "designs" && <b aria-label={`${openRequests} open`}>{openRequests}</b>}</button> })}</section>)}</nav>
    </aside>
    <div className="main-column">
      <header className="topbar"><div className="topbar-title"><button className="icon-button menu-button" onClick={() => setMobileNav(true)} aria-label="Open navigation"><LocalIcon name="Menu" size={21} /></button><div><small>DESIGNER / {current.short.toUpperCase()}</small><strong>{current.label}</strong></div></div><div className="topbar-actions"><button className="icon-button" onClick={() => setDark(value => !value)} aria-label={`Use ${dark ? "light" : "dark"} theme`}><LocalIcon name={dark ? "Sun" : "Moon"} size={19} /></button><button className="icon-button" aria-label={`Notifications, ${unread} unread`} onClick={openNotifications}><LocalIcon name="Bell" size={19} />{unread > 0 && <i>{unread}</i>}</button><span className="permission-chip" title="Work areas granted by your administrator"><LocalIcon name="ShieldCheck" size={16} />{areas} {areas === 1 ? "work area" : "work areas"}</span><details className="persona-switch"><summary aria-label="Switch persona, currently Designer"><span><span className="persona-prefix">View as: </span><strong>Designer</strong></span><LocalIcon name="ChevronDown" size={15} /></summary><div><a href={appLinks.customer}>Customer</a><a href={appLinks.admin}>Admin</a><a href="./" aria-current="page">Designer</a><a href={appLinks.client}>Client</a><a href={appLinks.dealer}>Dealer</a></div></details><AccountMenu name={user?.fullName || user?.email || "Signed in"} role="In-house designer" Icon={LocalIcon} note={null} onSignOut={() => void signOut()} /></div></header>
      <main id="main-content" ref={mainRef} tabIndex={-1}>{allowed && !apiRoutes.has(route) && <SampleDataNotice Icon={LocalIcon} />}{!allowed ? <Restricted go={() => go("overview")} /> : route === "overview" ? <WorkDesk go={go} /> : route === "notifications" ? <NotificationsPage onBack={returnFromNotifications} /> : route === "designs" ? <DesignBoard /> : route === "clients" || route === "dealers" || route === "onboard-clients" ? <PartnerConsole key={route} kind={route === "dealers" ? "dealers" : "clients"} onboard={route === "onboard-clients"} area="Designer" Icon={LocalIcon}/> : route === "catalogues" ? <ECatalogueConsole area="Designer" Icon={LocalIcon} /> : route === "promotions" ? <PromotionConsole key="promotions" kind="promo-codes" section="promotions" area="Designer" Icon={LocalIcon} /> : route === "ranges" ? <PromotionConsole key="ranges" kind="discounted-ranges" area="Designer" Icon={LocalIcon} /> : route === "products" ? <ProductConsole area="Designer" Icon={LocalIcon} /> : route === "banners" ? <BannerConsole area="Designer" Icon={LocalIcon} /> : route === "enquiries" ? <EnquiryConsole area="Designer" Icon={LocalIcon} /> : route === "orders" ? <OrderConsole area="Designer" Icon={LocalIcon} /> : null}</main>
    </div>
    <nav className="mobile-tabs" aria-label="Quick navigation">{modules.filter(module=>["overview","designs","products","banners"].includes(module.id)&&can(user, module.id)).map(module => <button key={module.id} aria-current={route === module.id ? "page" : undefined} onClick={() => go(module.id)}><LocalIcon name={module.icon} size={19} /><span>{module.short}</span></button>)}</nav>
  </div>
}
