import { useApi, useSession } from "@dekovino/app-shell"
import { useUnreadNotificationCount, useMyDesignRequests } from "@dekovino/api-client"
import { appLinks } from "@dekovino/portal-kit/app-links"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { BannerConsole, ECatalogueConsole, PartnerConsole, ProductConsole, PromotionConsole } from "@dekovino/admin-console"
import { AccountMenu } from "@dekovino/portal-kit/AccountMenu"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { SampleDataNotice } from "@dekovino/portal-kit/SampleDataNotice"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { can } from "./access"
import { initialState, modules, type ModuleId, type RecordRow } from "./data"
import { DesignBoard } from "./design-board"
import { NotificationsPage } from "./notifications"
import { Button, EmptyState, PageHeading, statusClass } from "./ui"
import { WorkDesk } from "./work-desk"

// Screens that use the API: the work desk, request board, notifications and the shared
// client, dealer, product, banner, e-catalogue, promo code and discounted range consoles. The other shared consoles a
// designer may be granted still run on browser-local sample data until the Admin app's steps
// wire them, and say so.
const apiRoutes = new Set<string>(["overview", "designs", "notifications", "clients", "dealers", "onboard-clients", "products", "banners", "catalogues", "promotions", "ranges"])
const RECORDS_KEY = "dk-designer-records-v2"
type RecordModule = Exclude<ModuleId, "overview" | "designs" | "notifications">
type Records = Record<RecordModule, RecordRow[]>
const restrictedHashes = new Set(["users", "user-management", "create-user"])

function loadRecords(): Records {
  try {
    const data = JSON.parse(localStorage.getItem(RECORDS_KEY) || "null") as Records | null
    if (data?.orders) return data
  } catch { /* Corrupt local preview data falls back to the sample records. */ }
  return structuredClone(initialState.records)
}
function routeFromHash(): ModuleId | "restricted" {
  const value = location.hash.replace(/^#\/?/, "").split("?")[0]
  if (restrictedHashes.has(value)) return "restricted"
  return modules.some(module => module.id === value) ? value as ModuleId : "overview"
}
function Notice({ message, onClose }: { message: string; onClose: () => void }) {
  return <div className="feedback" role="status"><LocalIcon name="CircleCheck" size={19} /><span>{message}</span><button className="icon-button" onClick={onClose} aria-label="Dismiss message"><LocalIcon name="X" size={18} /></button></div>
}

const consoleCopy: Partial<Record<RecordModule, { eyebrow: string; title: string; text: string; icon: string }>> = {
  products: { eyebrow: "Catalogue operations", title: "Products", text: "Add, update and remove products in the shared catalogue.", icon: "Layers3" },
  banners: { eyebrow: "Storefront content", title: "Banners", text: "Upload, replace or remove banners in the granted module.", icon: "GalleryHorizontalEnd" },
  promotions: { eyebrow: "Commercial content", title: "Promotions", text: "Maintain confirmed offers and discounted ranges without inventing unapproved offer types.", icon: "BadgePercent" },
  clients: { eyebrow: "Partner records", title: "Clients", text: "Maintain client and brand records. Platform-user creation is not available here.", icon: "Building2" },
  enquiries: { eyebrow: "Client support", title: "Enquiries & dashboard access", text: "View enquiries and maintain dashboard grants. Enquiry replies are outside this permission set.", icon: "MessagesSquare" },
  dealers: { eyebrow: "Distribution records", title: "Dealers", text: "Maintain dealer records and access; privacy, bulk add and renewal rules remain unresolved.", icon: "Store" },
  orders: { eyebrow: "Fulfilment monitor", title: "Order watch", text: "Inspect status and send a simulated escalation or nudge. Quantity and delivery confirmation stay read-only.", icon: "PackageSearch" },
}

function RecordForm({ module, record, onSave, onCancel }: { module: RecordModule; record: RecordRow | null; onSave: (row: RecordRow) => void; onCancel: () => void }) {
  const [error, setError] = useState("")
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get("name") || "").trim()
    const status = String(form.get("status") || "").trim()
    const meta = String(form.get("meta") || "").trim()
    const detail = String(form.get("detail") || "").trim()
    const date = String(form.get("date") || "")
    if (!name || !status || !meta || !detail) { setError("Complete every required field before saving."); return }
    if (date && date < "2026-11-17") { setError("Choose a date on or after 17 November 2026 for this preview."); return }
    onSave({ id: record?.id || `${module.slice(0, 3).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`, name, status, meta, detail, date })
  }
  return <section className="panel edit-panel"><div className="panel-head"><div><p className="eyebrow">Browser-local edit</p><h2>{record ? `Update ${record.name}` : `Add ${module.slice(0, -1)}`}</h2><p>No live service or account is changed.</p></div><button className="icon-button" onClick={onCancel} aria-label="Close form"><LocalIcon name="X" size={19} /></button></div><form className="record-form" onSubmit={submit}>
    <label>Name or title *<input name="name" defaultValue={record?.name} required /></label>
    <label>Status *<SelectControl Icon={LocalIcon} name="status" defaultValue={record?.status || "Active"}><option>Active</option><option>Review</option><option>Draft</option><option>Granted</option></SelectControl></label>
    <label>Context *<input name="meta" defaultValue={record?.meta} readOnly={module === "clients"} required /></label>
    <label>Validity or expiry<input name="date" type="date" defaultValue={record?.date} /></label>
    <label className="full">Details *<textarea name="detail" rows={4} defaultValue={record?.detail} required /></label>
    {error && <p className="form-error full" role="alert"><LocalIcon name="CircleAlert" size={17} />{error}</p>}
    <div className="form-actions full"><Button icon="Save" type="submit">Save changes</Button><Button kind="quiet" type="button" onClick={onCancel}>Cancel</Button></div>
  </form></section>
}

