import { appLinks } from "@dekovino/portal-kit/app-links"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { PartnerConsole } from "@dekovino/portal-kit/PartnerConsole"
import { EcatalogueConsole, CommercialConsole } from "@dekovino/portal-kit/CommercialConsole"
import { PasswordInput } from "@dekovino/portal-kit/PasswordInput"
import { permitted, useDesignerGrants } from "@dekovino/portal-kit/feedback-state"
import { AccountMenu } from "@dekovino/portal-kit/AccountMenu"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { initialState, modules, type DemoState, type DesignRequest, type ModuleId, type RecordRow } from "./data"

import { CatalogueConsole } from "@dekovino/portal-kit/CatalogueConsole"

const STORAGE_KEY = "dk-designer-workspace-v1"
const CREDENTIALS = { email: "designer@dekovino.demo", password: "Design@123" }
const restrictedHashes = new Set(["users", "user-management", "create-user"])

function cloneSeed(): DemoState { return structuredClone(initialState) }
function loadState(): DemoState {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null") as DemoState | null
    if (data?.records?.orders && Array.isArray(data.designs)) { data.designs = data.designs.map(row => ({ ...row, status: row.status === "Awaiting handoff" ? "Ready to return" : row.status })); return data }
  } catch { /* Corrupt local preview data falls back to the sample workspace. */ }
  return cloneSeed()
}
function routeFromHash(): ModuleId | "restricted" {
  const value = location.hash.replace(/^#\/?/, "").split("?")[0]
  if (restrictedHashes.has(value)) return "restricted"
  return modules.some(module => module.id === value) ? value as ModuleId : "overview"
}
function statusClass(status: string) {
  if (/overdue|expired|review|open/i.test(status)) return "status attention"
  if (/active|published|completed|granted/i.test(status)) return "status success"
  return "status"
}

function Button({ icon, children, kind = "primary", ...props }: { icon?: string; kind?: "primary" | "quiet" | "danger"; children: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...props} className={`button button-${kind} ${props.className || ""}`}>{icon && <LocalIcon name={icon} size={18} />}{children}</button>
}
function Notice({ message, onClose }: { message: string; onClose: () => void }) {
  const isError = /attach|choose|unavailable|failed|cannot/i.test(message)
  return <div className={`feedback ${isError ? "feedback-error" : ""}`} role={isError ? "alert" : "status"}><LocalIcon name={isError ? "CircleAlert" : "CircleCheck"} size={19} /><span>{message}</span><button className="icon-button" onClick={onClose} aria-label="Dismiss message"><LocalIcon name="X" size={18} /></button></div>
}
function PageHeading({ eyebrow, title, text, action, onBack, backLabel }: { eyebrow: string; title: string; text: string; action?: React.ReactNode; onBack?: () => void; backLabel?: string }) {
  return <header className="page-heading"><div><p className="eyebrow">{eyebrow}</p><ModuleTitle Icon={LocalIcon} onBack={onBack || (routeFromHash() === "overview" ? undefined : () => { location.hash = "overview" })} label={backLabel || (onBack ? "Back to previous page" : "Back to work desk")}>{title}</ModuleTitle><p>{text}</p></div>{action}</header>
}

function SignIn({ onSignIn }: { onSignIn: () => void }) {
  const [error, setError] = useState("")
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (form.get("email") !== CREDENTIALS.email || form.get("password") !== CREDENTIALS.password) {
      setError("Those demo credentials do not match. Use the email and password shown below.")
      return
    }
    onSignIn()
  }
  return <div className="sign-in-shell">
    <header className="sign-in-top"><img src="./assets/logo.png" alt="DEKOVINO" /><span>DESIGNER WORKSPACE</span></header>
    <main className="sign-in-main">
      <section className="sign-in-story" aria-labelledby="welcome-title">
        <p className="eyebrow">In-house design desk</p>
        <h1 id="welcome-title">Turn a room request into a clear customer handoff.</h1>
        <p>Review the original brief, attach the finished visualisation and return it without leaving the request context.</p>
        <div className="handoff-mini" aria-label="Request handoff preview">
          <span><LocalIcon name="Image" size={20} /><b>Original</b><small>Customer room</small></span>
          <i></i><span><LocalIcon name="PencilRuler" size={20} /><b>Design</b><small>Local work</small></span>
          <i></i><span><LocalIcon name="Send" size={20} /><b>Return</b><small>Customer notified</small></span>
        </div>
      </section>
      <section className="sign-in-card" aria-labelledby="signin-title">
        <div className="role-chip"><LocalIcon name="ShieldCheck" size={18} /> Admin-granted modules</div>
        <h2 id="signin-title">Sign in to your desk</h2>
        <p>Fictional preview. Authentication and actions remain in this browser.</p>
        <form onSubmit={submit} noValidate>
          <label htmlFor="email">Work email</label>
          <input id="email" name="email" type="email" autoComplete="username" required defaultValue={CREDENTIALS.email} />
          <label htmlFor="password">Password</label>
          <PasswordInput Icon={LocalIcon} id="password" name="password" autoComplete="current-password" required defaultValue={CREDENTIALS.password} />
          {error && <p className="form-error" role="alert"><LocalIcon name="CircleAlert" size={17} />{error}</p>}
          <Button icon="LogIn" type="submit">Open designer workspace</Button>
        </form>
        <dl className="demo-credentials"><dt>Demo email</dt><dd>{CREDENTIALS.email}</dd><dt>Password</dt><dd>{CREDENTIALS.password}</dd></dl>
        <p className="boundary"><LocalIcon name="Info" size={17} /> No live account, email, upload or customer record is used.</p>
      </section>
    </main>
  </div>
}

