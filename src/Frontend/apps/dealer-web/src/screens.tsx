import { useAcknowledgeNotification, useDealerOrders, useMyNotifications, useOverview, type DealerProfile } from "@dekovino/api-client"
import { QueryState, useApi } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { ProofViewer } from "@dekovino/portal-kit/ProofViewer"
import { BrandToggles } from "./orders"
import { PageHead, go, when } from "./ui"

const metric = (metrics: { key: string; value: number }[] | undefined, key: string) => metrics?.find(item => item.key === key)?.value ?? 0

export function Overview({ profile }: { profile: DealerProfile }) {
  const api = useApi()
  const overview = useOverview(api.overview, "dealer")
  const requests = useDealerOrders(api.dealer, "Requests")
  const fulfilment = useDealerOrders(api.dealer, "Fulfilment")
  const metrics = overview.data?.metrics
  const overdue = (requests.data?.items ?? []).filter(order => order.isOverdue && order.status === "Placed")
  const next = overdue[0] ?? fulfilment.data?.items[0] ?? requests.data?.items.find(order => order.status === "Placed")
  const hour = Number(new Date().toLocaleString("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }))
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"
  return <>
    <header className="page-heading"><div><p className="eyebrow">Dealer workspace</p><h1>{greeting}, {profile.name}.</h1><p>Confirm what you can supply, then keep paid orders moving.</p></div></header>
    <section className="priority-card"><div><p className="eyebrow">Next action</p>{next
      ? <><h2>{next.isPaid ? "A paid order is ready to prepare" : next.isOverdue ? "An order needs your response" : "A new order needs your response"}</h2><p>{next.code} · {next.productName} · {next.brandName ?? ""}</p>
          <button type="button" className="button button-primary" onClick={() => go(next.isPaid ? "fulfilment" : "requests", next.id)}>Open {next.code}<LocalIcon name="ArrowRight" size={17} /></button></>
      : <><h2>You are caught up</h2><p>New assigned orders will appear here.</p></>}</div>
      <div className="priority-count"><strong>{String(metric(metrics, "dealer-overdue-responses")).padStart(2, "0")}</strong><span>overdue<br />responses</span></div></section>
    <section className="metric-strip" aria-label="Order counts">
      <button type="button" onClick={() => go("requests")}><LocalIcon name="ClipboardList" size={20} /><span><strong>{metric(metrics, "dealer-need-response")}</strong><small>Need response</small></span></button>
      <button type="button" onClick={() => go("fulfilment")}><LocalIcon name="Truck" size={20} /><span><strong>{metric(metrics, "dealer-to-fulfil")}</strong><small>To fulfil</small></span></button>
      <button type="button" onClick={() => go("completed")}><LocalIcon name="BadgeCheck" size={20} /><span><strong>{metric(metrics, "dealer-completed")}</strong><small>Completed</small></span></button>
    </section>
    <div className="dashboard-grid"><section className="panel"><div className="panel-head"><div><p className="eyebrow">Assigned brands</p><h2>Ready for orders</h2></div><button type="button" className="text-button" onClick={() => go("access")}>Manage</button></div>
      <div className="brand-stack">{profile.brands.map(brand => {
        const active = profile.activeBrandIds.includes(brand.id)
        return <div key={brand.id}><span className="brand-monogram">{brand.name.slice(0, 2).toUpperCase()}</span><span><strong>{brand.name}</strong><small>{brand.code}</small></span><span className={`brand-state ${active ? "active" : ""}`}>{active ? "Active" : "Activation needed"}</span></div>
      })}</div></section>
      <section className="panel"><div className="panel-head"><div><p className="eyebrow">Service area</p><h2>Delivery pincodes</h2></div></div><p className="pincode-list">{profile.servicePincodes.join(", ") || "None assigned yet"}</p></section>
    </div>
  </>
}

export function Notifications({ back }: { back: () => void }) {
  const api = useApi()
  const notices = useMyNotifications(api.myNotifications, { pageSize: 50 })
  const acknowledge = useAcknowledgeNotification(api.myNotifications)
  return <>
    <PageHead title="Notifications" text="Order alerts and fulfilment handoffs that need your attention." back={back} backLabel="Back to previous page" />
    <section className="panel list-panel"><QueryState query={notices} label="the notifications">{page => <div className="notice-list">
      {!page.items.length && <div className="empty-state"><LocalIcon name="Bell" size={24} /><h2>You’re all caught up</h2><p>Order alerts will appear here when they need your attention.</p></div>}
      {page.items.map(notice => <button type="button" key={notice.id} data-unread={!notice.acknowledgedAtUtc} onClick={() => {
        if (!notice.acknowledgedAtUtc) acknowledge.mutate(notice.id)
        if (notice.relatedType === "order" && notice.relatedId) go("requests", notice.relatedId)
      }}><span><LocalIcon name={notice.acknowledgedAtUtc ? "BellDot" : "Bell"} size={20} /></span><p><strong>{notice.text}</strong><small>{notice.kindLabel} · {when(notice.createdAtUtc)}{notice.acknowledgedAtUtc ? "" : " · New"}</small></p><LocalIcon name="ArrowRight" size={17} /></button>)}
    </div>}</QueryState></section>
  </>
}

export function Access({ profile }: { profile: DealerProfile }) {
  const active = profile.activeBrandIds.length
  return <>
    <PageHead eyebrow="Account / Restricted access" title="Access & brands" text="Your mobile login can open only the brands and orders assigned to this dealership." back={() => go("overview")} backLabel="Back to dashboard" />
    <section className="setup-rail">
      <div data-done="true"><span>1</span><p><strong>Dealer sign-in</strong><small>{profile.mobile}{profile.accessValidTill ? ` · access until ${profile.accessValidTill}` : ""}</small></p><LocalIcon name="Check" size={18} /></div>
      <div data-done="true"><span>2</span><p><strong>Password</strong><small>Set at your first sign-in</small></p><LocalIcon name="Check" size={18} /></div>
      <div data-done={active > 0}><span>3</span><p><strong>Activate assigned brands</strong><small>{active} of {profile.brands.length} active</small></p><LocalIcon name={active > 0 ? "Check" : "Minus"} size={18} /></div>
    </section>
    <section className="panel"><div className="panel-head"><div><p className="eyebrow">Assigned scope</p><h2>Brand activation</h2></div></div><BrandToggles profile={profile} /></section>
    <section className="panel"><div className="panel-head"><div><p className="eyebrow">{profile.code}</p><h2>Dealer details</h2></div></div>
      <dl className="facts"><div><dt>Dealer</dt><dd>{profile.name}</dd></div><div><dt>Mobile</dt><dd>{profile.mobile}</dd></div><div><dt>Email</dt><dd>{profile.email ?? "Not provided"}</dd></div>
        <div><dt>GST</dt><dd>{profile.gst ?? "Not provided"}</dd></div><div className="fact-wide"><dt>Shop address</dt><dd>{profile.address ?? "Not provided"}</dd></div></dl>
      {profile.idProofUrl && <ProofViewer src={profile.idProofUrl} name={profile.name} Icon={LocalIcon} fileName={`${profile.code}-id-proof`} />}
    </section>
  </>
}

/** Shown until the dealer switches on at least one brand: only active brands' orders arrive. */
export function ActivateBrands({ profile }: { profile: DealerProfile }) {
  return <section className="gate-card activation-gate">
    <p className="eyebrow">Assigned access · Brand activation</p>
    <h1>Activate your brands.</h1>
    <p className="gate-intro">Choose the assigned brands {profile.name} will fulfil. Only orders for active brands appear in the workspace.</p>
    {profile.brands.length ? <BrandToggles profile={profile} /> : <p>No brand is assigned to your dealership yet. Ask the platform admin to assign one.</p>}
  </section>
}
