import { appLinks } from "@dekovino/portal-kit/app-links"
import { isDemoProof } from "@dekovino/portal-kit/demo-attachments"
import { ProofViewer } from "@dekovino/portal-kit/ProofViewer"
import { useCatalogue } from "@dekovino/portal-kit/CommercialConsole"
import { dealerBrands } from "@dekovino/portal-kit/partner-brands"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { logRequest, usePartners } from "@dekovino/portal-kit/feedback-state"
import { resolveAsset } from "@dekovino/portal-kit/catalogue-store.js"
import { PasswordInput } from "@dekovino/portal-kit/PasswordInput"
import { AccountMenu } from "@dekovino/portal-kit/AccountMenu"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react"
import { LocalIcon } from "@/components/local-icon"
import { useTheme } from "@/components/theme-provider"

type Section = "overview" | "dealers" | "enquiries" | "dealer-orders" | "direct-orders" | "notices"
type AuthView = "signin" | "reset"
type Dealer = { id: string; companyId: string; brand: string; name: string; contact: string; email: string; pincode: string; gst: string; tenure: string; active: boolean; lastNudge?: string }
type Enquiry = { id: string; companyId: string; brand: string; catalogue?: string; product: string; customer: string; phone: string; pincode: string; query: string; date: string; status: "New" | "In review" | "Answered"; answer?: string }
type DealerOrder = { id: string; companyId: string; brand: string; dealerId: string; item: string; quantity: number; amount: number; placed: string; address: string; status: "Awaiting dealer" | "Confirmed" | "In fulfilment"; overdue: boolean; lastNudge?: string }
type DirectStatus = "Needs confirmation" | "Awaiting payment" | "Payment confirmed" | "Preparing" | "Dispatched" | "Delivered"
type DirectOrder = { id: string; companyId: string; brand: string; item: string; requested: number; confirmed?: number; deliveryDays?: number; amount: number; customer: string; address: string; placed: string; status: DirectStatus; proofName?: string }
type Notice = { id: string; companyId: string; kind: "verification" | "password"; title: string; detail: string; date: string; handled: boolean }
type DemoData = { authenticated: boolean; companyId: string; dealers: Dealer[]; enquiries: Enquiry[]; dealerOrders: DealerOrder[]; directOrders: DirectOrder[]; notices: Notice[] }

const storageKey = "dk-client-company-demo-v1"
const companyId = "CO-ROY-01"
const sections: { id: Section; label: string; short: string; icon: string }[] = [
  { id: "overview", label: "Operations overview", short: "Overview", icon: "LayoutDashboard" },
  { id: "dealers", label: "Dealer activation", short: "Dealers", icon: "Store" },
  { id: "enquiries", label: "Customer enquiries", short: "Enquiries", icon: "MessagesSquare" },
  { id: "dealer-orders", label: "Dealer orders", short: "Dealer orders", icon: "ClipboardList" },
  { id: "direct-orders", label: "Direct orders", short: "Direct", icon: "PackageCheck" },
  { id: "notices", label: "Notifications", short: "Notifications", icon: "Bell" },
]

const seed: DemoData = {
  authenticated: false,
  companyId,
  dealers: [
    { id: "DLR-204", companyId, brand: "Royale Laminates", name: "Mahesh Décor Hub", contact: "+91 90000 20004", email: "orders@maheshdecor.example", pincode: "600042", gst: "33ABCDE1234F1Z5", tenure: "Assigned 8 days ago", active: false },
    { id: "DLR-188", companyId, brand: "Royale Laminates", name: "Greenline Surfaces", contact: "+91 90000 20188", email: "sales@greenline.example", pincode: "600017", gst: "33ABCDE5678F1Z1", tenure: "Active for 14 months", active: true },
    { id: "DLR-176", companyId, brand: "Royale Studio", name: "Woodstory Chennai", contact: "+91 90000 20176", email: "hello@woodstory.example", pincode: "600020", gst: "33ABCDE9012F1Z8", tenure: "Assigned 3 days ago", active: false },
  ],
  enquiries: [
    { id: "ENQ-0418", companyId, brand: "Royale Laminates", product: "Natural Walnut · RW-218", customer: "Ananya Rao", phone: "+91 90000 12345", pincode: "600042", query: "Is this finish suitable for kitchen shutters near a hob?", date: "17 Nov 2026 · 10:14", status: "New" },
    { id: "ENQ-0412", companyId, brand: "Royale Studio", product: "Ivory Travertine · RS-044", customer: "Karthik Iyer", phone: "+91 90000 33445", pincode: "600028", query: "Can I see the closest matte alternative in the same colour?", date: "16 Nov 2026 · 14:28", status: "In review" },
    { id: "ENQ-0399", companyId, brand: "Royale Laminates", product: "Classic Teak · CT-442", customer: "Sample Customer", phone: "+91 90000 56789", pincode: "600020", query: "What sheet size is available?", date: "13 Nov 2026 · 09:05", status: "Answered", answer: "The sample catalogue lists this design in the standard 8 × 4 ft sheet size. Please confirm availability with the assigned Dealer before purchase." },
  ],
  dealerOrders: [
    { id: "DOR-1082", companyId, brand: "Royale Laminates", dealerId: "DLR-204", item: "Natural Walnut · RW-218", quantity: 12, amount: 24680, placed: "15 Nov 2026 · 09:20", address: "Fictional delivery address, Velachery, Chennai 600042", status: "Awaiting dealer", overdue: true },
    { id: "DOR-1077", companyId, brand: "Royale Laminates", dealerId: "DLR-188", item: "Classic Teak · CT-442", quantity: 8, amount: 21760, placed: "16 Nov 2026 · 11:40", address: "Fictional delivery address, T Nagar, Chennai 600017", status: "Confirmed", overdue: false },
  ],
  directOrders: [
    { id: "DIR-3008", companyId, brand: "Royale Studio", item: "Ivory Travertine · RS-044", requested: 10, amount: 38500, customer: "Meera Krishnan", address: "Fictional delivery address, Adyar, Chennai 600020", placed: "17 Nov 2026 · 08:45", status: "Needs confirmation" },
    { id: "DIR-3004", companyId, brand: "Royale Laminates", item: "Natural Walnut · RW-218", requested: 6, confirmed: 6, deliveryDays: 4, amount: 12340, customer: "Arjun Nair", address: "Fictional delivery address, Mylapore, Chennai 600004", placed: "16 Nov 2026 · 12:15", status: "Awaiting payment" },
    { id: "DIR-2997", companyId, brand: "Royale Laminates", item: "Classic Teak · CT-442", requested: 4, confirmed: 4, deliveryDays: 3, amount: 10880, customer: "Nila Raman", address: "Fictional delivery address, Alwarpet, Chennai 600018", placed: "14 Nov 2026 · 16:30", status: "Payment confirmed" },
  ],
  notices: [
    { id: "NTC-21", companyId, kind: "verification", title: "Royale Studio onboarding verification", detail: "A verification email was simulated for the company representative. Evidence, expiry, and decision owner are not defined in the source flow.", date: "17 Nov 2026 · 08:10", handled: false },
    { id: "NTC-18", companyId, kind: "password", title: "Password change recorded", detail: "This local event demonstrates the password-change notification context. No real account was changed.", date: "14 Nov 2026 · 17:42", handled: true },
  ],
}