function Overview({ state, go }: { state: DemoState; go: (id: ModuleId) => void }) {
  const active = state.designs.filter(item => item.status !== "Completed")
  const ready = active.filter(item => item.status === "Ready to return")
  const overdue = state.records.orders.filter(item => /overdue/i.test(item.status))
  const queue = [...active].sort((a, b) => Number(b.status === "Ready to return") - Number(a.status === "Ready to return") || b.requested.localeCompare(a.requested)).slice(0, 5)
  const date = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(new Date())
  function openRequest(request: DesignRequest) { location.assign("#designs?request=" + encodeURIComponent(request.id)) }
  return <>
    <PageHeading eyebrow={date} title="Your design desk" text="Your assigned work, upcoming handoffs and follow-ups in one place." action={<Button icon="PanelsTopLeft" onClick={() => go("designs")}>Open request board</Button>} />
    <section className="metric-strip" aria-label="Workspace summary">
      <button onClick={() => go("designs")}><LocalIcon name="PanelsTopLeft" size={21} /><span><small>Open requests</small><strong>{active.length}</strong></span></button>
      <button onClick={() => ready[0] ? openRequest(ready[0]) : go("designs")}><LocalIcon name="Send" size={21} /><span><small>Ready to return</small><strong>{ready.length}</strong></span></button>
      <button onClick={() => go("orders")}><LocalIcon name="BellRing" size={21} /><span><small>Overdue follow-ups</small><strong>{overdue.length}</strong></span></button>
    </section>
    <div className={`workdesk-grid ${overdue.length ? "has-followups" : ""}`}>
      <section className="panel assigned-work" aria-labelledby="assigned-work-title">
        <div className="panel-head"><div><p className="eyebrow">Your priority queue</p><h2 id="assigned-work-title">Assigned requests</h2><p>Ready-to-return designs appear first.</p></div><span className="status">{active.length} open</span></div>
        {queue.length ? <div className="workdesk-requests">{queue.map(request => <button key={request.id} onClick={() => openRequest(request)}><span className="workdesk-request-copy"><span className={statusClass(request.status)}>{request.status}</span><strong>{request.name}</strong><small>{request.id} · {request.customer}</small></span><span className="workdesk-request-action">{request.status === "Ready to return" ? "Review & return" : "Continue design"}<LocalIcon name="ArrowRight" size={18} /></span></button>)}</div> : <EmptyState icon="CircleCheck" title="All caught up" text="New assigned requests will appear here when they arrive." />}
      </section>
      {overdue.length > 0 && <section className="panel workdesk-followups" aria-labelledby="followups-title"><div className="panel-head"><div><p className="eyebrow">Needs attention</p><h2 id="followups-title">Follow-ups</h2></div></div>{overdue.map(order => <button key={order.id} onClick={() => { location.hash = "orders?record=" + encodeURIComponent(order.id) }}><LocalIcon name="Clock3" size={20} /><span><strong>{order.name}</strong><small>{order.id} · {order.status}</small></span><LocalIcon name="ChevronRight" size={18} /></button>)}</section>}
    </div>
    <section className="panel workdesk-recent"><div className="panel-head"><div><p className="eyebrow">Latest updates</p><h2>Recent activity</h2></div></div><ol className="activity-list">{state.activity.slice(0, 3).map((item, index) => <li key={`${item}-${index}`}><span><LocalIcon name="Check" size={15} /></span><p>{item}</p></li>)}</ol>{!state.activity.length && <p className="workdesk-no-activity">Completed actions will appear here.</p>}</section>
  </>
}

