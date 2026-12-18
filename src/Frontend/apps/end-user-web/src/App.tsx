import { useUnreadNotifications } from "@dekovino/api-client"
import { ErrorPage, useNoticeToasts, useApi, useSession, useTheme } from "@dekovino/app-shell"
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react"
import { Account, AccountDetails, CustomDesigns, Enquiries, Help, Notifications, PinSheet, Saved } from "./account"
import { RecentlyViewed } from "./recent"
import { CategoryBrandPage, CategoryPage, Catalogues, Categories, Designs, Home, ProductPage } from "./browse"
import { CustomerProvider, useCustomer } from "./customer"
import { CartPage, Checkout, OrderPage, Orders } from "./orders"
import { Icon, Loading, usePlace, type Place } from "./ui"
import { Visualizer, Visuals } from "./visualizer"

const nav: [string, string, string][] = [["home", "House", "Home"], ["categories", "LayoutGrid", "Explore Products"], ["catalogues", "BookOpen", "E-Catalogues"], ["visualizer", "ScanEye", "Visualizer"]]
const browseRoutes = ["categories", "category", "category-brand", "designs", "product"]
const accountRoutes = ["account", "recent", "account-details", "saved", "visuals", "orders", "order", "enquiries", "notifications", "custom"]
const isCurrent = (target: string, route: string) =>
  target === route || (target === "categories" && browseRoutes.includes(route)) || (target === "account" && accountRoutes.includes(route))

const titles: Record<string, string> = {
  home: "Find your finish", categories: "Explore Products", category: "Brands", "category-brand": "Products", designs: "Designs", product: "Design", catalogues: "E-Catalogues",
  visualizer: "Room visualizer", visuals: "Saved visualizations", saved: "Wishlist", cart: "Cart", checkout: "Checkout", orders: "Orders", order: "Order", enquiries: "Enquiries",
  custom: "Custom designs", account: "My space", "account-details": "Account details", notifications: "Notifications", recent: "Recently viewed", help: "Help",
}

function useResolvedTheme() {
  const { theme } = useTheme()
  const [systemDark, setSystemDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches)
  useEffect(() => {
    const query = matchMedia("(prefers-color-scheme: dark)")
    const update = () => setSystemDark(query.matches)
    query.addEventListener("change", update)
    return () => query.removeEventListener("change", update)
  }, [])
  return theme === "system" ? (systemDark ? "dark" : "light") : theme
}

function UnreadBadge() {
  const live = useUnreadNotifications(useApi().myNotifications)
  const count = live.count
  useNoticeToasts(live.items, live.ready)
  return count ? <span className="badge">{count > 99 ? "99+" : count}</span> : null
}

function Header({ route, onPin }: { route: string; onPin: () => void }) {
  const customer = useCustomer()
  const { setTheme } = useTheme()
  const theme = useResolvedTheme()
  // The account menu closes on a click or tap outside it, on Escape, and when the page changes.
  const accountMenu = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const outside = (event: PointerEvent) => { if (!accountMenu.current?.contains(event.target as Node)) accountMenu.current?.removeAttribute("open") }
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape" && accountMenu.current?.open) { accountMenu.current.open = false; accountMenu.current.querySelector("summary")?.focus() } }
    const page = () => accountMenu.current?.removeAttribute("open")
    document.addEventListener("pointerdown", outside); document.addEventListener("keydown", escape); addEventListener("hashchange", page)
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); removeEventListener("hashchange", page) }
  }, [])
  const menu = (event: MouseEvent<HTMLElement>) => { if ((event.target as HTMLElement).closest("a,button")) (event.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open") }
  return <header className="site-header">
    <div className="wrap header-main">
      <a className="brand" href="#home" aria-label="DEKOVINO home"><img src="./assets/logo.png" alt="DEKOVINO" /></a>
      <nav className="main-nav" aria-label="Main navigation">{nav.map(([href, , name]) => <a key={href} href={`#${href}`} aria-current={isCurrent(href, route) ? "page" : undefined}>{name}</a>)}</nav>
      <div className="header-tools">
        <button type="button" className="pin-button" aria-label={customer.pin ? `Deliver to ${customer.pin}. Change delivery pincode` : "Set delivery pincode"} onClick={onPin}>
          <Icon name="MapPin" /><span className="pin-copy">{customer.pin ? <><span className="pin-prefix">Deliver to</span><span className="pin-code">{customer.pin}</span></> : "Set pincode"}</span>
        </button>
        <a href="#designs" className="icon-button desktop-only" aria-label="Search" title="Search"><Icon name="Search" /></a>
        <a href="#notifications" className="icon-button desktop-only" aria-label="Notifications" title="Notifications" onClick={() => { if (location.hash.startsWith("#notifications")) window.scrollTo({ top: 0, behavior: "smooth" }) }}><Icon name="Bell" />{customer.signedIn && <UnreadBadge />}</a>
        <a href="#saved" className="icon-button desktop-only" aria-label="Wishlist" title="Wishlist"><Icon name="Heart" /></a>
        <a href="#cart" className="icon-button" aria-label={`Cart with ${customer.cartCount} items`}><Icon name="ShoppingBag" />{customer.cartCount > 0 && <span className="badge">{customer.cartCount}</span>}</a>
        <button type="button" className="icon-button" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}><Icon name={theme === "dark" ? "Sun" : "Moon"} /></button>
        <details className="account-menu" ref={accountMenu}>
          <summary aria-label="Account menu" title="Account"><Icon name="UserRound" size={20} /></summary>
          <div className="account-menu-panel" onClick={menu}>
            <div className="account-menu-identity"><span><Icon name="UserRound" size={20} /></span><div><strong>{customer.profile?.name ?? (customer.signedIn ? customer.profile?.mobile ?? "Customer" : "Guest")}</strong><small>Customer</small></div></div>
            {[["Heart", "Wishlist", "#saved"], ["ScanEye", "Saved visualizations", "#visuals"], ["Package", "Orders", "#orders"], ["MessageCircle", "Enquiries", "#enquiries"], ["Palette", "Custom designs", "#custom"], ["UserRound", "Account details", "#account-details"]].map(([icon, name, href]) => <a key={href} href={href}><Icon name={icon!} size={18} /> {name}</a>)}
            {customer.signedIn
              ? <button type="button" className="account-signout" onClick={() => void customer.signOut()}><Icon name="LogOut" size={18} /><span>Sign out</span></button>
              : <button type="button" className="account-signout" onClick={customer.openSignIn}><Icon name="LogIn" size={18} /><span>Register or sign in</span></button>}
          </div>
        </details>
      </div>
    </div>
    <nav className="mobile-nav" aria-label="Mobile navigation">{[...nav, ["account", "UserRound", "My space"] as [string, string, string]].map(([href, icon, name]) => <a key={href} href={`#${href}`} aria-current={isCurrent(href, route) ? "page" : undefined}><Icon name={icon} size={19} /><span>{name}</span></a>)}</nav>
  </header>
}