function completeClientDemo(data:DemoData):DemoData { return {...data,enquiries:data.enquiries.map(item=>({...item,catalogue:item.catalogue || `${item.brand} Signature Collection (Demo)`}))} }
function cloneSeed(authenticated = false) { const value = structuredClone(seed); value.authenticated = authenticated; return completeClientDemo(value) }
function readData(): DemoData { try { const value = localStorage.getItem(storageKey); if (value) return completeClientDemo(JSON.parse(value) as DemoData) } catch { /* Invalid local demo state falls back to seed data. */ } return cloneSeed() }
function route(): Section { const value = location.hash.replace(/^#\/?/, "").split("?")[0] as Section; return sections.some(item => item.id === value) ? value : "overview" }
function money(value: number) { return `₹${value.toLocaleString("en-IN")}` }

function Status({ children, warning = false }: { children: ReactNode; warning?: boolean }) { return <span className={`status ${warning ? "warning" : ""}`}>{children}</span> }
function Empty({ icon, title, body }: { icon: string; title: string; body: string }) { return <div className="empty"><LocalIcon name={icon} size={28} /><h3>{title}</h3><p>{body}</p></div> }
function Boundary({ icon = "Info", children }: { icon?: string; children: ReactNode }) { return <div className="boundary"><LocalIcon name={icon} size={18} /><p>{children}</p></div> }

function App() {
  const [data, setData] = useState<DemoData>(readData)
  const [section, setSection] = useState<Section>(route)
  const [showReset,setShowReset] = useState(false)
  const [authView, setAuthView] = useState<AuthView>("signin")
  const [selected, selectRecord] = useState<string | null>(() => new URLSearchParams(location.hash.split("?")[1]).get("record"))
  function setSelected(id: string | null) { history.pushState(null, "", "#" + section + (id ? "?record=" + encodeURIComponent(id) : "")); selectRecord(id) }
  const [mobileNav, setMobileNav] = useState(false)
  const [feedback, setFeedback] = useState("")
  const [noticeVisit, setNoticeVisit] = useState(0)
  const [authError, setAuthError] = useState("")
  const { theme, setTheme } = useTheme()

  const scoped = useMemo(() => ({
    dealers: data.dealers.filter(item => item.companyId === data.companyId),
    enquiries: data.enquiries.filter(item => item.companyId === data.companyId),
    dealerOrders: data.dealerOrders.filter(item => item.companyId === data.companyId),
    directOrders: data.directOrders.filter(item => item.companyId === data.companyId),
    notices: data.notices.filter(item => item.companyId === data.companyId),
  }), [data])

  useEffect(() => { localStorage.setItem(storageKey, JSON.stringify(data)) }, [data])
  useEffect(() => { const update = () => { setSection(route()); selectRecord(new URLSearchParams(location.hash.split("?")[1]).get("record")); setMobileNav(false); setFeedback("") }; addEventListener("hashchange", update); addEventListener("popstate", update); return () => { removeEventListener("hashchange", update); removeEventListener("popstate", update) } }, [])

  function go(next: Section, id?: string) { if (next === "notices" && section !== "notices") sessionStorage.setItem("dk-client-notices-return", location.hash || "#overview"); window.history.pushState(null, "", `#${next}${id ? "?record=" + encodeURIComponent(id) : ""}`); setSection(next); selectRecord(id ?? null); setMobileNav(false); setFeedback("") }
  function openNotices() { go("notices"); setNoticeVisit(value => value + 1) }
  useEffect(() => { if (section !== "notices" || !noticeVisit) return; const frame = requestAnimationFrame(() => { const target = document.querySelector<HTMLElement>('.notice-card[data-pending="true"]') || document.querySelector<HTMLElement>('.notice-card') || document.getElementById("main"); target?.focus(); target?.scrollIntoView({ block: "center", behavior: "smooth" }) }); return () => cancelAnimationFrame(frame) }, [section, noticeVisit])
  function flash(message: string) { setFeedback(message); requestAnimationFrame(() => document.getElementById("main")?.focus()) }
  function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget)
    if (form.get("email") !== "priya@royalelaminates.example" || form.get("password") !== "Client@123") { setAuthError("Enter the sample company email and password shown below."); return }
    setAuthError(""); setData(current => ({ ...current, authenticated: true }))
  }
  function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const email = String(new FormData(event.currentTarget).get("email") || "")
    if (!email.includes("@")) { setAuthError("Enter a valid company email address."); return }
    logRequest(`Password reset requested by Client ${data.companyId} (${email}).`); setAuthError(""); setShowReset(false); setAuthView("signin"); setFeedback("Password reset request logged. Admin has been notified in this browser.")
  }
  function nudgeDealer(id: string) { setData(current => ({ ...current, dealers: current.dealers.map(item => item.id === id ? { ...item, lastNudge: "17 Nov 2026 · just now" } : item) })); flash("Activation reminder simulated. No email, SMS, or notification was sent.") }
  function nudgeOrder(id: string) { setData(current => ({ ...current, dealerOrders: current.dealerOrders.map(item => item.id === id ? { ...item, lastNudge: "17 Nov 2026 · just now" } : item) })); flash("Order reminder simulated. Dealer fulfilment remains Dealer-owned.") }
  function answerEnquiry(event: FormEvent<HTMLFormElement>, enquiry: Enquiry) {
    event.preventDefault(); const form = new FormData(event.currentTarget); const answer = String(form.get("answer") || "").trim()
    if (answer.length < 20) { flash("Add an answer of at least 20 characters so the Customer has useful context."); return }
    setData(current => ({ ...current, enquiries: current.enquiries.map(item => item.id === enquiry.id ? { ...item, answer, status: "Answered" } : item) })); setSelected(null); flash(`${enquiry.id} saved locally. Customer notification is not simulated as delivered.`)
  }
  function confirmDirect(event: FormEvent<HTMLFormElement>, order: DirectOrder) {
    event.preventDefault(); const form = new FormData(event.currentTarget); const quantity = Number(form.get("quantity")); const days = Number(form.get("days"))
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > order.requested || !Number.isInteger(days) || days < 1 || days > 30) { flash("Enter a whole quantity up to the requested amount and a delivery estimate from 1 to 30 days."); return }
    setData(current => ({ ...current, directOrders: current.directOrders.map(item => item.id === order.id ? { ...item, confirmed: quantity, deliveryDays: days, status: "Awaiting payment" } : item) })); flash(`${order.id} confirmed locally. Payment remains a simulated Customer boundary.`)
  }
  function simulatePayment(id: string) { setData(current => ({ ...current, directOrders: current.directOrders.map(item => item.id === id ? { ...item, status: "Payment confirmed" } : item) })); flash("Sample payment marked confirmed locally. No payment was collected or verified.") }
  function advanceOrder(id: string, status: DirectStatus) { setData(current => ({ ...current, directOrders: current.directOrders.map(item => item.id === id ? { ...item, status } : item) })); flash(`Fulfilment status changed to ${status.toLowerCase()} in this browser only.`) }
  function handleNotice(id: string) { setData(current => ({ ...current, notices: current.notices.map(item => item.id === id ? { ...item, handled: true } : item) })); flash("Notification acknowledged locally. Contact Admin is the proposed route because verification ownership is unresolved.") }

  if (!data.authenticated) return <AuthScreen view={authView} error={authError} feedback={feedback} theme={theme} onTheme={() => setTheme(theme === "dark" ? "light" : "dark")} onView={value => { setAuthView(value); setAuthError("") }} onSignIn={authenticate} onReset={resetPassword} onExplore={() => setData(cloneSeed(true))} />

  const pending = scoped.enquiries.filter(item => item.status !== "Answered").length + scoped.dealers.filter(item => !item.active).length + scoped.dealerOrders.filter(item => item.overdue).length + scoped.directOrders.filter(item => item.status === "Needs confirmation").length
  const navCounts: Partial<Record<Section, number>> = { dealers: scoped.dealers.filter(item => !item.active).length, enquiries: scoped.enquiries.filter(item => item.status !== "Answered").length, "dealer-orders": scoped.dealerOrders.filter(item => item.overdue).length, "direct-orders": scoped.directOrders.filter(item => item.status === "Needs confirmation").length, notices: scoped.notices.filter(item => !item.handled).length }

  return <div className="app-shell">
    <a className="skip-link" href="#main">Skip to main content</a>
    <aside className="sidebar" data-open={mobileNav} aria-label="Client workspace navigation">
      <div className="brand"><img src="./assets/logo.png" alt="DEKOVINO" /><span>CLIENT</span><button className="icon-button mobile-close" aria-label="Close navigation" onClick={() => setMobileNav(false)}><LocalIcon name="X" size={19} /></button></div>
      <nav>{sections.filter(item => item.id !== "notices").map(item => <button key={item.id} aria-current={section === item.id ? "page" : undefined} onClick={() => go(item.id)}><LocalIcon name={item.icon} size={19} /><span className="nav-label">{item.label}</span>{navCounts[item.id] ? <b>{navCounts[item.id]}</b> : null}</button>)}</nav>
    </aside>
    {mobileNav && <button className="backdrop" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
    <div className="main-column">
      <header className="topbar"><div className="topbar-title"><button className="icon-button menu-button" aria-label="Open navigation" onClick={() => setMobileNav(true)}><LocalIcon name="Menu" size={20} /></button><div><small>ROYAL LAMINATES PVT. LTD.</small><strong>{sections.find(item => item.id === section)?.label}</strong></div></div><div className="topbar-actions"><button className="icon-button" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}><LocalIcon name={theme === "dark" ? "Sun" : "Moon"} size={19} /></button><button className="icon-button" aria-label="Open notifications" title="Open notifications" onClick={openNotices}><LocalIcon name="Bell" size={19} />{navCounts.notices ? <i>{navCounts.notices}</i> : null}</button><details className="persona-switch"><summary aria-label="Switch persona, currently Client"><span><span className="persona-prefix">View as: </span><strong>Client</strong></span><LocalIcon name="ChevronDown" size={15} /></summary><div><a href={appLinks.customer}>Customer</a><a href={appLinks.admin}>Admin</a><a href={appLinks.designer}>Designer</a><a href="./" aria-current="page">Client</a><a href={appLinks.dealer}>Dealer</a></div></details><AccountMenu name="Royale Laminates" role="Company representative" Icon={LocalIcon} onResetPassword={()=>setShowReset(true)} onSignOut={() => setData(current => ({ ...current, authenticated: false }))} /></div></header>
      <main id="main" tabIndex={-1}>{showReset && <section className="panel"><h2>Reset password</h2><p>Submit a reset request to Admin.</p><form className="response-form" onSubmit={resetPassword}><label>Company email<input type="email" name="email" defaultValue="priya@royalelaminates.example" required/></label><div className="form-footer"><button className="button primary" type="submit">Log password reset request</button><button className="button quiet" type="button" onClick={()=>setShowReset(false)}>Cancel</button></div></form></section>}
        {feedback && <div className="feedback" role="status"><LocalIcon name="CircleCheck" size={19} /><span>{feedback}</span><button className="icon-button" aria-label="Dismiss message" onClick={() => setFeedback("")}><LocalIcon name="X" size={17} /></button></div>}
        {section === "overview" && <Overview pending={pending} scoped={scoped} go={go} onReset={() => { setData(cloneSeed(true)); flash("Fictional Client data restored.") }} />}
        {section === "dealers" && <Dealers dealers={scoped.dealers} selected={selected} setSelected={setSelected} nudge={nudgeDealer} />}
        {section === "enquiries" && <Enquiries enquiries={scoped.enquiries} selected={selected} setSelected={setSelected} answer={answerEnquiry} />}
        {section === "dealer-orders" && <DealerOrders orders={scoped.dealerOrders} dealers={scoped.dealers} selected={selected} setSelected={setSelected} nudge={nudgeOrder} />}
        {section === "direct-orders" && <DirectOrders orders={scoped.directOrders} selected={selected} setSelected={setSelected} confirm={confirmDirect} pay={simulatePayment} advance={advanceOrder} />}
        {section === "notices" && <Notices notices={scoped.notices} handle={handleNotice} />}
      </main>
    </div>
    <nav className="mobile-tabs" aria-label="Quick navigation">{sections.slice(0, 5).map(item => <button key={item.id} aria-current={section === item.id ? "page" : undefined} onClick={() => go(item.id)}><LocalIcon name={item.icon} size={19} /><span>{item.short}</span></button>)}</nav>
  </div>
}