function RecordsConsole({ module, rows, setRows, notify }: { module: RecordModule; rows: RecordRow[]; setRows: (rows: RecordRow[]) => void; notify: (message: string) => void }) {
  const copy = consoleCopy[module]!
  const [selected, selectRow] = useState<RecordRow | null>(() => rows.find(row => row.id === new URLSearchParams(location.hash.split("?")[1]).get("record")) || null)
  function setSelected(row: RecordRow | null) { history.pushState(null, "", "#" + module + (row ? "?record=" + encodeURIComponent(row.id) : "")); selectRow(row) }
  useEffect(() => { const sync = () => selectRow(rows.find(row => row.id === new URLSearchParams(location.hash.split("?")[1]).get("record")) || null); addEventListener("popstate", sync); addEventListener("hashchange", sync); return () => { removeEventListener("popstate", sync); removeEventListener("hashchange", sync) } }, [rows])
  const [editing, setEditing] = useState<RecordRow | "new" | null>(null)
  const [query, setQuery] = useState("")
  const filtered = rows.filter(row => `${row.id} ${row.name} ${row.status} ${row.meta}`.toLowerCase().includes(query.toLowerCase()))
  const { user } = useSession()
  const canEdit = can(user, module, "edit")
  const canAdd = can(user, module, "add") && ["banners", "promotions", "clients", "dealers"].includes(module)
  function save(row: RecordRow) {
    setRows(rows.some(item => item.id === row.id) ? rows.map(item => item.id === row.id ? row : item) : [row, ...rows])
    setSelected(row); setEditing(null); notify(`${row.id} saved in this browser.`)
  }
  function action(label: string) { if (!selected || !canEdit) return; notify(`${label} for ${selected.id} was simulated. No message was dispatched.`) }
  if (editing && (editing === "new" ? canAdd : canEdit)) return <><PageHeading eyebrow={copy.eyebrow} title={copy.title} text={copy.text} onBack={() => setEditing(null)} backLabel={selected ? "Back to record" : "Back to list"} /><RecordForm module={module} record={editing === "new" ? null : editing} onSave={save} onCancel={() => setEditing(null)} /></>
  return <>
    <PageHeading eyebrow={copy.eyebrow} title={copy.title} text={copy.text} onBack={selected ? () => setSelected(null) : undefined} backLabel={selected ? "Back to list" : undefined} action={canAdd ? <Button icon="Plus" onClick={() => setEditing("new")}>Add record</Button> : undefined} />
    <div className="console-grid">
      <section className="panel list-panel"><div className="list-tools"><label className="search"><LocalIcon name="Search" size={18} /><span className="sr-only">Search {copy.title}</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder={`Search ${copy.title.toLowerCase()}`} /></label><span>{filtered.length} records</span></div>
        <div className="record-list">{filtered.length ? filtered.map(row => <button key={row.id} aria-current={selected?.id === row.id ? "true" : undefined} onClick={() => setSelected(row)}><span className="record-icon"><LocalIcon name={copy.icon} size={19} /></span><span><strong>{row.name}</strong><small>{row.id} · {row.meta}</small></span><span className={statusClass(row.status)}>{row.status}</span></button>) : <EmptyState icon="SearchX" title="No matching records" text="Try a different name, ID or status." />}</div>
      </section>
      <section className="panel detail-panel">{selected ? <><div className="detail-title"><div><span className={statusClass(selected.status)}>{selected.status}</span><h2>{selected.name}</h2><p>{selected.id}</p></div>{canEdit && module !== "orders" && !(module === "enquiries" && selected.id.startsWith("ENQ")) && <Button kind="quiet" icon="Pencil" onClick={() => setEditing(selected)}>Update</Button>}</div><dl className="detail-facts"><div><dt>Context</dt><dd>{selected.meta}</dd></div><div><dt>Details</dt><dd>{selected.detail}</dd></div>{selected.date && <div><dt>Effective date</dt><dd>{selected.date}</dd></div>}</dl>
        {module === "orders" && <div className="action-box"><p><LocalIcon name="LockKeyhole" size={18} /> Quantity and delivery controls are intentionally unavailable.</p><div><Button icon="Send" onClick={() => action("Client escalation")}>Escalate to client</Button><Button kind="quiet" icon="BellRing" onClick={() => action("Dealer or end-user nudge")}>Send nudge</Button></div></div>}
        {module === "clients" && <div className="action-box"><p><LocalIcon name="Mail" size={18} /> Credential email delivery is simulated separately from record saves.</p><Button kind="quiet" icon="Send" onClick={() => action("Credential email")}>Simulate credential email</Button></div>}
        {module === "dealers" && <div className="action-box"><p><LocalIcon name="ShieldAlert" size={18} /> ID proof retention and renewal authority need production decisions.</p><Button kind="quiet" icon="KeyRound" onClick={() => action("Password reset")}>Simulate password reset</Button></div>}
        {module === "enquiries" && selected.id.startsWith("ENQ") && <div className="action-box"><p><LocalIcon name="Eye" size={18} /> View-only: answering and enquiry status changes are not assigned to Designer.</p></div>}
        {module === "products" && <div className="action-box"><p><LocalIcon name="Download" size={18} /> E-catalogue actions require an approved file service.</p><Button kind="quiet" icon="Download" onClick={() => notify("E-catalogue download is unavailable because no production file is connected.")}>Check e-catalogue</Button></div>}
      </> : <EmptyState icon="PanelRightOpen" title={`Select a ${module === "enquiries" ? "record" : module.slice(0, -1)}`} text="Choose a record on the left to inspect its context and available actions." />}</section>
    </div>
  </>
}

