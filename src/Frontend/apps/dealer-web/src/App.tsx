import { ChangePasswordDialog, ErrorPage, useApi, useSession, useTheme, useUnknownPage } from "@dekovino/app-shell"
import { useDealerProfile } from "@dekovino/api-client"
import { AccountMenu } from "@dekovino/portal-kit/AccountMenu"
import { appLinks } from "@dekovino/portal-kit/app-links"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { useEffect, useState } from "react"
import { Access } from "./access"
import { Orders } from "./orders"
import { Overview } from "./overview"
import { currentSection, go, recordFromHash, sections, type Section } from "./ui"

export default function App() {
  const api = useApi()
  const { user, signOut } = useSession()
  const { theme, setTheme } = useTheme()
  const [section, setSection] = useState<Section>(currentSection)
  const unknownPage = useUnknownPage(id => sections.some(item => item.id === id))
  const [selected, setSelected] = useState<string | null>(recordFromHash)
  const [mobileNav, setMobileNav] = useState(false)
  const [changingPassword, setChangingPassword] = useState(false)
  const profile = useDealerProfile(api.dealer)

  useEffect(() => {
    const update = () => { setSection(currentSection()); setSelected(recordFromHash()); setMobileNav(false); window.scrollTo({ top: 0, behavior: "instant" }); requestAnimationFrame(() => document.getElementById("main")?.focus({ preventScroll: true })) }
    addEventListener("hashchange", update); addEventListener("popstate", update)
    return () => { removeEventListener("hashchange", update); removeEventListener("popstate", update) }
  }, [])

  const dealer = profile.data?.name ?? "Your dealership"
  const groups = [...new Set(sections.map(item => item.group))]

  return <div className="app-shell">
    <a className="skip-link" href="#main">Skip to main content</a>
    <aside className="sidebar" data-open={mobileNav} aria-label="Dealer workspace navigation">
      <div className="brand"><img src="./assets/logo.png" alt="DEKOVINO" /><span>DEALER</span><button className="icon-button mobile-close" aria-label="Close navigation" onClick={() => setMobileNav(false)}><LocalIcon name="X" size={19} /></button></div>
      <nav>{groups.map(group => <div key={group}><p className="nav-group">{group}</p>{sections.filter(item => item.group === group).map(item => <button key={item.id} aria-current={section === item.id ? "page" : undefined} onClick={() => go(item.id)}><LocalIcon name={item.icon} size={19} /><span className="nav-label">{item.label}</span></button>)}</div>)}</nav>
    </aside>
    {mobileNav && <button className="backdrop" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
    <div className="main-column">
      <header className="topbar"><div className="topbar-title"><button className="icon-button menu-button" aria-label="Open navigation" onClick={() => setMobileNav(true)}><LocalIcon name="Menu" size={20} /></button><div><small>DEKOVINO / DEALER</small><strong>{sections.find(item => item.id === section)?.label}</strong></div></div>
        <div className="topbar-actions"><button className="icon-button" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}><LocalIcon name={theme === "dark" ? "Sun" : "Moon"} size={19} /></button><AccountMenu onChangePassword={() => setChangingPassword(true)} name={user?.fullName || dealer} role={dealer} Icon={LocalIcon} note={null} onResetPassword={() => go("access")} onSignOut={() => void signOut()} />{changingPassword && <ChangePasswordDialog onClose={() => setChangingPassword(false)} />}</div></header>
      <main id="main" tabIndex={-1}>
        <p className="temporary-note" role="note">Temporary web version of the Dealer app, for testing the dealer flow. The mobile app comes in phase II.</p>
        {unknownPage && <ErrorPage code={404} home="#overview" primary={{ label: "Back to Overview", href: "#overview" }} secondary={{ label: "Go to the Storefront", href: appLinks.customer }} />}
        {section === "overview" && <Overview />}
        {section === "requests" && <Orders key="requests" stage="Requests" selected={selected} />}
        {section === "fulfilment" && <Orders key="fulfilment" stage="Fulfilment" selected={selected} />}
        {section === "completed" && <Orders key="completed" stage="Completed" selected={selected} />}
        {section === "access" && <Access />}
      </main>
    </div>
    <nav className="mobile-tabs" aria-label="Quick navigation">{sections.map(item => <button key={item.id} aria-current={section === item.id ? "page" : undefined} onClick={() => go(item.id)}><LocalIcon name={item.icon} size={19} /><span>{item.short}</span></button>)}</nav>
  </div>
}
