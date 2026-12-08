import { useDealerProfile, useUnreadNotificationCount } from "@dekovino/api-client"
import { QueryState, useApi, useSession, useTheme } from "@dekovino/app-shell"
import { AccountMenu } from "@dekovino/portal-kit/AccountMenu"
import { appLinks } from "@dekovino/portal-kit/app-links"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { useEffect, useState } from "react"
import { OrdersScreen } from "./orders"
import { Access, ActivateBrands, Notifications, Overview } from "./screens"
import { currentSection, go, navItems, recordFromHash, type Section } from "./ui"

const NOTIFICATION_RETURN = "dk-dealer-notifications-return"

/** The dealer workspace on the API: overview, the three order lists, notifications, access and brands. */
function App() {
  const api = useApi()
  const { signOut } = useSession()
  const { theme, setTheme } = useTheme()
  const [section, setSection] = useState<Section>(currentSection)
  const [record, setRecord] = useState(recordFromHash)
  const [mobileNav, setMobileNav] = useState(false)
  const profile = useDealerProfile(api.dealer)
  const unread = useUnreadNotificationCount(api.myNotifications)

  useEffect(() => {
    const update = () => { setSection(currentSection()); setRecord(recordFromHash()); setMobileNav(false) }
    addEventListener("hashchange", update)
    addEventListener("popstate", update)
    return () => { removeEventListener("hashchange", update); removeEventListener("popstate", update) }
  }, [])

  function openNotifications() {
    if (section !== "notifications") sessionStorage.setItem(NOTIFICATION_RETURN, location.hash || "#overview")
    go("notifications")
  }
  function returnFromNotifications() {
    const previous = sessionStorage.getItem(NOTIFICATION_RETURN) ?? ""
    location.hash = /^#(?:overview|requests|fulfilment|completed|access)(?:\?|$)/.test(previous) ? previous : "overview"
  }
  const toggleTheme = () => setTheme(theme === "dark" ? "light" : "dark")

  return <QueryState query={profile} label="your dealer account">{dealer => {
    if (!dealer.activeBrandIds.length) {
      return <main className="access-gate">
        <div className="gate-topbar"><img src="./assets/logo.png" alt="DEKOVINO" /><div><span>DEALER</span>
          <button type="button" className="icon-button" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} onClick={toggleTheme}><LocalIcon name={theme === "dark" ? "Sun" : "Moon"} size={19} /></button>
          <button type="button" className="text-button" onClick={() => void signOut()}>Sign out</button></div></div>
        <ActivateBrands profile={dealer} />
      </main>
    }
    const content = section === "overview" ? <Overview profile={dealer} />
      : section === "requests" || section === "fulfilment" || section === "completed" ? <OrdersScreen key={section} section={section} selected={record} />
      : section === "notifications" ? <Notifications back={returnFromNotifications} />
      : <Access profile={dealer} />
    return <div className="app-shell">
      <a className="skip-link" href="#main">Skip to main content</a>
      <aside className="sidebar" data-open={mobileNav}><div className="brand"><img src="./assets/logo.png" alt="DEKOVINO" /><span>DEALER</span><button type="button" className="icon-button mobile-close" aria-label="Close menu" onClick={() => setMobileNav(false)}><LocalIcon name="X" size={20} /></button></div>
        <nav aria-label="Dealer workspace">{[{ label: "Work", ids: ["overview"] }, { label: "Orders", ids: ["requests", "fulfilment", "completed"] }, { label: "Account", ids: ["access"] }].map(group =>
          <section className="sidebar-nav-group" key={group.label} aria-label={group.label}><h2>{group.label}</h2>{navItems.filter(item => group.ids.includes(item.id)).map(item =>
            <button type="button" key={item.id} aria-current={section === item.id ? "page" : undefined} onClick={() => go(item.id)}><LocalIcon name={item.icon} size={19} /><span>{item.label}</span></button>)}</section>)}</nav></aside>
      <div className="main-column">
        <header className="topbar"><div className="topbar-title"><button type="button" className="icon-button menu-button" aria-label="Open menu" onClick={() => setMobileNav(true)}><LocalIcon name="Menu" size={20} /></button><div><small>DEKOVINO / DEALER</small><strong>{navItems.find(item => item.id === section)?.label}</strong></div></div>
          <div className="topbar-actions">
            <button type="button" className="icon-button" aria-label={`Open notifications, ${unread} unread`} title="Open notifications" aria-current={section === "notifications" ? "page" : undefined} onClick={openNotifications}><LocalIcon name="Bell" size={19} />{unread > 0 && <i>{unread}</i>}</button>
            <button type="button" className="icon-button" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} onClick={toggleTheme}><LocalIcon name={theme === "dark" ? "Sun" : "Moon"} size={19} /></button>
            <details className="persona-switch"><summary aria-label="Switch persona, currently Dealer"><span><span className="persona-prefix">View as: </span><strong>Dealer</strong></span><LocalIcon name="ChevronDown" size={15} /></summary><div><a href={appLinks.customer}>Customer</a><a href={appLinks.admin}>Admin</a><a href={appLinks.designer}>Designer</a><a href={appLinks.client}>Client</a><a href="./" aria-current="page">Dealer</a></div></details>
            <AccountMenu name={dealer.name} role={`Dealer · ${dealer.code}`} Icon={LocalIcon} note={null} onSignOut={() => void signOut()} />
          </div></header>
        <main id="main" tabIndex={-1}>{content}</main>
        <nav className="mobile-tabs" aria-label="Primary Dealer navigation">{navItems.slice(0, 4).map(item => <button type="button" key={item.id} aria-current={section === item.id ? "page" : undefined} onClick={() => go(item.id)}><LocalIcon name={item.icon} size={20} /><span>{item.id === "requests" ? "Requests" : item.id === "fulfilment" ? "Fulfil" : item.label}</span></button>)}</nav>
      </div>
      {mobileNav && <button type="button" className="backdrop" aria-label="Close menu" onClick={() => setMobileNav(false)} />}
    </div>
  }}</QueryState>
}

export default App