const requestPhotos: Record<string, { image: string; alt: string }> = {
  "REQ-104": { image: "./assets/requests/living-room.jpg", alt: "Illustrative living room with warm wood furniture" },
  "REQ-103": { image: "./assets/requests/kitchen.jpg", alt: "Illustrative kitchen interior for the sage cabinetry request" },
  "REQ-099": { image: "./assets/requests/bedroom.jpg", alt: "Illustrative bedroom interior for the wardrobe request" },
}
function DesignBoard({ requests, update, notify }: { requests: DesignRequest[]; update: (request: DesignRequest) => void; notify: (message: string) => void }) {
  const profile = useDesignerGrants()
  const [raisedSort,setRaisedSort] = useState("desc")
  const canEdit = permitted(profile,"designs","edit")
  const [selectedId, setSelectedId] = useState(new URLSearchParams(location.hash.split("?")[1]).get("request") || requests[0]?.id || "")
  const [fileName, setFileName] = useState("")
  useEffect(() => { const sync = () => { setSelectedId(new URLSearchParams(location.hash.split("?")[1]).get("request") || requests[0]?.id || ""); setFileName("") }; addEventListener("popstate", sync); addEventListener("hashchange", sync); return () => { removeEventListener("popstate", sync); removeEventListener("hashchange", sync) } }, [requests])
  const selected = requests.find(item => item.id === selectedId) || requests[0]
  if (!selected) return <EmptyState icon="Inbox" title="No design requests" text="Assigned customer requests will appear here when available." />
  function attach(event: React.ChangeEvent<HTMLInputElement>) {
    if(!canEdit) return
    const file = event.target.files?.[0]
    if (!file) return
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { notify("Choose a PNG, JPG or WebP image for the final visualisation."); event.target.value = ""; return }
    setFileName(file.name)
    update({ ...selected, result: file.name, status: "Ready to return" })
    notify(`${file.name} attached locally. It has not been uploaded to a server.`)
  }
  function handoff() {
    if(!canEdit) return
    if (!(selected.result || fileName)) { notify("Attach a final image before returning this visualisation."); return }
    update({ ...selected, status: "Completed", completed: new Date().toLocaleDateString("en-CA"), result: fileName || selected.result })
    notify(`${selected.id} returned in this demo. Customer notification was simulated.`)
  }
  return <>
    <PageHeading eyebrow="Custom design console" title="Request board" text="Keep the customer brief, final image and handoff state in one working view." />
    <div className="request-layout">
      <aside className="request-list" aria-label="Design requests"><label>Sort Raised on<SelectControl Icon={LocalIcon} aria-label="Sort Raised on" value={raisedSort} onChange={e=>setRaisedSort(e.target.value)}><option value="desc">Newest first</option><option value="asc">Oldest first</option></SelectControl></label>{[...requests].sort((a,b)=>(raisedSort==="asc"?1:-1)*a.requested.localeCompare(b.requested)).map(request => <button key={request.id} aria-current={request.id === selected.id ? "true" : undefined} onClick={() => { setSelectedId(request.id); history.pushState(null, "", "#designs?request=" + encodeURIComponent(request.id)); setFileName("") }}><span className={statusClass(request.status)}>{request.status}</span><strong>{request.name}</strong><small>{request.id} · {request.customer}</small><small>Raised on: {request.requested}</small></button>)}</aside>
      <section className="request-board">
        <header className="request-head"><div><span className={statusClass(selected.status)}>{selected.status}</span><h2>{selected.name}</h2><p>{selected.id} · {selected.customer}</p></div><Button kind="quiet" icon="Bell" disabled={!canEdit} onClick={() => notify(`End-user nudge for ${selected.id} was simulated. Eligibility and channel remain undefined.`)}>Nudge end user</Button></header>
        <div className="handoff-rail" aria-label="Design handoff stages">
          <div data-done="true"><span><LocalIcon name="Image" size={20} /></span><b>Original received</b><small>{selected.requested}</small></div><i></i>
          <div data-done={Boolean(selected.started)}><span><LocalIcon name="PencilRuler" size={20} /></span><b>Design in progress</b><small>{selected.started || "Not started"}</small></div><i></i>
          <div data-done={selected.status === "Completed"}><span><LocalIcon name="Send" size={20} /></span><b>Returned</b><small>{selected.completed || "Pending"}</small></div>
        </div>
        <div className="brief-grid">
          <section className="image-placeholder"><div className="room-art"><img src={(requestPhotos[selected.id] || requestPhotos["REQ-104"]).image} alt={(requestPhotos[selected.id] || requestPhotos["REQ-104"]).alt} /></div><div><p className="eyebrow">Original room image</p><strong>{selected.original}</strong><small>Illustrative Unsplash photo · not the customer’s uploaded room</small></div></section>
          <section className="brief-copy"><p className="eyebrow">Customer brief</p><h3>{selected.detail}</h3><p>{selected.notes}</p><dl><div><dt>Requested</dt><dd>{selected.requested}</dd></div><div><dt>Acceptance criteria</dt><dd>Demo brief: retain the room layout and show the selected material clearly.</dd></div><div><dt>Revision rules</dt><dd>Demo policy: one revision within 7 days of the first preview.</dd></div></dl></section>
        </div>
        {selected.status === "Ready to return" && <p className="feedback">Final image attached. Select Return to customer to complete this request.</p>}<section className="upload-panel"><div><p className="eyebrow">Final visualisation</p><h3>{fileName || selected.result || "Attach the finished image"}</h3><p>PNG, JPG or WebP. This preview stores only the filename; upload limits and persistence are production dependencies.</p></div><label className="button button-quiet"><LocalIcon name="Paperclip" size={18} /><span>{selected.result ? "Replace image" : "Choose image"}</span><input disabled={!canEdit} type="file" accept="image/png,image/jpeg,image/webp" onChange={attach} /></label><Button icon="Send" onClick={handoff} disabled={!canEdit || selected.status === "Completed" || !selected.result}>Return to customer</Button></section>
      </section>
    </div>
  </>
}

