import { useClientNotifications, useClientProfile, useOverview } from "@dekovino/api-client"
import { ErrorPage, isUnknownPage, useApi, useSession, useTheme } from "@dekovino/app-shell"
import { AccountMenu } from "@dekovino/portal-kit/AccountMenu"
import { appLinks } from "@dekovino/portal-kit/app-links"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { useEffect, useState } from "react"
import { Dealers } from "./dealers"
import { Enquiries } from "./enquiries"
import { Notices } from "./notices"
import { Orders } from "./orders"
import { Overview } from "./overview"
import { RequestToAdmin } from "./requests"
import { currentSection, go, recordFromHash, sections, type Section } from "./ui"

// Nav badges come from the overview counts (Overview:Client:Metrics).
const badgeMetric: Partial<Record<Section, string>> = {
  dealers: "dealers-pending-activation",
  enquiries: "enquiries-awaiting-reply",
  "dealer-orders": "dealer-orders-overdue",
  "direct-orders": "direct-orders-to-confirm",
}

export default function App() {
  const api = useApi()
  const { user, signOut } = useSession()
  const { theme, setTheme } = useTheme()
  const [section, setSection] = useState<Section>(currentSection)
  const [selected, setSelected] = useState<string | null>(recordFromHash)
  const [mobileNav, setMobileNav] = useState(false)
  const [showRequest, setShowRequest] = useState(false)
  const overview = useOverview(api.overview, "client")
  const profile = useClientProfile(api.client)
  const unread = useClientNotifications(api.client, { pendingOnly: true, pageSize: 1 }).data?.totalCount ?? 0

  useEffect(() => {
    const update = () => { setSection(currentSection()); setSelected(recordFromHash()); setMobileNav(false); requestAnimationFrame(() => document.getElementById("main")?.focus()) }
    addEventListener("hashchange", update); addEventListener("popstate", update)
    return () => { removeEventListener("hashchange", update); removeEventListener("popstate", update) }
  }, [])

  const count = (id: Section) => overview.data?.metrics.find(metric => metric.key === badgeMetric[id])?.value ?? 0
  const company = profile.data?.name ?? "Your company"

  return <div className="app-shell">
    <a className="skip-link" href="#main">Skip to main content</a>
    <aside className="sidebar" data-open={mobileNav} aria-label="Client workspace navigation">
      <div className="brand"><img src="./assets/logo.png" alt="DEKOVINO" /><span>CLIENT</span><button className="icon-button mobile-close" aria-label="Close navigation" onClick={() => setMobileNav(false)}><LocalIcon name="X" size={19} /></button></div>
      <nav>{sections.filter(item => item.id !== "notices").map(item => <button key={item.id} aria-current={section === item.id ? "page" : undefined} onClick={() => go(item.id)}><LocalIcon name={item.icon} size={19} /><span className="nav-label">{item.label}</span>{count(item.id) ? <b>{count(item.id)}</b> : null}</button>)}</nav>
    </aside>
    {mobileNav && <button className="backdrop" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
    <div className="main-column">
      <header className="topbar"><div className="topbar-title"><button className="icon-button menu-button" aria-label="Open navigation" onClick={() => setMobileNav(true)}><LocalIcon name="Menu" size={20} /></button><div><small>{company.toUpperCase()}</small><strong>{sections.find(item => item.id === section)?.label}</strong></div></div>
        <div className="topbar-actions"><button className="icon-button" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}><LocalIcon name={theme === "dark" ? "Sun" : "Moon"} size={19} /></button><button className="icon-button" aria-label={`Notifications, ${unread} unread`} onClick={() => go("notices")}><LocalIcon name="Bell" size={19} />{unread ? <i>{unread}</i> : null}</button><details className="persona-switch"><summary aria-label="Switch persona, currently Client"><span><span className="persona-prefix">View as: </span><strong>Client</strong></span><LocalIcon name="ChevronDown" size={15} /></summary><div><a href={appLinks.customer}>Customer</a><a href={appLinks.admin}>Admin</a><a href={appLinks.designer}>Designer</a><a href="./" aria-current="page">Client</a></div></details><AccountMenu name={user?.fullName || user?.email || company} role={company} Icon={LocalIcon} note={null} onResetPassword={() => setShowRequest(true)} onSignOut={() => void signOut()} /></div></header>
      <main id="main" tabIndex={-1}>
        {showRequest && <RequestToAdmin onClose={() => setShowRequest(false)} />}
        {isUnknownPage(id => sections.some(item => item.id === id)) && <ErrorPage code={404} home="#overview" primary={{ label: "Back to Dashboard", href: "#overview" }} secondary={{ label: "Go to the Storefront", href: appLinks.customer }} />}
        {section === "overview" && <Overview />}
        {section === "dealers" && <Dealers selected={selected} />}
        {section === "enquiries" && <Enquiries selected={selected} />}
        {section === "dealer-orders" && <Orders key="dealer" route="Dealer" selected={selected} />}
        {section === "direct-orders" && <Orders key="direct" route="Direct" selected={selected} />}
        {section === "notices" && <Notices />}
      </main>
    </div>
    <nav className="mobile-tabs" aria-label="Quick navigation">{sections.slice(0, 5).map(item => <button key={item.id} aria-current={section === item.id ? "page" : undefined} onClick={() => go(item.id)}><LocalIcon name={item.icon} size={19} /><span>{item.short}</span></button>)}</nav>
  </div>
}
