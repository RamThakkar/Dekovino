import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import { useMemo, useState } from "react"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import type { Row } from "./data"

type Props = {
  orders: Row[]
  packages: Row[]
  onOpenOrder: (id: string) => void
  onOpenOrders: () => void
  onOpenPackages: () => void
}

const services = [
  { icon: "CreditCard", title: "Payment gateway", detail: "Connect a provider to collect and verify payments." },
  { icon: "ClipboardList", title: "Purchase orders", detail: "Add purchase order references to the billing workflow." },
  { icon: "FileText", title: "Invoices & email", detail: "Generate invoices and deliver them to customers." },
]

function formatDate(value: string) {
  if (!value) return "Date unavailable"
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.valueOf()) ? value : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(date)
}

export function PaymentsPage({ orders, packages, onOpenOrder, onOpenOrders, onOpenPackages }: Props) {
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState("all")
  const awaitingQuote = orders.filter(order => !order.total || /pending/i.test(order.total)).length
  const queue = useMemo(() => orders.filter(order => {
    const matchesQuery = !query || [order.id, order.customer, order.client, order.design].some(value => value?.toLowerCase().includes(query.toLowerCase()))
    const matchesFilter = filter === "all" || (filter === "quote" ? !order.total || /pending/i.test(order.total) : order.payment && order.payment !== "Not started")
    return matchesQuery && matchesFilter
  }), [orders, query, filter])

  return <div className="billing-page">
    <div className="section-heading billing-heading"><div><p className="eyebrow">Commercial operations</p><ModuleTitle Icon={LocalIcon} onBack={() => { location.hash = "overview" }}>Payments & subscriptions</ModuleTitle><p>Review orders before payment, check package prices, and see which billing services still need a connection.</p></div><Button variant="outline" onClick={onOpenOrders}><LocalIcon name="ShoppingBag" size={18} data-icon="inline-start" />Open buy orders</Button></div>

    <section className="billing-readiness" aria-labelledby="billing-readiness-title">
      <div className="billing-readiness-mark"><LocalIcon name="WalletCards" size={24} /></div>
      <div><div className="billing-readiness-top"><h2 id="billing-readiness-title">Billing setup</h2><span>Connection required</span></div><p>Orders and package prices are available to review. Payment collection, purchase order capture, and invoicing are waiting for service integration.</p></div>
    </section>

    <div className="billing-summary" aria-label="Billing overview">
      <div><span>Orders in console</span><strong>{orders.length.toString().padStart(2, "0")}</strong><small>Available for billing review</small></div>
      <div><span>Quotes pending</span><strong>{awaitingQuote.toString().padStart(2, "0")}</strong><small>Amount not confirmed yet</small></div>
      <div><span>Package prices</span><strong>{packages.length.toString().padStart(2, "0")}</strong><small>Configured under Platform</small></div>
    </div>

    <div className="billing-main-grid">
      <section className="billing-panel billing-order-panel" aria-labelledby="billing-orders-title">
        <div className="billing-panel-head"><div><h2 id="billing-orders-title">Order billing queue</h2><p>Open an order to review its quote, route, and payment status.</p></div><Badge variant="outline">{orders.length} orders</Badge></div>
        <div className="billing-filters"><label><span>Search orders</span><Input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Order ID, customer or product" /></label><label><span>Show</span><NativeSelect value={filter} onChange={event => setFilter(event.target.value)}><NativeSelectOption value="all">All orders</NativeSelectOption><NativeSelectOption value="quote">Quotes pending</NativeSelectOption><NativeSelectOption value="payment">Payment activity</NativeSelectOption></NativeSelect></label></div>
        {queue.length ? <div className="billing-table-wrap"><table className="billing-table"><thead><tr><th scope="col">Order</th><th scope="col">Amount</th><th scope="col">Payment</th><th scope="col" aria-label="Open order" /></tr></thead><tbody>{queue.map(order => <tr key={order.id}><td><strong>{order.id}</strong><span>{order.customer || "Customer unavailable"} · {order.design || order.name}</span><small>{formatDate(order.placed)} · {order.route || "Route pending"}</small></td><td>{order.total || "Quote pending"}</td><td><Badge variant="outline">{order.payment || "Not started"}</Badge></td><td><Button variant="ghost" size="sm" aria-label={`Open order ${order.id}`} onClick={() => onOpenOrder(order.id)}><LocalIcon name="ArrowUpRight" size={17} /></Button></td></tr>)}</tbody></table></div> : <div className="billing-empty"><LocalIcon name="SearchX" size={22} /><strong>No matching orders</strong><p>Try another order ID or choose a different status.</p><Button variant="link" onClick={() => { setQuery(""); setFilter("all") }}>Clear filters</Button></div>}
      </section>

      <section className="billing-panel billing-services" aria-labelledby="billing-services-title"><div className="billing-panel-head"><div><h2 id="billing-services-title">Billing services</h2><p>What this workspace will support when connected.</p></div></div><div className="billing-service-list">{services.map(service => <div key={service.title}><span className="billing-service-icon"><LocalIcon name={service.icon} size={19} /></span><div><strong>{service.title}</strong><p>{service.detail}</p></div><Badge variant="outline">Pending</Badge></div>)}</div><p className="billing-service-note"><LocalIcon name="Info" size={17} />No payment is collected and no invoice or email is sent from this preview.</p></section>
    </div>

    <div className="billing-bottom-grid"><section className="billing-panel" aria-labelledby="billing-packages-title"><div className="billing-panel-head"><div><h2 id="billing-packages-title">Custom design packages</h2><p>Prices and validity set in Platform management.</p></div><Button variant="link" onClick={onOpenPackages}>Manage prices <LocalIcon name="ArrowRight" size={16} data-icon="inline-end" /></Button></div><div className="billing-package-list">{packages.map(plan => <div key={plan.id}><span className="billing-package-symbol"><LocalIcon name="Layers3" size={19} /></span><div><strong>{plan.name}</strong><small>{plan.days ? `${plan.days} days validity` : "Validity not set"}</small></div><span className="billing-package-price">{plan.price ? `₹${Number(plan.price).toLocaleString("en-IN")}` : "Price pending"}</span></div>)}{!packages.length && <p className="billing-no-packages">No packages have been configured. Add a price and validity period in Platform management.</p>}</div></section><section className="billing-panel billing-subscriptions" aria-labelledby="billing-subscriptions-title"><div className="billing-panel-head"><div><h2 id="billing-subscriptions-title">Subscriptions</h2><p>Sample plan purchases and renewal dates for this prototype.</p></div></div><div className="billing-table-wrap"><table className="billing-table"><thead><tr><th>Subscription</th><th>Plan</th><th>Renewal</th><th>Status</th></tr></thead><tbody>{[{id:"SUB-DEMO-001",customer:"Sample Customer",plan:packages[0]?.name || "Room visualization",renewal:"2026-12-26",status:"Active"},{id:"SUB-DEMO-002",customer:"Ananya Rao",plan:packages[1]?.name || "Professional custom design",renewal:"2026-11-20",status:"Expired"}].map(item=><tr key={item.id}><td><strong>{item.id}</strong><span>{item.customer}</span></td><td>{item.plan}</td><td>{formatDate(item.renewal)}</td><td><Badge variant="outline">{item.status}</Badge></td></tr>)}</tbody></table></div><p className="billing-service-note">Illustrative subscription records for the prototype. No payment was collected.</p></section></div>
  </div>
}