function AuthScreen({ view, error, feedback, theme, onTheme, onView, onSignIn, onReset, onExplore }: { view: AuthView; error: string; feedback: string; theme: string; onTheme: () => void; onView: (value: AuthView) => void; onSignIn: (event: FormEvent<HTMLFormElement>) => void; onReset: (event: FormEvent<HTMLFormElement>) => void; onExplore: () => void }) {
  return <main className="auth-shell"><header className="auth-top"><img src="./assets/logo.png" alt="DEKOVINO" /><div><span>CLIENT</span><button className="icon-button" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} onClick={onTheme}><LocalIcon name={theme === "dark" ? "Sun" : "Moon"} size={19} /></button></div></header><div className="auth-layout"><section className="auth-thesis"><p className="eyebrow">Company operations desk</p><h1>Your brand, from first question to final delivery.</h1><p>One scoped view for assigned Dealers, Customer enquiries, and orders that need your company’s attention.</p><div className="ledger-preview"><span><LocalIcon name="ShieldCheck" size={18} />Assigned brands only</span><span><LocalIcon name="Radio" size={18} />Fictional live queue</span><span><LocalIcon name="HardDrive" size={18} />Browser-local state</span></div></section><section className="auth-card">{feedback && <div className="feedback compact" role="status">{feedback}</div>}{view === "signin" ? <><p className="eyebrow">Authorized access</p><h2>Sign in to the Client workspace</h2><p className="muted">Use the assigned company representative credentials.</p><form onSubmit={onSignIn}><label htmlFor="email">Company email</label><input id="email" name="email" type="email" autoComplete="username" required /><label htmlFor="password">Password</label><PasswordInput Icon={LocalIcon} id="password" name="password"  autoComplete="current-password" required />{error && <p className="form-error" role="alert">{error}</p>}<button className="button primary" type="submit">Sign in<LocalIcon name="ArrowRight" size={17} /></button></form><button className="text-button" onClick={() => onView("reset")}>Forgot password?</button><div className="credentials"><strong>Sample access</strong><span>priya@royalelaminates.example</span><span>Client@123</span></div><button className="button quiet explore" onClick={onExplore}><LocalIcon name="Sparkles" size={17} />Explore ready workspace</button></> : <><button className="back-button" onClick={() => onView("signin")}><LocalIcon name="ArrowLeft" size={17} />Back to sign in</button><p className="eyebrow">Password recovery</p><h2>Request a recovery route</h2><p className="muted">The production reset method is unresolved. This preview only validates the email and simulates the request.</p><form onSubmit={onReset}><label htmlFor="reset-email">Company email</label><input id="reset-email" name="email" type="email" required />{error && <p className="form-error" role="alert">{error}</p>}<button className="button primary" type="submit">Simulate recovery request<LocalIcon name="MailCheck" size={17} /></button></form></>}</section></div><p className="auth-footer"><LocalIcon name="Info" size={16} />Local fictional demo · No authentication or message leaves this browser.</p></main>
}

