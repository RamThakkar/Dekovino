import { useClientBrands, useClientProfile, useOverview, type AttentionItem } from "@dekovino/api-client"
import { QueryState, useApi, useSession } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { Boundary, Status, day, go, type Section } from "./ui"

// Where each count from the API (Overview:Client:Metrics) leads; an unknown key still shows.
const metricLinks: Record<string, { icon: string; section: Section }> = {
  "dealers-pending-activation": { icon: "Store", section: "dealers" },
  "enquiries-awaiting-reply": { icon: "MessagesSquare", section: "enquiries" },
  "dealer-orders-overdue": { icon: "Clock3", section: "dealer-orders" },
  "direct-orders-to-confirm": { icon: "PackageCheck", section: "direct-orders" },
}

// The tiles carry the names used in the approved design.
const metricLabels: Record<string, string> = {
  "dealers-pending-activation": "Dealer activations",
  "enquiries-awaiting-reply": "Open enquiries",
  "dealer-orders-overdue": "Overdue orders",
}

function greeting() {
  const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date())) % 24
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"
}

function openAttention(item: AttentionItem) {
  if (item.kind === "enquiry") go("enquiries", item.id)
  // The order page shows the right actions for its route (dealer or direct).
  else if (item.kind === "order") go("dealer-orders", item.id)
}

/** The company's operations overview: live counts, the next action and the assigned brands. */
export function Overview() {
  const api = useApi()
  const { user } = useSession()
  const overview = useOverview(api.overview, "client")
  const profile = useClientProfile(api.client)
  const brands = useClientBrands(api.client, { pageSize: 50 })
  const first = (user?.fullName || "").split(" ")[0]
  const today = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(new Date())

  return <>
    <header className="page-heading"><div><p className="eyebrow">{today}</p><h1>{first ? `${greeting()}, ${first}.` : `${greeting()}.`}</h1><p>Keep assigned brand conversations and fulfilment moving.</p></div></header>
    <QueryState query={overview} label="the overview">{data => {
      const open = data.metrics.reduce((sum, metric) => sum + metric.value, 0)
      const next = data.attention[0]
      return <>
        <section className="priority"><div><p className="eyebrow">Company action queue</p><h2>{open ? `${open} ${open === 1 ? "record needs" : "records need"} a representative` : "Your company queue is clear"}</h2><p>{next ? `${next.code}: ${next.reason}.` : "New assigned work will appear here."}</p>{next && <button className="button inverse" onClick={() => openAttention(next)}>Open {next.code}<LocalIcon name="ArrowRight" size={17} /></button>}</div><div className="queue-number"><strong>{String(open).padStart(2, "0")}</strong><span>open<br />actions</span></div></section>
        <section className="metric-grid">{data.metrics.map(metric => { const link = metricLinks[metric.key]; return <button key={metric.key} data-metric={metric.key} disabled={!link} onClick={() => link && go(link.section)}><LocalIcon name={link?.icon ?? "LayoutDashboard"} size={20} /><strong>{metric.value}</strong><span>{metricLabels[metric.key] ?? metric.label}</span></button> })}</section>
      </>
    }}</QueryState>
    <div className="dashboard-grid">
      <section className="panel"><QueryState query={brands} label="your brands">{page => <>
        <div className="panel-head"><div><p className="eyebrow">Assigned portfolio</p><h2>Brand scope</h2></div><Status>{page.totalCount} assigned {page.totalCount === 1 ? "brand" : "brands"}</Status></div>
        <div className="brand-list">{page.items.map(brand => <div key={brand.id}><span>{brand.name.split(/\s+/).map(word => word[0]).join("").slice(0, 2).toUpperCase()}</span><p><strong>{brand.name}</strong><small>{brand.productCount} products · {brand.status === "Active" ? "Active" : brand.status === "Expired" ? "Access expired" : brand.status === "Revoked" ? "Access revoked" : "Pending activation"} · valid till {day(brand.accessValidTill)}</small></p></div>)}</div>
      </>}</QueryState></section>
      <section className="panel"><QueryState query={profile} label="your company">{company => <>
        <div className="panel-head"><div><p className="eyebrow">Company</p><h2>{company.name}</h2></div><Status warning={company.isAccessExpired}>{company.isAccessExpired ? "Access expired" : "Access active"}</Status></div>
        <Boundary icon="CalendarClock">Onboarded {day(company.onboardedOn)} · access valid till {day(company.accessValidTill, "no end date")} · {company.dealerCount} {company.dealerCount === 1 ? "dealer" : "dealers"}. To change these details, send a request to the platform administrator from the account menu.</Boundary>
      </>}</QueryState></section>
    </div>
  </>
}