function EmptyState({ icon, title, text }: { icon: string; title: string; text: string }) { return <div className="empty"><LocalIcon name={icon} size={26} /><h3>{title}</h3><p>{text}</p></div> }

const consoleCopy: Partial<Record<Exclude<ModuleId, "overview" | "designs" | "notifications">, { eyebrow: string; title: string; text: string; icon: string }>> = {
  products: { eyebrow: "Catalogue operations", title: "Products", text: "Add, update and remove products in the shared catalogue.", icon: "Layers3" },
  banners: { eyebrow: "Storefront content", title: "Banners", text: "Upload, replace or remove banners in the granted module.", icon: "GalleryHorizontalEnd" },
  promotions: { eyebrow: "Commercial content", title: "Promotions", text: "Maintain confirmed offers and discounted ranges without inventing unapproved offer types.", icon: "BadgePercent" },
  clients: { eyebrow: "Partner records", title: "Clients", text: "Maintain client and brand records. Platform-user creation is not available here.", icon: "Building2" },
  enquiries: { eyebrow: "Client support", title: "Enquiries & dashboard access", text: "View enquiries and maintain dashboard grants. Enquiry replies are outside this permission set.", icon: "MessagesSquare" },
  dealers: { eyebrow: "Distribution records", title: "Dealers", text: "Maintain dealer records and access; privacy, bulk add and renewal rules remain unresolved.", icon: "Store" },
  orders: { eyebrow: "Fulfilment monitor", title: "Order watch", text: "Inspect status and send a simulated escalation or nudge. Quantity and delivery confirmation stay read-only.", icon: "PackageSearch" },
}