type Scoped = { dealers: Dealer[]; enquiries: Enquiry[]; dealerOrders: DealerOrder[]; directOrders: DirectOrder[]; notices: Notice[] }
function Overview({ pending, scoped, go, onReset }: { pending: number; scoped: Scoped; go: (section: Section, id?: string) => void; onReset: () => void }) {
  const nextEnquiry = scoped.enquiries.find(item => item.status === "New")
  return <><header className="page-heading"><div><p className="eyebrow">Tuesday · 17 November</p><h1>Good morning, Priya.</h1><p>Keep assigned brand conversations and fulfilment moving.</p></div><button className="button quiet" onClick={onReset}><LocalIcon name="RotateCcw" size={17} />Reset sample data</button></header><section className="priority"><div><p className="eyebrow">Company action queue</p><h2>{pending ? `${pending} records need a representative` : "Your company queue is clear"}</h2><p>{nextEnquiry ? `${nextEnquiry.id} is the newest unanswered product question.` : "New assigned work will appear here."}</p>{nextEnquiry && <button className="button inverse" onClick={() => go("enquiries", nextEnquiry.id)}>Answer {nextEnquiry.id}<LocalIcon name="ArrowRight" size={17} /></button>}</div><div className="queue-number"><strong>{String(pending).padStart(2, "0")}</strong><span>open<br />actions</span></div></section><section className="metric-grid"><button onClick={() => go("dealers")}><LocalIcon name="Store" size={20} /><strong>{scoped.dealers.filter(item => !item.active).length}</strong><span>Dealer activations</span></button><button onClick={() => go("enquiries")}><LocalIcon name="MessagesSquare" size={20} /><strong>{scoped.enquiries.filter(item => item.status !== "Answered").length}</strong><span>Open enquiries</span></button><button onClick={() => go("dealer-orders")}><LocalIcon name="Clock3" size={20} /><strong>{scoped.dealerOrders.filter(item => item.overdue).length}</strong><span>Overdue orders</span></button><button onClick={() => go("direct-orders")}><LocalIcon name="PackageCheck" size={20} /><strong>{scoped.directOrders.filter(item => item.status === "Needs confirmation").length}</strong><span>Direct confirmations</span></button></section><div className="dashboard-grid"><section className="panel"><div className="panel-head"><div><p className="eyebrow">Assigned portfolio</p><h2>Brand scope</h2></div><Status>2 assigned brands</Status></div><div className="brand-list"><div><span>RL</span><p><strong>Royale Laminates</strong><small>18 sample products · Active assignment</small></p></div><div><span>RS</span><p><strong>Royale Studio</strong><small>9 sample products · Verification pending</small></p></div></div></section><section className="panel"><div className="panel-head"><div><p className="eyebrow">Boundaries</p><h2>This preview is local</h2></div></div><Boundary>Authentication, messages, payments, uploads, and delivery events are simulated. Production integrations are not connected.</Boundary><button className="text-button panel-link" onClick={() => go("notices")}>Review verification notification<LocalIcon name="ArrowRight" size={16} /></button></section></div></>
}