function Footer() {
  return <footer className="footer"><div className="wrap">
    <div className="footer-grid">
      <div><img src="./assets/logo.png" alt="DEKOVINO" /><p>Thoughtful surfaces for spaces that feel like home.</p></div>
      <div><strong>Discover</strong><a href="#categories">Explore Products</a><a href="#category/laminates">Laminates</a><a href="#catalogues">E-Catalogues</a><a href="#visualizer">Room preview</a><a href="#custom">Custom designs</a></div>
      <div><strong>Your space</strong><a href="#saved">Wishlist</a><a href="#orders">Orders</a><a href="#enquiries">Enquiries</a></div>
      <div><strong>Help</strong><a href="#help">How it works</a><a href="#help">Data protection</a></div>
    </div>
    <div className="footer-bottom"><small>© {new Date().getFullYear()} DEKOVINO · Prices and availability are confirmed by the dealer before payment.</small></div>
  </div></footer>
}

function Page({ place }: { place: Place }): ReactNode {
  const customer = useCustomer()
  const [first] = place.segments
  switch (place.route) {
    // Old links from the approved design: the studio, room and preview addresses open Home; explore and brands open the category pages.
    case "home": case "studio": case "room": case "preview": return <Home pin={customer.pin} />
    case "categories": case "explore": return <Categories place={place} />
    case "brands": return <CategoryPage slug="laminates" />
    case "category": return <CategoryPage slug={first} />
    case "category-brand": return <CategoryBrandPage place={place} />
    case "designs": return <Designs place={place} />
    case "product": return <ProductPage key={first} place={place} />
    case "catalogues": return <Catalogues place={place} />
    case "visualizer": return <Visualizer key={first ?? "studio"} place={place} />
    case "visuals": return <Visuals />
    case "saved": return <Saved />
    case "cart": return <CartPage />
    case "checkout": return <Checkout />
    case "orders": return <Orders />
    case "order": return <OrderPage place={place} />
    case "enquiries": return <Enquiries />
    case "custom": return <CustomDesigns />
    case "account": return <Account place={place} />
    case "account-details": return <AccountDetails />
    case "recent": return <RecentlyViewed />
    case "notifications": return <Notifications />
    case "help": return <Help />
    default: return <ErrorPage code={404} home="#home" primary={{ label: "Back to Homepage", href: "#home" }} secondary={{ label: "Browse Catalogues", href: "#catalogues" }}
      links={[{ label: "Need assistance? Contact Support", href: "#help" }, { label: "Search Finish Collections", href: "#designs" }, { label: "Request a Custom Design", href: "#custom" }]} />
  }
}

function Storefront() {
  const place = usePlace()
  const session = useSession()
  const customer = useCustomer()
  const theme = useResolvedTheme()
  const [pinOpen, setPinOpen] = useState(false)
  const studio = place.route === "visualizer"

  // The approved CSS themes on body.dark and hides the shop's header in the studio.
  useEffect(() => {
    document.body.classList.toggle("dark", theme === "dark")
    document.documentElement.dataset.theme = theme
    document.querySelector<HTMLMetaElement>("meta[name=theme-color]")?.setAttribute("content", theme === "dark" ? "#151a18" : "#faf9f6")
  }, [theme])
  useEffect(() => { document.body.classList.toggle("studio-mode", studio) }, [studio])
  useEffect(() => { document.title = `${titles[place.route] ?? titles.home} · DEKOVINO` }, [place.route])

  // Links to #auth (and the old "Register or sign in" anchors) open the sign-in sheet.
  const { openSignIn } = customer
  useEffect(() => {
    if (place.route !== "auth") return
    history.replaceState(null, "", "#home")
    dispatchEvent(new HashChangeEvent("hashchange"))
    openSignIn()
  }, [place.route, openSignIn])

  return <>
    <Header route={place.route} onPin={() => setPinOpen(true)} />
    <main id="main" tabIndex={-1}>{session.status === "restoring" ? <section className="wrap section"><Loading label="your account" /></section> : <Page place={place} />}</main>
    <Footer />
    {pinOpen && <PinSheet onClose={() => setPinOpen(false)} />}
  </>
}

export default function App() {
  return <CustomerProvider><Storefront /></CustomerProvider>
}
