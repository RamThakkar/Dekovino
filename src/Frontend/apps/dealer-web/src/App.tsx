import { appLinks } from "@dekovino/portal-kit/app-links"
import { ProofViewer } from "@dekovino/portal-kit/ProofViewer"
import { demoProofPath } from "@dekovino/portal-kit/demo-attachments"
import { assetUrl } from "@dekovino/portal-kit/catalogue-store.js"
import { PasswordInput } from "@dekovino/portal-kit/PasswordInput"
import { AccountMenu } from "@dekovino/portal-kit/AccountMenu"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { LocalIcon } from "@/components/local-icon"
import { useTheme } from "@/components/theme-provider"

type Section = "overview" | "requests" | "fulfilment" | "completed" | "notifications" | "access"
type OrderStatus = "Needs response" | "Awaiting customer payment" | "Ready to prepare" | "Delivery today" | "Completed"
type AccessStage = "login" | "reset" | "activate" | "ready"

type Brand = { id: string; name: string; active: boolean }
type Order = {
  id: string
  brand: string
  placed: string
  item: string
  finish: string
  requestedQty: number
  availableQty?: number
  deliveryDays?: number
  amount: number
  pincode: string
  status: OrderStatus
  overdue?: boolean
  paid?: boolean
  customer?: string
  phone?: string
  address?: string
  deliveryToday?: boolean
  challan?: string
  history: string[]
}
type DealerData = { accessStage: AccessStage; passwordReset: boolean; brands: Brand[]; orders: Order[] }

const storageKey = "dk-dealer-demo-v2"
const initialData: DealerData = {
  accessStage: "login",
  passwordReset: false,
  brands: [
    { id: "BRD-ROY", name: "Royale Laminates", active: false },
    { id: "BRD-ALP", name: "Alpha Design", active: false },
    { id: "BRD-URB", name: "Urban Wood Décor", active: false },
  ],
  orders: [
    { id: "ORD-1042", brand: "Royale Laminates", placed: "17 Nov 2026 · 09:20", item: "Natural Walnut · RW-218", finish: "Suede", requestedQty: 12, amount: 24680, pincode: "600028", status: "Needs response", overdue: true, history: ["Customer placed the buy order", "Response time exceeded the sample TAT"] },
    { id: "ORD-1038", brand: "Alpha Design", placed: "16 Nov 2026 · 15:05", item: "Ivory Marble · ALP-005", finish: "High gloss", requestedQty: 6, availableQty: 6, deliveryDays: 3, amount: 18900, pincode: "600017", status: "Awaiting customer payment", history: ["Customer placed the buy order", "You confirmed 6 sheets within 3 days"] },
    { id: "ORD-1034", brand: "Royale Laminates", placed: "15 Nov 2026 · 11:40", item: "Classic Teak · CT-442", finish: "Textured", requestedQty: 8, availableQty: 8, deliveryDays: 2, amount: 21760, pincode: "600042", status: "Ready to prepare", paid: true, customer: "Ananya Rao", phone: "+91 90000 12345", address: "24, Sample Avenue, Velachery, Chennai 600042", history: ["You confirmed 8 sheets within 2 days", "Customer payment verified", "Customer fulfilment details released"] },
    { id: "ORD-1027", brand: "Alpha Design", placed: "12 Nov 2026 · 10:10", item: "Woodgrain Oak · ALP-001", finish: "Matte", requestedQty: 4, availableQty: 4, deliveryDays: 2, amount: 12400, pincode: "600020", status: "Completed", paid: true, customer: "Sample Customer", phone: "+91 90000 56789", address: "Fictional delivery address, Chennai 600020", challan: "DC-1027.pdf", history: ["Customer payment verified", "Delivery scheduled", "Delivery challan uploaded", "Order completed"] },
  ],
}

const navItems: { id: Section; label: string; icon: string }[] = [
  { id: "overview", label: "Overview", icon: "LayoutDashboard" },
  { id: "requests", label: "Buy order requests", icon: "ClipboardList" },
  { id: "fulfilment", label: "Pending fulfilment", icon: "Truck" },
  { id: "completed", label: "Completed orders", icon: "BadgeCheck" },
  { id: "notifications", label: "Notifications", icon: "Bell" },
  { id: "access", label: "Access & brands", icon: "ShieldCheck" },
]