function PageHead({ eyebrow, title, body }: { eyebrow?: string; title: string; body: string }) { return <header className="page-heading"><div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<ModuleTitle Icon={LocalIcon} onBack={() => { const previous = sessionStorage.getItem("dk-client-notices-return"); location.hash = route() === "notices" && /^#(?:overview|dealers|enquiries|dealer-orders|direct-orders)(?:\?|$)/.test(previous || "") ? previous! : "overview" }}>{title}</ModuleTitle><p>{body}</p></div></header> }
function RecordList({ children }: { children: ReactNode }) { return <div className="record-list">{children}</div> }
function Dealers({ dealers, selected, setSelected, nudge }: { dealers: Dealer[]; selected: string | null; setSelected: (id: string | null) => void; nudge: (id: string) => void }) {
  const [partners, setPartners] = usePartners()
  const catalogue = useCatalogue()
  const [category,setCategory] = useState('')
  const [brand,setBrand] = useState('')
  // The ID proof link, resolved for the dealer shown (derived, so a stale link never shows for another dealer).
  const [resolvedProof,setResolvedProof] = useState<{ key?: string; url: string }>({ url: '' })
  const [query,setQuery] = useState('')
  const shared = partners.dealers.filter(x=>x.clientId===companyId)
  const assigned = shared.map(x=>{
    const original = dealers.find(d=>d.id===x.id)
    return {id:x.id, companyId, name:x.name, brand:x.brand || '', contact:x.mobile || '', email:x.email || '', pincode:x.pincodes || '', gst:x.gst || '', tenure:original?.tenure || `Onboarded ${x.onboarded}`, active:x.status==='Active', lastNudge:x.lastNudge || original?.lastNudge}
  })
  const sharedDealer = shared.find(x=>x.id===selected)
  const search = query.trim().toLowerCase()
  const categories = [{id:'laminates',name:'Laminates'}]
  const brands = [...new Set(assigned.filter(x=>(shared.find(d=>d.id===x.id)?.categoryId || 'laminates')===category).flatMap(x=>x.brand.split(',').map(v=>v.trim())))].filter(Boolean)
  const brandLabel = (name:string) => dealerBrands({id:'',name:'',status:'',brand:name},catalogue)
  const visibleDealers = assigned.filter(x=>(shared.find(d=>d.id===x.id)?.categoryId || 'laminates')===category && x.brand.split(',').map(v=>v.trim()).includes(brand) && `${x.name} ${x.id} ${x.contact} ${x.pincode} ${brandLabel(x.brand)}`.toLowerCase().includes(search))
  const proofKey = sharedDealer?.idProof
  const proof = proofKey && resolvedProof.key === proofKey ? resolvedProof.url : ''
  useEffect(()=>{let active=true;if(proofKey)resolveAsset(proofKey).then(url=>{if(active)setResolvedProof({ key: proofKey, url })}).catch(()=>{});return()=>{active=false}},[proofKey])
  function remind(id:string) {
    setPartners(current=>({...current, dealers:current.dealers.map(x=>x.id===id && x.clientId===companyId ? {...x,lastNudge:new Date().toLocaleString('en-IN')} : x)}))
    nudge(id)
  }
  const detail = assigned.find(item=>item.id===selected)
  const searchField = (label:string) => <div className="list-toolbar"><label>{label}<input type="search" value={query} placeholder="Search by name or ID" onChange={e=>setQuery(e.target.value)}/></label></div>
  if(detail)return <DetailShell onBack={()=>setSelected(null)} title={detail.name} id={detail.id}><div className="detail-title"><div><p className="eyebrow">{detail.brand}</p><h2>Dealer activation record</h2></div><Status warning={!detail.active}>{sharedDealer?.status || 'Pending activation'}</Status></div><Facts values={[["Dealer ID",detail.id],["Contact",detail.contact],["Email",detail.email],["Service pincode",detail.pincode],["GST",detail.gst],["Tenure",detail.tenure || "Not provided"],["Brand(s)",sharedDealer ? dealerBrands(sharedDealer,catalogue) : brandLabel(detail.brand)],["Onboard Date",sharedDealer?.onboarded || "Not provided"],["Access end date",sharedDealer?.validTill || "Not provided"]]}/><ProofViewer src={proof} name={detail.name} Icon={LocalIcon} demo={isDemoProof(sharedDealer?.idProof)} fileName={`${detail.id}-id-proof${isDemoProof(sharedDealer?.idProof) ? "-sample.png" : ".jpg"}`}/><Boundary icon="LockKeyhole">View and reminder access only. For any changes to Dealer details, please contact the Platform Administrator.</Boundary>{!detail.active && <div className="action-row"><div><strong>Activation remains Dealer-owned</strong><p>{detail.lastNudge ? `Last local reminder: ${detail.lastNudge}` : "No sample reminder sent yet."}</p></div><button className="button primary" onClick={()=>remind(detail.id)}><LocalIcon name="Send" size={17}/>Simulate reminder</button></div>}</DetailShell>
  if(!category)return <><PageHead eyebrow="Assigned network" title="Product Category" body="Choose a category to find assigned dealers."/><section className="panel list-panel">{searchField('Search categories')}<RecordList>{categories.filter(x=>`${x.id} ${x.name}`.toLowerCase().includes(search)).map(x=><button className="record-row" key={x.id} onClick={()=>{setCategory(x.id);setBrand('');setQuery('')}}><span>{x.name}</span><LocalIcon name="ChevronRight" size={18}/></button>)}</RecordList>{!categories.some(x=>`${x.id} ${x.name}`.toLowerCase().includes(search)) && <p className="list-empty">No matching categories.</p>}</section></>
  if(!brand)return <><PageHead title="Brands" body="Choose a brand to see its assigned dealers."/><button className="button quiet" onClick={()=>{setCategory('');setQuery('')}}>Back to categories</button><section className="panel list-panel">{searchField('Search brands')}<RecordList>{brands.filter(x=>brandLabel(x).toLowerCase().includes(search)).map(x=><button className="record-row" key={x} onClick={()=>{setBrand(x);setQuery('')}}><span>{x}<small className="brand-id">{brandLabel(x).split(' · ').slice(1).join(' · ')}</small></span><LocalIcon name="ChevronRight" size={18}/></button>)}</RecordList>{!brands.some(x=>brandLabel(x).toLowerCase().includes(search)) && <p className="list-empty">No matching brands.</p>}</section></>
  return <><PageHead eyebrow="Assigned network" title="Dealer activation" body={`${category} → ${brand} → Dealers`}/><button className="button quiet" onClick={()=>{setBrand('');setQuery('')}}>Back to brands</button><section className="panel list-panel">{searchField('Search dealers')}{!visibleDealers.length && <p className="list-empty">No matching assigned dealers.</p>}<RecordList>{visibleDealers.map(item=><button className="record-row" key={item.id} onClick={()=>setSelected(item.id)}><span className="record-icon"><LocalIcon name="Store" size={20}/></span><span className="record-copy"><strong>{item.name}</strong><small>{item.id} · {item.brand} · {item.pincode}</small><em>{item.tenure}</em></span><span className="record-meta"><Status warning={!item.active}>{shared.find(x=>x.id===item.id)?.status || 'Pending activation'}</Status><LocalIcon name="ChevronRight" size={18}/></span></button>)}</RecordList></section></>
}

function Enquiries({ enquiries, selected, setSelected, answer }: { enquiries: Enquiry[]; selected: string | null; setSelected: (id: string | null) => void; answer: (event: FormEvent<HTMLFormElement>, enquiry: Enquiry) => void }) {
  const [status,setStatus]=useState("all")
  const filtered=enquiries.filter(x=>status==="all"||x.status===status)
  const detail = enquiries.find(item => item.id === selected)
  if (detail) return <DetailShell onBack={() => setSelected(null)} title={detail.product} id={detail.id}><div className="detail-title"><div><p className="eyebrow">{detail.brand}</p><h2>Customer question</h2></div><Status warning={detail.status !== "Answered"}>{detail.status}</Status></div><div className="question"><LocalIcon name="MessageCircleQuestion" size={20} /><blockquote>{detail.query}</blockquote></div><Facts values={[["Customer", detail.customer], ["Mobile", detail.phone], ["Pincode", detail.pincode], ["Received", detail.date], ["Product", detail.product], ["Enquiry", detail.id], ["Brand",detail.brand], ["Catalogue",detail.catalogue || "Not provided"], ["Status",detail.status]]}/>{detail.answer && <div className="saved-answer"><strong>Saved answer</strong><p>{detail.answer}</p></div>}<form className="response-form" onSubmit={event => answer(event, detail)}><div><label htmlFor="answer">Answer</label><textarea id="answer" name="answer" rows={5} defaultValue={detail.answer} placeholder="Give a specific product answer and any next step." required /></div><div className="form-footer"><p>Saving this reply marks the enquiry Answered.</p><button className="button primary" type="submit">Save response<LocalIcon name="Send" size={17} /></button></div></form><Boundary>Saving updates this browser only. The enquiry is marked Answered when the reply is saved. No live Customer notification is sent.</Boundary></DetailShell>
  return <><PageHead eyebrow="Assigned conversations" title="Customer enquiries" body="Answer product questions routed to your company and record a clear local status."/><div className="enquiry-filters"><label>Filter by Status<SelectControl Icon={LocalIcon} aria-label="Filter by Status" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All statuses</option>{["New","In review","Answered"].map(s=><option key={s}>{s}</option>)}</SelectControl></label></div><section className="panel list-panel">{filtered.length ? <RecordList>{filtered.map(item => <button className="record-row" key={item.id} onClick={() => setSelected(item.id)}><span className="record-icon"><LocalIcon name="MessageSquareText" size={20} /></span><span className="record-copy"><strong>{item.id} · {item.product}</strong><small>{item.customer} · {item.pincode}</small><em>{item.query}</em></span><span className="record-meta"><Status warning={item.status !== "Answered"}>{item.status}</Status><LocalIcon name="ChevronRight" size={18} /></span></button>)}</RecordList> : <Empty icon="MessageSquareOff" title="No assigned enquiries" body="Questions for your assigned brands will appear here."/>}</section></>
}

function DealerOrders({ orders, dealers, selected, setSelected, nudge }: { orders: DealerOrder[]; dealers: Dealer[]; selected: string | null; setSelected: (id: string | null) => void; nudge: (id: string) => void }) {
  const detail = orders.find(item => item.id === selected); const dealer = detail ? dealers.find(item => item.id === detail.dealerId) : undefined
  if (detail) return <DetailShell onBack={() => setSelected(null)} title={detail.item} id={detail.id}><div className="detail-title"><div><p className="eyebrow">{detail.brand}</p><h2>Dealer order monitoring</h2></div><Status warning={detail.overdue}>{detail.overdue ? "Sample overdue" : detail.status}</Status></div><Facts values={[["Dealer", dealer?.name ?? "Assigned Dealer"], ["Quantity", `${detail.quantity} sheets`], ["Amount", money(detail.amount)], ["Placed", detail.placed], ["Status", detail.status], ["Delivery address", detail.address]]}/><Boundary icon="Clock3">The sample overdue flag is fictional because the production TAT rule is unresolved. Quantity confirmation and fulfilment remain Dealer-owned.</Boundary>{detail.status === "Awaiting dealer" && <div className="action-row"><div><strong>Follow up with the assigned Dealer</strong><p>{detail.lastNudge ? `Last local reminder: ${detail.lastNudge}` : "No sample reminder sent yet."}</p></div><button className="button primary" onClick={() => nudge(detail.id)}><LocalIcon name="BellRing" size={17} />Simulate reminder</button></div>}</DetailShell>
  return <><PageHead eyebrow="Dealer fulfilment watch" title="Dealer orders" body="Inspect assigned orders, see the sample overdue signal, and nudge without taking over fulfilment."/><section className="panel list-panel">{orders.length ? <RecordList>{orders.map(item => <button className="record-row" key={item.id} onClick={() => setSelected(item.id)}><span className="record-icon"><LocalIcon name="ClipboardList" size={20} /></span><span className="record-copy"><strong>{item.id} · {item.item}</strong><small>{dealers.find(dealerItem => dealerItem.id === item.dealerId)?.name} · {item.quantity} sheets</small><em>{item.placed}</em></span><span className="record-meta"><Status warning={item.overdue}>{item.overdue ? "Overdue" : item.status}</Status><LocalIcon name="ChevronRight" size={18} /></span></button>)}</RecordList> : <Empty icon="ClipboardCheck" title="No assigned Dealer orders" body="Orders for Dealers in your company scope will appear here."/>}</section></>
}

function DirectOrders({ orders, selected, setSelected, confirm, pay, advance }: { orders: DirectOrder[]; selected: string | null; setSelected: (id: string | null) => void; confirm: (event: FormEvent<HTMLFormElement>, order: DirectOrder) => void; pay: (id: string) => void; advance: (id: string, status: DirectStatus) => void }) {
  const detail = orders.find(item => item.id === selected)
  if (detail) { const stages: DirectStatus[] = ["Needs confirmation", "Awaiting payment", "Payment confirmed", "Preparing", "Dispatched", "Delivered"]; const index = stages.indexOf(detail.status); return <DetailShell onBack={() => setSelected(null)} title={detail.item} id={detail.id}><div className="detail-title"><div><p className="eyebrow">{detail.brand}</p><h2>Direct order</h2></div><Status warning={detail.status === "Needs confirmation"}>{detail.status}</Status></div><ol className="journey" aria-label="Direct order journey">{stages.slice(0, 5).map((stage, stageIndex) => <li key={stage} data-done={stageIndex <= index}><span><LocalIcon name={["PackageSearch", "WalletCards", "BadgeIndianRupee", "Boxes", "Truck"][stageIndex]} size={17} /></span><small>{stage}</small></li>)}</ol><Facts values={[["Customer", detail.customer], ["Requested", `${detail.requested} sheets`], ["Confirmed", detail.confirmed ? `${detail.confirmed} sheets` : "Not yet"], ["Delivery estimate", detail.deliveryDays ? `${detail.deliveryDays} days` : "Not yet"], ["Amount", money(detail.amount)], ["Address", detail.address]]}/>{detail.status === "Needs confirmation" && <form className="confirm-form" onSubmit={event => confirm(event, detail)}><div><label htmlFor="quantity">Available quantity</label><input id="quantity" name="quantity" type="number" min="1" max={detail.requested} step="1" required /><small>Up to {detail.requested} requested sheets</small></div><div><label htmlFor="days">Delivery estimate</label><input id="days" name="days" type="number" min="1" max="30" step="1" required /><small>1–30 sample days</small></div><button className="button primary" type="submit">Confirm terms<LocalIcon name="Check" size={17} /></button></form>}{detail.status === "Awaiting payment" && <><Boundary icon="WalletCards">Payment is a hard boundary. Fulfilment stays locked until the fictional payment state changes.</Boundary><div className="action-row"><div><strong>Customer payment pending</strong><p>No real checkout or transaction exists.</p></div><button className="button primary" onClick={() => pay(detail.id)}>Simulate paid state</button></div></>}{detail.status === "Payment confirmed" && <div className="action-row"><div><strong>Ready for company fulfilment</strong><p>Customer payment is marked paid only in this browser.</p></div><button className="button primary" onClick={() => advance(detail.id, "Preparing")}><LocalIcon name="Boxes" size={17} />Start preparing</button></div>}{detail.status === "Preparing" && <div className="action-row"><div><strong>Preparation in progress</strong><p>Update when the fictional shipment leaves your company.</p></div><button className="button primary" onClick={() => advance(detail.id, "Dispatched")}><LocalIcon name="Truck" size={17} />Mark dispatched</button></div>}{detail.status === "Dispatched" && <div className="action-row"><div><strong>Shipment dispatched</strong><p>Delivery confirmation is a local simulation.</p></div><button className="button primary" onClick={() => advance(detail.id, "Delivered")}><LocalIcon name="PackageCheck" size={17} />Mark delivered</button></div>}{detail.status === "Delivered" && <Boundary icon="BadgeCheck">This fictional order is complete. No proof or Customer notification was transmitted.</Boundary>}<p className="unresolved">Quantity negotiation, payment modes, proof, and allowed status transitions require production decisions.</p></DetailShell> }
  return <><PageHead eyebrow="Company fulfilment" title="Direct orders" body="Confirm available terms, respect the payment boundary, then update the sample delivery journey."/><section className="panel list-panel"><RecordList>{orders.map(item => <button className="record-row" key={item.id} onClick={() => setSelected(item.id)}><span className="record-icon"><LocalIcon name="PackageCheck" size={20} /></span><span className="record-copy"><strong>{item.id} · {item.item}</strong><small>{item.customer} · {item.requested} sheets</small><em>{money(item.amount)} · {item.placed}</em></span><span className="record-meta"><Status warning={item.status === "Needs confirmation"}>{item.status}</Status><LocalIcon name="ChevronRight" size={18} /></span></button>)}</RecordList></section></>
}

function Notices({ notices, handle }: { notices: Notice[]; handle: (id: string) => void }) { return <><PageHead title="Notifications" body="Review password and onboarding context without implying an undefined production action."/><section className="notice-grid">{notices.map(item => <article className="panel notice-card" key={item.id} tabIndex={-1} data-pending={!item.handled} aria-label={item.title}><span className="record-icon"><LocalIcon name={item.kind === "verification" ? "BadgeCheck" : "KeyRound"} size={21} /></span><div><p className="eyebrow">{item.kind === "verification" ? "Brand verification" : "Access event"}</p><h2>{item.title}</h2><p>{item.detail}</p><small>{item.date}</small></div>{item.handled ? <Status>Acknowledged</Status> : <button className="button primary" onClick={() => handle(item.id)}>Acknowledge & contact Admin</button>}</article>)}</section><Boundary icon="TriangleAlert">Verification evidence, expiry, decision owner, and in-portal action are unresolved. Contact Admin is presented as a proposed recovery route only.</Boundary></> }

function DetailShell({ onBack, title, id, children }: { onBack: () => void; title: string; id: string; children: ReactNode }) { return <div className="detail-shell"><header className="detail-header"><div><p className="eyebrow">{id}</p><ModuleTitle Icon={LocalIcon} onBack={onBack} label="Back to list">{title}</ModuleTitle></div></header><section className="detail-card">{children}</section></div> }
function Facts({ values }: { values: [string, string][] }) { return <dl className="facts">{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> }

export default App
