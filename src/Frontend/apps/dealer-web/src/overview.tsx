import { useDealerOrders, useDealerProfile } from "@dekovino/api-client"
import { QueryState, useApi, useSession } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { Status, go, type Section } from "./ui"

/** What needs the dealer today: orders to answer, orders to deliver, and the brands it can sell. */
export function Overview() {
  const api = useApi()
  const { user } = useSession()
  const requests = useDealerOrders(api.dealer, "Requests")
  const fulfilment = useDealerOrders(api.dealer, "Fulfilment")
  const completed = useDealerOrders(api.dealer, "Completed")
  const profile = useDealerProfile(api.dealer)
  const first = (user?.fullName ?? profile.data?.name ?? "").split(/\s+/)[0]
  const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()))
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"
  const next = requests.data?.items[0]
  const counts: [string, number | undefined, string, Section][] = [
    ["Need response", requests.data?.totalCount, "ClipboardList", "requests"],
    ["To fulfil", fulfilment.data?.totalCount, "Truck", "fulfilment"],
    ["Completed", completed.data?.totalCount, "BadgeCheck", "completed"],
  ]

  return <>
    <header className="page-heading"><div><h1>{first ? `${greeting}, ${first}.` : `${greeting}.`}</h1><p>Confirm what you can supply, then keep paid orders moving.</p></div></header>
    <section className="priority"><div><p className="eyebrow">Buy order requests</p>
      <h2>{next ? "An order needs your response" : "Nothing is waiting for your response"}</h2>
      <p>{next ? `${next.code} · ${next.productName}${next.brandName ? ` · ${next.brandName}` : ""}` : "New orders for your active brands appear here."}</p>
      {next && <button className="button primary" onClick={() => go("requests", next.id)}>Open {next.code}<LocalIcon name="ArrowRight" size={17} /></button>}</div></section>
    <section className="metric-grid">{counts.map(([label, value, icon, section]) => <button key={label} onClick={() => go(section)}><LocalIcon name={icon} size={20} /><strong>{value ?? "–"}</strong><span>{label}</span></button>)}</section>
    <div className="dashboard-grid">
      <section className="panel"><QueryState query={profile} label="your brands">{dealer => <>
        <div className="panel-head"><div><h2>Ready for orders</h2></div><button className="text-button" onClick={() => go("access")}>Manage</button></div>
        <div className="brand-list">{dealer.brands.map(brand => { const active = dealer.activeBrandIds.includes(brand.id); return <div key={brand.id}><span>{brand.name.split(/\s+/).map(word => word[0]).join("").slice(0, 2).toUpperCase()}</span><p><strong>{brand.name}</strong><small>{brand.code}</small></p><Status warning={!active}>{active ? "Active" : "Activation needed"}</Status></div> })}</div>
      </>}</QueryState></section>
      <section className="panel"><div className="panel-head"><div><h2>Order handoffs</h2></div></div>
        <QueryState query={fulfilment} label="your orders">{page => page.items.length
          ? <div className="brand-list">{page.items.slice(0, 5).map(order => <div key={order.id}><span><LocalIcon name="Truck" size={18} /></span><p><strong>{order.code}</strong><small>Paid: customer delivery details released</small></p><button className="text-button" onClick={() => go("fulfilment", order.id)}>Open</button></div>)}</div>
          : <p className="muted">Paid orders to deliver appear here.</p>}</QueryState></section>
    </div>
  </>
}