function currentSection(): Section {
  const value = location.hash.replace(/^#/, "").split("?")[0] as Section
  return navItems.some(item => item.id === value) ? value : "overview"
}

function readData(): DealerData {
  try {
    const stored = localStorage.getItem(storageKey)
    if (stored) return JSON.parse(stored) as DealerData
  } catch { /* Restore fictional data if browser storage is invalid. */ }
  return structuredClone(initialData)
}

function readyData(): DealerData {
  const value = structuredClone(initialData)
  value.accessStage = "ready"
  value.passwordReset = true
  value.brands = value.brands.map((brand, index) => ({ ...brand, active: index < 2 }))
  return value
}

function money(value: number) { return `₹${value.toLocaleString("en-IN")}` }
function activeBrand(data: DealerData, name: string) { return data.brands.some(brand => brand.name === name && brand.active) }

function Status({ value, overdue }: { value: OrderStatus; overdue?: boolean }) {
  return <span className={`status status-${value.toLowerCase().replaceAll(" ", "-")}${overdue ? " status-overdue" : ""}`}>{overdue ? "Overdue · " : ""}{value}</span>
}

function Journey({ order }: { order: Order }) {
  const stages = [
    { label: "Confirm", done: order.status !== "Needs response", icon: "PackageCheck" },
    { label: "Payment", done: Boolean(order.paid), icon: "WalletCards" },
    { label: "Prepare", done: Boolean(order.deliveryToday) || order.status === "Completed", icon: "Boxes" },
    { label: "Challan", done: Boolean(order.challan), icon: "FileCheck2" },
    { label: "Complete", done: order.status === "Completed", icon: "BadgeCheck" },
  ]
  return <ol className="journey" aria-label="Order journey">{stages.map((stage, index) => <li key={stage.label} data-done={stage.done}><span><LocalIcon name={stage.icon} size={17} /></span><small>{stage.label}</small>{index < stages.length - 1 && <i />}</li>)}</ol>
}

function AccessSetup({ data, onChange, theme, onTheme }: { data: DealerData; onChange: (next: DealerData) => void; theme: string; onTheme: () => void }) {
  const [error, setError] = useState("")

  function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (String(form.get("mobile")).replace(/\D/g, "") !== "9000000000" || form.get("password") !== "Demo@123") {
      setError("Enter the sample Dealer mobile number and password shown below.")
      return
    }
    setError("")
    onChange({ ...data, accessStage: data.passwordReset ? data.brands.some(brand => brand.active) ? "ready" : "activate" : "reset" })
  }

  function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get("newPassword") || "")
    if (password.length < 8) { setError("Use at least 8 characters for the new password."); return }
    if (password !== form.get("confirmPassword")) { setError("The passwords do not match."); return }
    if (password === "Demo@123") { setError("Choose a password different from the initial password."); return }
    setError("")
    onChange({ ...data, passwordReset: true, accessStage: "activate" })
  }

  function activate() {
    if (!data.brands.some(brand => brand.active)) { setError("Activate at least one assigned brand to continue."); return }
    setError("")
    onChange({ ...data, accessStage: "ready" })
  }

  const step = data.accessStage === "login" ? 1 : data.accessStage === "reset" ? 2 : 3
  return <main className="access-gate">
    <div className="gate-topbar"><img src="./assets/logo.png" alt="DEKOVINO" /><div><span>DEALER</span><button className="icon-button" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} onClick={onTheme}><LocalIcon name={theme === "dark" ? "Sun" : "Moon"} size={19} /></button></div></div>
    <section className="gate-card">
      <div className="gate-progress" aria-label={`Dealer access setup, step ${step} of 3`}><span data-active={step >= 1}>1</span><i data-active={step > 1} /><span data-active={step >= 2}>2</span><i data-active={step > 2} /><span data-active={step >= 3}>3</span></div>
      {data.accessStage === "login" && <><p className="eyebrow">Restricted Dealer login</p><h1>Open your assigned orders.</h1><p className="gate-intro">This application link was shared with Mahesh Dealers through WhatsApp.</p><div className="whatsapp-note"><LocalIcon name="MessageCircle" size={20} /><div><strong>WhatsApp app link received</strong><small>Only the assigned mobile number can use this Dealer workspace.</small></div></div><form className="gate-form" onSubmit={login}><label htmlFor="dealer-mobile">Login ID (Mobile No.)</label><input id="dealer-mobile" name="mobile" inputMode="numeric" autoComplete="username" required /><label htmlFor="dealer-password">Password</label><PasswordInput Icon={LocalIcon} id="dealer-password" name="password"  autoComplete="current-password" required />{error && <p className="gate-error" role="alert">{error}</p>}<button className="button button-primary" type="submit">Sign in securely<LocalIcon name="ArrowRight" size={17} /></button></form><p className="demo-credentials"><strong>Sample access</strong><span>Mobile: 9000000000</span><span>Password: Demo@123</span></p></>}
      {data.accessStage === "reset" && <><button className="back-button" onClick={() => onChange({ ...data, accessStage: "login" })}><LocalIcon name="ArrowLeft" size={17} />Back to login</button><p className="eyebrow">First login · Password reset</p><h1>Set a new password.</h1><p className="gate-intro">The initial password must be replaced before assigned brands and orders become available.</p><form className="gate-form" onSubmit={resetPassword}><label htmlFor="new-password">New password</label><PasswordInput Icon={LocalIcon} id="new-password" name="newPassword"  minLength={8} autoComplete="new-password" required /><small>Use at least 8 characters.</small><label htmlFor="confirm-password">Confirm new password</label><PasswordInput Icon={LocalIcon} id="confirm-password" name="confirmPassword"  minLength={8} autoComplete="new-password" required />{error && <p className="gate-error" role="alert">{error}</p>}<button className="button button-primary" type="submit">Reset password<LocalIcon name="KeyRound" size={17} /></button></form><p className="demo-disclaimer">This preview validates the password but never stores it.</p></>}
      {data.accessStage === "activate" && <><button className="back-button" onClick={() => onChange({ ...data, accessStage: "login" })}><LocalIcon name="ArrowLeft" size={17} />Back to login</button><p className="eyebrow">Assigned access · Brand activation</p><h1>Activate your brands.</h1><p className="gate-intro">Choose the assigned brands Mahesh Dealers will fulfil. Only active brand orders appear in the workspace.</p><div className="gate-brands">{data.brands.map(brand => <label key={brand.id}><span className="brand-monogram">{brand.name.slice(0, 2).toUpperCase()}</span><span><strong>{brand.name}</strong><small>{brand.id} · Assigned by Admin</small></span><input type="checkbox" checked={brand.active} onChange={() => { setError(""); onChange({ ...data, brands: data.brands.map(item => item.id === brand.id ? { ...item, active: !item.active } : item) }) }} /></label>)}</div>{error && <p className="gate-error" role="alert">{error}</p>}<button className="button button-primary gate-continue" onClick={activate}>Activate and open orders<LocalIcon name="ShieldCheck" size={18} /></button></>}
    </section>
    <p className="gate-footer"><LocalIcon name="Info" size={16} />Fictional local records · No account or message is created.</p>
  </main>
}

