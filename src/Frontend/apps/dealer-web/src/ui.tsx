import type { OrderDetail, OrderStatus, OrderSummary } from "@dekovino/api-client"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import type { ReactNode } from "react"

export type Section = "overview" | "requests" | "fulfilment" | "completed" | "notifications" | "access"

export const navItems: { id: Section; label: string; icon: string }[] = [
  { id: "overview", label: "Overview", icon: "LayoutDashboard" },
  { id: "requests", label: "Buy order requests", icon: "ClipboardList" },
  { id: "fulfilment", label: "Pending fulfilment", icon: "Truck" },
  { id: "completed", label: "Completed orders", icon: "BadgeCheck" },
  { id: "notifications", label: "Notifications", icon: "Bell" },
  { id: "access", label: "Access & brands", icon: "ShieldCheck" },
]

export function currentSection(): Section {
  const value = location.hash.replace(/^#/, "").split("?")[0] as Section
  return navItems.some(item => item.id === value) ? value : "overview"
}
export const recordFromHash = () => new URLSearchParams(location.hash.split("?")[1]).get("record")
/** Moves to a screen (and record): a real hash change, so back, reload and links work. */
export const go = (section: Section, record?: string | null) => { location.hash = section + (record ? `?record=${encodeURIComponent(record)}` : "") }

/** What the order means for the dealer at each status. */
export const statusLabels: Record<OrderStatus, string> = {
  Placed: "Needs response",
  Confirmed: "Awaiting customer payment",
  PaymentDone: "Ready to prepare",
  OutForDelivery: "Delivery today",
  Delivered: "Completed",
}

export const money = (value: number | null, currency = "INR") =>
  value === null ? "Price to confirm" : value.toLocaleString("en-IN", { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: 2 })
export const when = (value: string) => new Date(value).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })

export function Status({ order }: { order: OrderSummary }) {
  const label = statusLabels[order.status]
  const overdue = order.isOverdue && order.status !== "Delivered"
  return <span className={`status status-${label.toLowerCase().replaceAll(" ", "-")}${overdue ? " status-overdue" : ""}`}>{overdue ? "Overdue · " : ""}{label}</span>
}

export function Journey({ order }: { order: OrderSummary }) {
  const step = ["Placed", "Confirmed", "PaymentDone", "OutForDelivery", "Delivered"].indexOf(order.status)
  const stages = [
    { label: "Confirm", icon: "PackageCheck", done: step >= 1 },
    { label: "Payment", icon: "CreditCard", done: step >= 2 },
    { label: "Prepare", icon: "Truck", done: step >= 3 },
    { label: "Challan", icon: "FileUp", done: step >= 4 },
    { label: "Complete", icon: "BadgeCheck", done: step >= 4 },
  ]
  return <ol className="journey" aria-label="Order journey">{stages.map((stage, index) => <li key={stage.label} data-done={stage.done}><span><LocalIcon name={stage.icon} size={17} /></span><small>{stage.label}</small>{index < stages.length - 1 && <i />}</li>)}</ol>
}

/** The order's facts; customer details exist only once the order is paid. */
export function OrderFacts({ order }: { order: OrderDetail }) {
  const { summary } = order
  const quantity = summary.confirmedQuantity && summary.confirmedQuantity !== summary.quantity
    ? `${summary.confirmedQuantity} of ${summary.quantity} sheets` : `${summary.quantity} sheets`
  return <dl className="facts">
    <div><dt>Brand</dt><dd>{summary.brandName ?? "Not set"}</dd></div>
    <div><dt>Item</dt><dd>{summary.productName} ({summary.designCode})</dd></div>
    <div><dt>Finish</dt><dd>{order.finish ?? "Standard"}</dd></div>
    <div><dt>Quantity</dt><dd>{quantity}</dd></div>
    <div><dt>Total amount</dt><dd>{money(summary.total, summary.currency)}</dd></div>
    <div><dt>Delivery pincode</dt><dd>{order.deliveryPincode}</dd></div>
    {summary.deliveryDays !== null && <div><dt>Delivery estimate</dt><dd>{summary.deliveryDays} days</dd></div>}
    {summary.customerName && <>
      <div><dt>Customer</dt><dd>{summary.customerName}</dd></div>
      <div><dt>Mobile</dt><dd>{order.customerMobile ?? "Not provided"}</dd></div>
      <div className="fact-wide"><dt>Delivery address</dt><dd>{order.deliveryAddress ?? "Not provided"}</dd></div>
    </>}
  </dl>
}

export function OrderList({ rows, empty, onOpen }: { rows: OrderSummary[]; empty: string; onOpen: (id: string) => void }) {
  return rows.length
    ? <div className="order-list">{rows.map(order => <button type="button" key={order.id} className="order-row" onClick={() => onOpen(order.id)}>
        <span className="order-mark"><LocalIcon name={order.status === "Delivered" ? "BadgeCheck" : order.isPaid ? "Truck" : "ClipboardList"} size={20} /></span>
        <span className="order-copy"><strong>{order.code}</strong><small>{order.productName}</small><em>{order.brandName ?? ""} · {order.confirmedQuantity ?? order.quantity} sheets · {money(order.total, order.currency)}</em></span>
        <span className="order-meta"><Status order={order} /><LocalIcon name="ChevronRight" size={18} /></span>
      </button>)}</div>
    : <div className="empty"><LocalIcon name="Inbox" size={28} /><h3>Nothing here yet</h3><p>{empty}</p></div>
}

export function PageHead({ eyebrow, title, text, back, backLabel }: { eyebrow?: string; title: string; text: string; back: () => void; backLabel: string }) {
  return <header className="page-heading"><div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<ModuleTitle Icon={LocalIcon} onBack={back} label={backLabel}>{title}</ModuleTitle><p>{text}</p></div></header>
}

export function Panel({ eyebrow, title, action, children }: { eyebrow: string; title: string; action?: ReactNode; children: ReactNode }) {
  return <section className="panel list-panel"><div className="panel-head"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div>{action}</div>{children}</section>
}