function RecordForm({ module, record, onSave, onCancel }: { module: Exclude<ModuleId, "overview" | "designs" | "notifications">; record: RecordRow | null; onSave: (row: RecordRow) => void; onCancel: () => void }) {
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

function RecordsConsole({ module, rows, setRows, notify }: { module: Exclude<ModuleId, "overview" | "designs" | "notifications">; rows: RecordRow[]; setRows: (rows: RecordRow[]) => void; notify: (message: string) => void }) {
  const copy = consoleCopy[module]!
  const [selected, selectRow] = useState<RecordRow | null>(() => rows.find(row => row.id === new URLSearchParams(location.hash.split("?")[1]).get("record")) || null)
  function setSelected(row: RecordRow | null) { history.pushState(null, "", "#" + module + (row ? "?record=" + encodeURIComponent(row.id) : "")); selectRow(row) }
  useEffect(() => { const sync = () => selectRow(rows.find(row => row.id === new URLSearchParams(location.hash.split("?")[1]).get("record")) || null); addEventListener("popstate", sync); addEventListener("hashchange", sync); return () => { removeEventListener("popstate", sync); removeEventListener("hashchange", sync) } }, [rows])
  const [editing, setEditing] = useState<RecordRow | "new" | null>(null)
  const [query, setQuery] = useState("")
  const filtered = rows.filter(row => `${row.id} ${row.name} ${row.status} ${row.meta}`.toLowerCase().includes(query.toLowerCase()))
  const profile = useDesignerGrants()
  const canEdit = permitted(profile,module,"edit")
  const canAdd = permitted(profile,module,"add") && ["banners", "promotions", "clients", "dealers"].includes(module)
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
  const [state, setState] = useState<DemoState>(loadState)
  const grants = useDesignerGrants()
  const [route, setRoute] = useState<ModuleId | "restricted">(routeFromHash)
  const [mobileNav, setMobileNav] = useState(false)
  const [message, setMessage] = useState("")
  const [readNotices, setReadNotices] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem("dk-designer-read-notifications") || "[]") } catch { return [] } })
  const [dark, setDark] = useState(() => localStorage.getItem("dk-designer-theme") === "dark")
  const mainRef = useRef<HTMLElement>(null)
  const current = modules.find(item => item.id === route) || modules[0]
  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)) }, [state])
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
  const noticeKeys = [...state.designs.filter(item => item.status !== "Completed").map(item => item.id + ":" + item.status), ...state.activity.map(item => "activity:" + item)]
  const notificationCount = noticeKeys.filter(key => !readNotices.includes(key)).length
  function openNotifications() { setReadNotices(noticeKeys); localStorage.setItem("dk-designer-read-notifications", JSON.stringify(noticeKeys)); if (route !== "notifications") sessionStorage.setItem("dk-designer-notification-return", location.hash || "#overview"); go("notifications") }
  function returnFromNotifications() { const target = sessionStorage.getItem("dk-designer-notification-return") || "#overview"; location.assign(/^#(?:overview|designs|products|banners|promotions|clients|dealers|enquiries|orders)(?:\?|$)/.test(target) ? target : "#overview") }
  function signIn() { setState(currentState => ({ ...currentState, signedIn: true })); window.location.assign("#overview") }
  function signOut() { setState(currentState => ({ ...currentState, signedIn: false })); setMessage("") }
  function notify(text: string) { setMessage(text); scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }) }
  function updateDesign(request: DesignRequest) { setState(currentState => ({ ...currentState, designs: currentState.designs.map(item => item.id === request.id ? request : item), activity: [`${request.id} changed to ${request.status}`, ...currentState.activity] })) }
  const recordModule = route !== "restricted" && route !== "overview" && route !== "designs" ? route : null
  const unread = useMemo(() => state.designs.filter(item => item.status !== "Completed").length, [state.designs])
  if (!state.signedIn) return <SignIn onSignIn={signIn} />
  return <div className="app-shell">
    <a className="skip-link" href="#main-content">Skip to main content</a>
    {mobileNav && <button className="backdrop" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
    <aside className="sidebar" data-open={mobileNav}>
      <div className="brand"><img src="./assets/logo.png" alt="DEKOVINO" /><span>DESIGNER</span><button className="icon-button mobile-close" onClick={() => setMobileNav(false)} aria-label="Close menu"><LocalIcon name="X" size={20} /></button></div>
      <nav className="designer-navigation" aria-label="Designer workspace">{[
        { label: "Work", ids: ["overview", "designs", "orders"] },
        { label: "Catalogue & content", ids: ["products", "catalogues", "banners", "promotions", "ranges"] },
        { label: "Partners & access", ids: ["onboard-clients", "clients", "dealers", "enquiries"] },
      ].map(group => <section key={group.label} className="sidebar-nav-group" aria-label={group.label}><h2>{group.label}</h2>{group.ids.filter(id => permitted(grants,id)).map(id => { const module = modules.find(item => item.id === id)!; return <button key={id} aria-current={route === id ? "page" : undefined} onClick={() => go(module.id)}><LocalIcon name={module.icon} size={20} /><span>{module.label}</span>{id === "designs" && <b>{unread}</b>}</button> })}</section>)}</nav>
    </aside>
    <div className="main-column">
      <header className="topbar"><div className="topbar-title"><button className="icon-button menu-button" onClick={() => setMobileNav(true)} aria-label="Open navigation"><LocalIcon name="Menu" size={21} /></button><div><small>DESIGNER / {current.short.toUpperCase()}</small><strong>{current.label}</strong></div></div><div className="topbar-actions"><button className="icon-button" onClick={() => setDark(value => !value)} aria-label={`Use ${dark ? "light" : "dark"} theme`}><LocalIcon name={dark ? "Sun" : "Moon"} size={19} /></button><button className="icon-button" aria-label={`Notifications, ${notificationCount} unread`} onClick={openNotifications}><LocalIcon name="Bell" size={19} />{notificationCount > 0 && <i>{notificationCount}</i>}</button><span className="permission-chip" title={grants ? `Demo grants: ${grants.name}` : "Existing demo module access"}><LocalIcon name="ShieldCheck" size={16} />{grants ? grants.name : "Granted modules"}</span><details className="persona-switch"><summary aria-label="Switch persona, currently Designer"><span><span className="persona-prefix">View as: </span><strong>Designer</strong></span><LocalIcon name="ChevronDown" size={15} /></summary><div><a href={appLinks.customer}>Customer</a><a href={appLinks.admin}>Admin</a><a href="./" aria-current="page">Designer</a><a href={appLinks.client}>Client</a><a href={appLinks.dealer}>Dealer</a></div></details><AccountMenu name="Samira Khanna" role="In-house designer" Icon={LocalIcon} onSignOut={signOut} /></div></header>
      <main id="main-content" ref={mainRef} tabIndex={-1}>{message && <Notice message={message} onClose={() => setMessage("")} />}{route === "restricted" || !permitted(grants,route) ? <Restricted go={() => go("overview")} /> : route === "overview" ? <Overview state={state} go={go} /> : route === "notifications" ? <><PageHeading eyebrow="Designer workspace" title="Notifications" text="Request updates and recent activity." onBack={returnFromNotifications} /><section className="panel">{state.designs.filter(row => row.status !== "Completed").map(row => <p key={row.id}><Button kind="quiet" icon="Bell" onClick={() => { location.hash = "designs?request=" + encodeURIComponent(row.id) }}>{row.name} · {row.status}</Button></p>)}{state.activity.map((text, index) => <p key={index}>{text}</p>)}</section></> : route === "designs" ? <DesignBoard requests={state.designs} update={updateDesign} notify={notify} /> : route === "clients" || route === "dealers" || route === "onboard-clients" ? <PartnerConsole key={route} kind={route === "dealers" ? "dealers" : "clients"} onboard={route === "onboard-clients"} role="Designer" Icon={LocalIcon}/> : route === "catalogues" ? <EcatalogueConsole role="Designer" Icon={LocalIcon}/> : route === "promotions" || route === "ranges" ? <CommercialConsole key={route} kind={route === "promotions" ? "offers" : "ranges"} role="Designer" Icon={LocalIcon}/> : route === "products" || route === "banners" ? <CatalogueConsole key={route} kind={route} Icon={LocalIcon} /> : recordModule && recordModule !== "notifications" ? <RecordsConsole key={recordModule} module={recordModule} rows={state.records[recordModule]} setRows={rows => setState(currentState => ({ ...currentState, records: { ...currentState.records, [recordModule]: rows } }))} notify={notify} /> : null}</main>
    </div>
    <nav className="mobile-tabs" aria-label="Quick navigation">{modules.filter(module=>["overview","designs","products","banners"].includes(module.id)&&permitted(grants,module.id)).map(module => <button key={module.id} aria-current={route === module.id ? "page" : undefined} onClick={() => go(module.id)}><LocalIcon name={module.icon} size={19} /><span>{module.short}</span></button>)}</nav>
  </div>
}