function App() {
  const [section, setSection] = useState<Section>(currentSection)
  const [data, setData] = useState<DealerData>(readData)
  const [selectedId, selectRecord] = useState<string | null>(() => new URLSearchParams(location.hash.split("?")[1]).get("record"))
  function setSelectedId(id: string | null) { history.pushState(null, "", "#" + section + (id ? "?record=" + encodeURIComponent(id) : "")); selectRecord(id) }
  const [mobileNav, setMobileNav] = useState(false)
  const [message, setMessage] = useState("")
  const [notificationVisit, setNotificationVisit] = useState(0)
  const { theme, setTheme } = useTheme()
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => { localStorage.setItem(storageKey, JSON.stringify(data)) }, [data])
  useEffect(() => {
    const update = () => { setSection(currentSection()); selectRecord(new URLSearchParams(location.hash.split("?")[1]).get("record")); setMobileNav(false); setMessage("") }
    addEventListener("hashchange", update)
    addEventListener("popstate", update)
    return () => { removeEventListener("hashchange", update); removeEventListener("popstate", update) }
  }, [])

  const scopedOrders = useMemo(() => data.orders.filter(order => activeBrand(data, order.brand)), [data])
  const requests = useMemo(() => scopedOrders.filter(order => order.status === "Needs response" || order.status === "Awaiting customer payment"), [scopedOrders])
  const fulfilment = useMemo(() => scopedOrders.filter(order => order.status === "Ready to prepare" || order.status === "Delivery today"), [scopedOrders])
  const completed = useMemo(() => scopedOrders.filter(order => order.status === "Completed"), [scopedOrders])
  const overdue = requests.filter(order => order.overdue && order.status === "Needs response")

  function go(next: Section, orderId?: string) {
    if (next === "notifications" && section !== "notifications") sessionStorage.setItem("dk-dealer-notifications-return", location.hash || "#overview")
    window.history.pushState(null, "", `#${next}${orderId ? "?record=" + encodeURIComponent(orderId) : ""}`)
    setSection(next); selectRecord(orderId || null); setMobileNav(false); setMessage("")
  }
  function openNotifications() { go("notifications"); setNotificationVisit(value => value + 1) }
  useEffect(() => { if (section !== "notifications" || !notificationVisit) return; const frame = requestAnimationFrame(() => { const target = document.querySelector<HTMLElement>(".notice-list button") || document.getElementById("main"); target?.focus(); target?.scrollIntoView({ block: "center", behavior: "smooth" }) }); return () => cancelAnimationFrame(frame) }, [section, notificationVisit])
  function returnFromNotifications() { const previous = sessionStorage.getItem("dk-dealer-notifications-return"); location.hash = /^#(?:overview|requests|fulfilment|completed|access)(?:\?|$)/.test(previous || "") ? previous! : "overview" }
  function flash(text: string) { setMessage(text); scrollTo({ top: 0, behavior: "smooth" }) }
  function updateOrder(id: string, changes: Partial<Order>, history: string) {
    setData(current => ({ ...current, orders: current.orders.map(order => order.id === id ? { ...order, ...changes, history: [...order.history, history] } : order) }))
  }
  function confirmOrder(event: FormEvent<HTMLFormElement>, order: Order) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const quantity = Number(form.get("quantity")); const days = Number(form.get("days"))
    if (quantity < 1 || quantity > order.requestedQty || days < 1 || days > 30) return
    updateOrder(order.id, { availableQty: quantity, deliveryDays: days, status: "Awaiting customer payment", overdue: false }, `You confirmed ${quantity} sheets within ${days} days`)
    flash(`${order.id} confirmed. The customer can now review the response and pay.`)
  }
  function completeOrder(event: FormEvent<HTMLFormElement>, order: Order) {
    event.preventDefault()
    const file = fileRef.current?.files?.[0]
    if (!file) return
    if (file.size > 2 * 1024 * 1024 || !["application/pdf", "image/jpeg", "image/png"].includes(file.type)) { flash("Use a PDF, JPG or PNG file under 2 MB."); return }
    updateOrder(order.id, { challan: file.name, status: "Completed" }, `Delivery challan uploaded: ${file.name}`)
    setSelectedId(null); flash(`${order.id} completed and moved to Completed orders.`)
  }

  function OrderFacts({ order, contact = false }: { order: Order; contact?: boolean }) {
    return <dl className="facts"><div><dt>Brand</dt><dd>{order.brand}</dd></div><div><dt>Item</dt><dd>{order.item}</dd></div><div><dt>Finish</dt><dd>{order.finish}</dd></div><div><dt>Requested quantity</dt><dd>{order.requestedQty} sheets</dd></div><div><dt>Total amount</dt><dd>{money(order.amount)}</dd></div><div><dt>Delivery pincode</dt><dd>{order.pincode}</dd></div>{contact && <><div><dt>Customer</dt><dd>{order.customer}</dd></div><div><dt>Mobile</dt><dd>{order.phone}</dd></div><div className="fact-wide"><dt>Delivery address</dt><dd>{order.address}</dd></div></>}</dl>
  }

  function OrderList({ rows, empty, onOpen }: { rows: Order[]; empty: string; onOpen: (id: string) => void }) {
    return rows.length ? <div className="order-list">{rows.map(order => <button key={order.id} className="order-row" onClick={() => onOpen(order.id)}><span className="order-mark"><LocalIcon name={order.status === "Completed" ? "BadgeCheck" : order.paid ? "Truck" : "ClipboardList"} size={20} /></span><span className="order-copy"><strong>{order.id}</strong><small>{order.item}</small><em>{order.brand} · {order.requestedQty} sheets · {money(order.amount)}</em></span><span className="order-meta"><Status value={order.status} overdue={order.overdue} /><LocalIcon name="ChevronRight" size={18} /></span></button>)}</div> : <div className="empty"><LocalIcon name="Inbox" size={28} /><h3>Nothing here right now</h3><p>{empty}</p></div>
  }

  function Overview() {
    const next = overdue[0] || fulfilment[0]
    return <><header className="page-heading"><div><p className="eyebrow">Dealer workspace</p><h1>Good morning, Mahesh.</h1><p>Confirm what you can supply, then keep paid orders moving.</p></div><button className="button button-quiet" onClick={() => { setData(readyData()); flash("Sample Dealer data restored.") }}><LocalIcon name="RotateCcw" size={17} />Reset sample data</button></header>
      <section className="priority-card"><div><p className="eyebrow">Next action</p>{next ? <><h2>{next.overdue ? "An order needs your response" : "A paid order is ready to prepare"}</h2><p>{next.id} · {next.item} · {next.brand}</p><button className="button button-primary" onClick={() => go(next.paid ? "fulfilment" : "requests", next.id)}>Open {next.id}<LocalIcon name="ArrowRight" size={17} /></button></> : <><h2>You are caught up</h2><p>New assigned orders will appear here.</p></>}</div><div className="priority-count"><strong>{String(overdue.length).padStart(2, "0")}</strong><span>overdue<br />responses</span></div></section>
      <section className="metric-strip"><button onClick={() => go("requests")}><LocalIcon name="ClipboardList" size={20} /><span><strong>{requests.filter(order => order.status === "Needs response").length}</strong><small>Need response</small></span></button><button onClick={() => go("fulfilment")}><LocalIcon name="Truck" size={20} /><span><strong>{fulfilment.length}</strong><small>To fulfil</small></span></button><button onClick={() => go("completed")}><LocalIcon name="BadgeCheck" size={20} /><span><strong>{completed.length}</strong><small>Completed</small></span></button></section>
      <div className="dashboard-grid"><section className="panel"><div className="panel-head"><div><p className="eyebrow">Assigned brands</p><h2>Ready for orders</h2></div><button className="text-button" onClick={() => go("access")}>Manage</button></div><div className="brand-stack">{data.brands.map(brand => <div key={brand.id}><span className="brand-monogram">{brand.name.slice(0, 2).toUpperCase()}</span><span><strong>{brand.name}</strong><small>{brand.id}</small></span><span className={`brand-state ${brand.active ? "active" : ""}`}>{brand.active ? "Active" : "Activation needed"}</span></div>)}</div></section><section className="panel"><div className="panel-head"><div><p className="eyebrow">Recent activity</p><h2>Order handoffs</h2></div></div><div className="activity-list">{scopedOrders.slice(0, 3).map(order => <div key={order.id}><span><LocalIcon name="Clock3" size={17} /></span><p><strong>{order.id}</strong>{order.history.at(-1)}</p></div>)}</div></section></div></>
  }

  function Requests() {
    const selected = requests.find(order => order.id === selectedId)
    return <><header className="page-heading"><div><p className="eyebrow">Orders / Availability</p><ModuleTitle Icon={LocalIcon} onBack={() => selected ? setSelectedId(null) : go("overview")} label={selected ? "Back to list" : "Back to dashboard"}>Buy order requests</ModuleTitle><p>Review assigned orders and confirm available quantity and delivery days.</p></div></header>{selected ? <div className="detail-shell"><section className="detail-card"><div className="detail-title"><div><p className="eyebrow">{selected.placed}</p><h2>{selected.id}</h2></div><Status value={selected.status} overdue={selected.overdue} /></div><Journey order={selected} /><OrderFacts order={selected} />{selected.status === "Needs response" ? activeBrand(data, selected.brand) ? <form className="response-form" onSubmit={event => confirmOrder(event, selected)}><div><label htmlFor="available-quantity">Available quantity</label><input id="available-quantity" name="quantity" type="number" min="1" max={selected.requestedQty} defaultValue={selected.requestedQty} required /><small>Maximum requested: {selected.requestedQty} sheets</small></div><div><label htmlFor="delivery-days">Expected delivery days</label><input id="delivery-days" name="days" type="number" min="1" max="30" defaultValue="3" required /><small>Enter 1–30 days</small></div><button className="button button-primary" type="submit"><LocalIcon name="PackageCheck" size={18} />Confirm availability</button></form> : <div className="callout warning"><LocalIcon name="ShieldAlert" size={20} /><div><strong>Activate {selected.brand} first</strong><p>This assigned brand must be active before you can confirm the order.</p><button className="text-button" onClick={() => go("access")}>Open brand access</button></div></div> : <div className="callout"><LocalIcon name="Clock3" size={20} /><div><strong>Waiting for customer payment</strong><p>Your confirmation is saved. Customer contact details remain hidden until payment is verified.</p></div></div>}</section></div> : <section className="panel list-panel"><div className="panel-head"><div><p className="eyebrow">{requests.length} open</p><h2>Assigned requests</h2></div>{overdue.length > 0 && <span className="alert-label"><LocalIcon name="TimerOff" size={16} />{overdue.length} over TAT</span>}</div><OrderList rows={requests} empty="New requests for your active brands will appear here." onOpen={setSelectedId} /></section>}</>
  }

  function Fulfilment() {
    const selected = fulfilment.find(order => order.id === selectedId)
    return <><header className="page-heading"><div><p className="eyebrow">Orders / Fulfilment</p><ModuleTitle Icon={LocalIcon} onBack={() => selected ? setSelectedId(null) : go("overview")} label={selected ? "Back to list" : "Back to dashboard"}>Pending fulfilment</ModuleTitle><p>Customer details are visible only for paid orders released for delivery.</p></div></header>{selected ? <div className="detail-shell"><section className="detail-card"><div className="detail-title"><div><p className="eyebrow">Payment verified</p><h2>{selected.id}</h2></div><Status value={selected.status} /></div><Journey order={selected} /><OrderFacts order={selected} contact /><div className="secure-note"><LocalIcon name="LockKeyholeOpen" size={19} /><p>Customer contact details were released after verified payment for fulfilment only.</p></div>{!selected.deliveryToday ? <button className="button button-primary" onClick={() => { updateOrder(selected.id, { deliveryToday: true, status: "Delivery today" }, "Delivery scheduled for today"); flash(`${selected.id} marked for delivery today.`) }}><LocalIcon name="Truck" size={18} />Order will be delivered today</button> : <form className="challan-form" onSubmit={event => completeOrder(event, selected)}><div><label htmlFor="challan">Upload delivery challan</label><input ref={fileRef} id="challan" type="file" accept="application/pdf,image/jpeg,image/png" required /><small>PDF, JPG or PNG · maximum 2 MB</small></div><button className="button button-primary" type="submit"><LocalIcon name="FileUp" size={18} />Upload and complete order</button></form>}</section></div> : <section className="panel list-panel"><div className="panel-head"><div><p className="eyebrow">{fulfilment.length} ready</p><h2>Paid purchase orders</h2></div></div><OrderList rows={fulfilment} empty="Paid orders released to your dealership will appear here." onOpen={setSelectedId} /></section>}</>
  }

  function Completed() {
    const selected = completed.find(order => order.id === selectedId)
    return <><header className="page-heading"><div><p className="eyebrow">Orders / Archive</p><ModuleTitle Icon={LocalIcon} onBack={() => selected ? setSelectedId(null) : go("overview")} label={selected ? "Back to list" : "Back to dashboard"}>Completed orders</ModuleTitle><p>Review fulfilled orders and their delivery challans.</p></div></header>{selected ? <div className="detail-shell"><section className="detail-card"><div className="detail-title"><div><p className="eyebrow">Fulfilment complete</p><h2>{selected.id}</h2></div><Status value={selected.status} /></div><Journey order={selected} /><OrderFacts order={selected} contact /><div className="challan-record"><LocalIcon name="FileCheck2" size={24} /><div><strong>{selected.challan}</strong><small>Delivery challan · demo filename only</small></div><button className="button button-quiet" onClick={() => flash("The demo stores a filename only; no downloadable file is connected.")}>View challan</button></div></section></div> : <section className="panel list-panel"><div className="panel-head"><div><p className="eyebrow">{completed.length} orders</p><h2>Fulfilment history</h2></div></div><OrderList rows={completed} empty="Completed orders will remain available here." onOpen={setSelectedId} /></section>}</>
  }

  function Notifications() {
    const notices = [...overdue.map(order => ({ id: order.id, icon: "TimerOff", title: `${order.id} is over TAT`, body: "Confirm available quantity and delivery days.", action: () => go("requests", order.id) })), ...fulfilment.map(order => ({ id: order.id, icon: "Truck", title: `${order.id} is ready to fulfil`, body: "Payment is verified and customer details are available.", action: () => go("fulfilment", order.id) }))]
    return <><header className="page-heading"><div><ModuleTitle Icon={LocalIcon} onBack={returnFromNotifications} label="Back to previous page">Notifications</ModuleTitle><p>Order alerts and fulfilment handoffs that need your attention.</p></div></header><section className="panel list-panel"><div className="notice-list">{!notices.length && <div className="empty-state"><LocalIcon name="Bell" size={24} /><h2>You’re all caught up</h2><p>Order alerts will appear here when they need your attention.</p></div>}{notices.map(notice => <button key={`${notice.id}-${notice.icon}`} onClick={notice.action}><span><LocalIcon name={notice.icon} size={20} /></span><p><strong>{notice.title}</strong><small>{notice.body}</small></p><LocalIcon name="ArrowRight" size={17} /></button>)}</div></section></>
  }

  function Access() {
    return <><header className="page-heading"><div><p className="eyebrow">Account / Restricted access</p><ModuleTitle Icon={LocalIcon} onBack={() => go("overview")}>Access & brands</ModuleTitle><p>Your mobile login can open only the brands and orders assigned to this dealership.</p></div></header><section className="setup-rail"><div data-done="true"><span>1</span><p><strong>WhatsApp app link</strong><small>Restricted Dealer access received</small></p><LocalIcon name="Check" size={18} /></div><div data-done={data.passwordReset}><span>2</span><p><strong>First-login password reset</strong><small>{data.passwordReset ? "Password setup complete" : "Password reset required"}</small></p>{data.passwordReset ? <LocalIcon name="Check" size={18} /> : <button className="text-button" onClick={() => setData(current => ({ ...current, passwordReset: true }))}>Mark complete</button>}</div><div data-done={data.brands.some(brand => brand.active)}><span>3</span><p><strong>Activate assigned brands</strong><small>{data.brands.filter(brand => brand.active).length} of {data.brands.length} active</small></p><LocalIcon name={data.brands.some(brand => brand.active) ? "Check" : "Minus"} size={18} /></div></section><section className="panel"><div className="panel-head"><div><p className="eyebrow">Assigned scope</p><h2>Brand activation</h2></div></div><div className="access-list">{data.brands.map(brand => <div key={brand.id}><span className="brand-monogram">{brand.name.slice(0, 2).toUpperCase()}</span><p><strong>{brand.name}</strong><small>{brand.id} · Assigned by Admin</small></p><button className={`toggle ${brand.active ? "on" : ""}`} role="switch" aria-checked={brand.active} aria-label={`${brand.active ? "Deactivate" : "Activate"} ${brand.name}`} onClick={() => setData(current => ({ ...current, brands: current.brands.map(item => item.id === brand.id ? { ...item, active: !item.active } : item) }))}><span /></button></div>)}</div></section><section className="panel"><ProofViewer src={assetUrl(demoProofPath("DLR-018"))} name="Mahesh Dealers" Icon={LocalIcon} demo fileName="DLR-018-id-proof-sample.png"/></section></>
  }

  if (data.accessStage !== "ready") return <AccessSetup data={data} onChange={setData} theme={theme} onTheme={() => setTheme(theme === "dark" ? "light" : "dark")} />

  const content = section === "overview" ? Overview() : section === "requests" ? Requests() : section === "fulfilment" ? Fulfilment() : section === "completed" ? Completed() : section === "notifications" ? Notifications() : Access()

  return <div className="app-shell">
    <a className="skip-link" href="#main">Skip to main content</a>
    <aside className="sidebar" data-open={mobileNav}><div className="brand"><img src="./assets/logo.png" alt="DEKOVINO" /><span>DEALER</span><button className="icon-button mobile-close" aria-label="Close menu" onClick={() => setMobileNav(false)}><LocalIcon name="X" size={20} /></button></div><nav aria-label="Dealer workspace">{[{ label: "Work", ids: ["overview"] }, { label: "Orders", ids: ["requests", "fulfilment", "completed"] }, { label: "Account", ids: ["access"] }].map(group => <section className="sidebar-nav-group" key={group.label} aria-label={group.label}><h2>{group.label}</h2>{navItems.filter(item => group.ids.includes(item.id)).map(item => <button key={item.id} aria-current={section === item.id ? "page" : undefined} onClick={() => go(item.id)}><LocalIcon name={item.icon} size={19} /><span>{item.label}</span></button>)}</section>)}</nav></aside>
    <div className="main-column"><header className="topbar"><div className="topbar-title"><button className="icon-button menu-button" aria-label="Open menu" onClick={() => setMobileNav(true)}><LocalIcon name="Menu" size={20} /></button><div><small>DEKOVINO / DEALER</small><strong>{navItems.find(item => item.id === section)?.label}</strong></div></div><div className="topbar-actions"><button className="icon-button" aria-label={`Open notifications, ${overdue.length + fulfilment.length} alerts`} title="Open notifications" aria-current={section === "notifications" ? "page" : undefined} onClick={openNotifications}><LocalIcon name="Bell" size={19} />{overdue.length + fulfilment.length > 0 && <i>{overdue.length + fulfilment.length}</i>}</button><button className="icon-button" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}><LocalIcon name={theme === "dark" ? "Sun" : "Moon"} size={19} /></button><details className="persona-switch"><summary aria-label="Switch persona, currently Dealer"><span><span className="persona-prefix">View as: </span><strong>Dealer</strong></span><LocalIcon name="ChevronDown" size={15} /></summary><div><a href={appLinks.customer}>Customer</a><a href={appLinks.admin}>Admin</a><a href={appLinks.designer}>Designer</a><a href={appLinks.client}>Client</a><a href="./" aria-current="page">Dealer</a></div></details><AccountMenu name="Mahesh Dealers" role="Dealer · DLR-018" Icon={LocalIcon} onSignOut={() => setData(current => ({ ...current, accessStage: "login" }))} /></div></header><main id="main" tabIndex={-1}>{message && <div className="feedback" role="status"><LocalIcon name="CircleCheck" size={18} /><span>{message}</span><button className="icon-button" aria-label="Dismiss message" onClick={() => setMessage("")}><LocalIcon name="X" size={16} /></button></div>}{content}</main><nav className="mobile-tabs" aria-label="Primary Dealer navigation">{navItems.slice(0, 4).map(item => <button key={item.id} aria-current={section === item.id ? "page" : undefined} onClick={() => go(item.id)}><LocalIcon name={item.icon} size={20} /><span>{item.id === "requests" ? "Requests" : item.id === "fulfilment" ? "Fulfil" : item.id}</span></button>)}</nav></div>{mobileNav && <button className="backdrop" aria-label="Close menu" onClick={() => setMobileNav(false)} />}
  </div>
}

export default App