function Restricted({ go }: { go: () => void }) { return <section className="restricted-page"><LocalIcon name="UserRoundX" size={34} /><p className="eyebrow">Access restricted</p><h1>User creation is not available</h1><p>The in-house Designer role cannot create users. Admin owns accounts and module permissions; direct links do not expose restricted controls.</p><Button icon="ArrowLeft" onClick={go}>Return to work desk</Button></section> }

export default function App() {
  const api = useApi()
  const { user, signOut } = useSession()
  const [records, setRecords] = useState<Records>(loadRecords)
  const [route, setRoute] = useState<ModuleId | "restricted">(routeFromHash)
  const [mobileNav, setMobileNav] = useState(false)
  const [message, setMessage] = useState("")
  const [dark, setDark] = useState(() => localStorage.getItem("dk-designer-theme") === "dark")
  const mainRef = useRef<HTMLElement>(null)
  const current = modules.find(item => item.id === route) || modules[0]
  const unread = useUnreadNotificationCount(api.myNotifications)
  const openRequests = useMyDesignRequests(api.designerRequests, { openOnly: true, pageSize: 1 }).data?.totalCount ?? 0
  useEffect(() => { localStorage.setItem(RECORDS_KEY, JSON.stringify(records)) }, [records])
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); localStorage.setItem("dk-designer-theme", dark ? "dark" : "light") }, [dark])
  useEffect(() => {
    function change() {
      setRoute(routeFromHash())
      setMessage("")
      setMobileNav(false)
      window.scrollTo({ top: 0, behavior: "auto" })
      requestAnimationFrame(() => mainRef.current?.focus({ preventScroll: true }))
    }
    addEventListener("hashchange", change); return () => removeEventListener("hashchange", change)
  }, [])
  function go(id: ModuleId) { window.location.assign(`#${id}`) }
  function openNotifications() { if (route !== "notifications") sessionStorage.setItem("dk-designer-notification-return", location.hash || "#overview"); go("notifications") }
  function returnFromNotifications() { const target = sessionStorage.getItem("dk-designer-notification-return") || "#overview"; location.assign(/^#(?:overview|designs|products|banners|promotions|clients|dealers|enquiries|orders)(?:\?|$)/.test(target) ? target : "#overview") }
  function notify(text: string) { setMessage(text); scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }) }
  const recordModule = route !== "restricted" && route !== "overview" && route !== "designs" && route !== "notifications" ? route : null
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
      <main id="main-content" ref={mainRef} tabIndex={-1}>{message && <Notice message={message} onClose={() => setMessage("")} />}{allowed && !apiRoutes.has(route) && <SampleDataNotice Icon={LocalIcon} />}{!allowed ? <Restricted go={() => go("overview")} /> : route === "overview" ? <WorkDesk go={go} /> : route === "notifications" ? <NotificationsPage onBack={returnFromNotifications} /> : route === "designs" ? <DesignBoard /> : route === "clients" || route === "dealers" || route === "onboard-clients" ? <PartnerConsole key={route} kind={route === "dealers" ? "dealers" : "clients"} onboard={route === "onboard-clients"} area="Designer" Icon={LocalIcon}/> : route === "catalogues" ? <ECatalogueConsole area="Designer" Icon={LocalIcon} /> : route === "promotions" ? <PromotionConsole key="promotions" kind="promo-codes" section="promotions" area="Designer" Icon={LocalIcon} /> : route === "ranges" ? <PromotionConsole key="ranges" kind="discounted-ranges" area="Designer" Icon={LocalIcon} /> : route === "products" ? <ProductConsole area="Designer" Icon={LocalIcon} /> : route === "banners" ? <BannerConsole area="Designer" Icon={LocalIcon} /> : recordModule ? <RecordsConsole key={recordModule} module={recordModule} rows={records[recordModule]} setRows={rows => setRecords(current => ({ ...current, [recordModule]: rows }))} notify={notify} /> : null}</main>
    </div>
    <nav className="mobile-tabs" aria-label="Quick navigation">{modules.filter(module=>["overview","designs","products","banners"].includes(module.id)&&can(user, module.id)).map(module => <button key={module.id} aria-current={route === module.id ? "page" : undefined} onClick={() => go(module.id)}><LocalIcon name={module.icon} size={19} /><span>{module.short}</span></button>)}</nav>
  </div>
}
