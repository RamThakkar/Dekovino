import { useDealerActions, useDealerOrder, useDealerOrders, type DealerOrderStage, type DealerProfile, type OrderDetail } from "@dekovino/api-client"
import { QueryState, fieldError, formError, useApi, useNotify, useSession } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { useState, type FormEvent } from "react"
import { Journey, OrderFacts, OrderList, PageHead, Panel, Status, go, money, when, type Section } from "./ui"

const MAX_DELIVERY_DAYS = 30
const CHALLAN_MAX_BYTES = 2 * 1024 * 1024
const CHALLAN_TYPES = ["application/pdf", "image/jpeg", "image/png"]

const stages: Record<"requests" | "fulfilment" | "completed", { stage: DealerOrderStage; eyebrow: string; title: string; text: string; list: string; empty: string }> = {
  requests: { stage: "Requests", eyebrow: "Orders / Availability", title: "Buy order requests", text: "Review assigned orders and confirm available quantity and delivery days.", list: "Assigned requests", empty: "New requests for your active brands will appear here." },
  fulfilment: { stage: "Fulfilment", eyebrow: "Orders / Fulfilment", title: "Pending fulfilment", text: "Customer details are visible only for paid orders released for delivery.", list: "Paid purchase orders", empty: "Paid orders released to your dealership will appear here." },
  completed: { stage: "Completed", eyebrow: "Orders / Archive", title: "Completed orders", text: "Review fulfilled orders and their delivery challans.", list: "Fulfilment history", empty: "Completed orders will remain available here." },
}

/** One of the three order lists (requests, fulfilment, completed) and an order's detail. */
export function OrdersScreen({ section, selected }: { section: keyof typeof stages; selected: string | null }) {
  const api = useApi()
  const copy = stages[section]
  const [query, setQuery] = useState("")
  const orders = useDealerOrders(api.dealer, copy.stage, query.trim())
  const overdue = (orders.data?.items ?? []).filter(order => order.isOverdue && order.status === "Placed").length
  return <>
    <PageHead eyebrow={copy.eyebrow} title={copy.title} text={copy.text} back={() => go(selected ? section : "overview")} backLabel={selected ? "Back to list" : "Back to dashboard"} />
    {selected ? <OrderDetailView id={selected} section={section} />
      : <Panel eyebrow={`${orders.data?.totalCount ?? 0} ${section === "completed" ? "orders" : section === "fulfilment" ? "ready" : "open"}`} title={copy.list}
          action={overdue > 0 ? <span className="alert-label"><LocalIcon name="TimerOff" size={16} />{overdue} over TAT</span> : undefined}>
          <label className="order-search">Search orders<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Order, product or design code" /></label>
          <QueryState query={orders} label="the orders">{page => <OrderList rows={page.items} empty={copy.empty} onOpen={id => go(section, id)} />}</QueryState>
        </Panel>}
  </>
}

function OrderDetailView({ id, section }: { id: string; section: Section }) {
  const api = useApi()
  const order = useDealerOrder(api.dealer, id)
  return <QueryState query={order} label="the order">{detail => <div className="detail-shell"><section className="detail-card">
    <div className="detail-title"><div><p className="eyebrow">Placed {when(detail.summary.placedAtUtc)}</p><h2>{detail.summary.code}</h2></div><Status order={detail.summary} /></div>
    <Journey order={detail.summary} />
    <OrderFacts order={detail} />
    <OrderAction order={detail} section={section} />
    {detail.history.length > 0 && <details className="order-history"><summary>History ({detail.history.length})</summary><ol>{detail.history.map((step, index) =>
      <li key={index}><strong>{step.note ?? `${step.from} → ${step.to}`}</strong><small>{when(step.atUtc)}{step.by ? ` · ${step.by}` : ""}</small></li>)}</ol></details>}
  </section></div>}</QueryState>
}

/** The one next step the dealer can take on this order. */
function OrderAction({ order, section }: { order: OrderDetail; section: Section }) {
  const api = useApi()
  const notify = useNotify()
  const { user } = useSession()
  const actions = useDealerActions(api.dealer)
  const [error, setError] = useState("")
  const canEdit = !!user?.permissions.includes("Dealer.Orders.Edit")
  const { summary } = order

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const quantity = Number(form.get("quantity"))
    const deliveryDays = Number(form.get("days"))
    const total = Number(form.get("total"))
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > summary.quantity) { setError(`Confirm a quantity from 1 to ${summary.quantity}.`); return }
    if (!Number.isInteger(deliveryDays) || deliveryDays < 1 || deliveryDays > MAX_DELIVERY_DAYS) { setError(`Enter 1–${MAX_DELIVERY_DAYS} delivery days.`); return }
    if (summary.isQuotePending && !(total > 0)) { setError("Enter the total: this order has no quoted price yet."); return }
    setError("")
    try {
      await actions.confirm.mutateAsync({ id: summary.id, quantity, deliveryDays, ...(summary.isQuotePending ? { total } : {}) })
      notify.success(`${summary.code} confirmed: ${quantity} sheets in ${deliveryDays} days. The customer is told to pay.`)
    } catch (caught) {
      setError(fieldError(caught, "deliveryDays") ?? fieldError(caught, "quantity") ?? formError(caught))
    }
  }

  async function deliverToday() {
    setError("")
    try {
      await actions.deliveryToday.mutateAsync(summary.id)
      notify.success(`${summary.code} is marked for delivery today.`)
    } catch (caught) { setError(formError(caught)) }
  }

  async function uploadChallan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = event.currentTarget.elements.namedItem("challan") as HTMLInputElement
    const file = input.files?.[0]
    if (!file) { setError("Choose the signed delivery challan."); return }
    if (!CHALLAN_TYPES.includes(file.type)) { setError("Upload the challan as a PDF, JPG or PNG."); return }
    if (file.size > CHALLAN_MAX_BYTES) { setError("The challan must be 2 MB or smaller."); return }
    setError("")
    try {
      const uploadKey = await api.files.upload("delivery-challan", file)
      await actions.uploadChallan.mutateAsync({ id: summary.id, uploadKey })
      notify.success(`${summary.code} is delivered. The challan is saved.`)
      go("completed", summary.id)
    } catch (caught) { setError(formError(caught)) }
  }

  const busy = actions.confirm.isPending || actions.deliveryToday.isPending || actions.uploadChallan.isPending
  const errorText = error && <p className="form-error" role="alert">{error}</p>

  if (summary.status === "Delivered") {
    return <div className="challan-record"><LocalIcon name="FileCheck2" size={24} /><div><strong>Delivery challan</strong><small>{order.challanUploadedAtUtc ? `Uploaded ${when(order.challanUploadedAtUtc)}` : "Uploaded"}</small></div>
      {order.challanUrl ? <a className="button button-quiet" href={order.challanUrl} target="_blank" rel="noreferrer">View challan</a> : null}</div>
  }
  if (!canEdit) return <div className="callout"><LocalIcon name="Eye" size={20} /><div><strong>View only</strong><p>Your account can see this order but not change it.</p></div></div>
  if (summary.status === "Placed") {
    return <form className="response-form" noValidate onSubmit={event => void confirm(event)}>
      <div><label htmlFor="available-quantity">Available quantity</label><input id="available-quantity" name="quantity" type="number" min="1" max={summary.quantity} defaultValue={summary.quantity} required /><small>Maximum requested: {summary.quantity} sheets</small></div>
      <div><label htmlFor="delivery-days">Expected delivery days</label><input id="delivery-days" name="days" type="number" min="1" max={MAX_DELIVERY_DAYS} defaultValue="3" required /><small>Enter 1–{MAX_DELIVERY_DAYS} days</small></div>
      {summary.isQuotePending && <div><label htmlFor="order-total">Total amount (₹)</label><input id="order-total" name="total" inputMode="decimal" required /><small>No price is set for this order yet.</small></div>}
      {errorText}
      <button className="button button-primary" type="submit" disabled={busy}><LocalIcon name="PackageCheck" size={18} />{busy ? "Saving…" : "Confirm availability"}</button>
    </form>
  }
  if (summary.status === "Confirmed") {
    return <div className="callout"><LocalIcon name="Clock3" size={20} /><div><strong>Waiting for customer payment</strong><p>You confirmed {summary.confirmedQuantity} sheets in {summary.deliveryDays} days for {money(summary.total, summary.currency)}. Customer contact details stay hidden until payment is verified.</p></div></div>
  }
  if (summary.status === "PaymentDone") {
    return <>{section === "fulfilment" && <div className="secure-note"><LocalIcon name="LockKeyholeOpen" size={19} /><p>Customer contact details were released after verified payment for fulfilment only.</p></div>}
      {errorText}
      <button className="button button-primary" type="button" disabled={busy} onClick={() => void deliverToday()}><LocalIcon name="Truck" size={18} />Order will be delivered today</button></>
  }
  return <form className="challan-form" noValidate onSubmit={event => void uploadChallan(event)}>
    <div><label htmlFor="challan">Upload delivery challan</label><input id="challan" name="challan" type="file" accept={CHALLAN_TYPES.join(",")} required /><small>PDF, JPG or PNG · maximum 2 MB</small></div>
    {errorText}
    <button className="button button-primary" type="submit" disabled={busy}><LocalIcon name="FileUp" size={18} />{busy ? "Uploading…" : "Upload and complete order"}</button>
  </form>
}

/** The brands the admin assigned, and which the dealer has switched on. */
export function BrandToggles({ profile }: { profile: DealerProfile }) {
  const api = useApi()
  const notify = useNotify()
  const actions = useDealerActions(api.dealer)
  const [error, setError] = useState("")
  async function toggle(brandId: string, name: string, active: boolean) {
    setError("")
    try {
      await actions.setBrandActive.mutateAsync({ brandId, active })
      notify.success(`${name} is ${active ? "active: its orders now reach you" : "switched off"}.`)
    } catch (caught) { setError(formError(caught)) }
  }
  return <>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="access-list">{profile.brands.map(brand => {
      const active = profile.activeBrandIds.includes(brand.id)
      return <div key={brand.id}><span className="brand-monogram">{brand.name.slice(0, 2).toUpperCase()}</span><p><strong>{brand.name}</strong><small>{brand.code} · Assigned by Admin</small></p>
        <button type="button" className={`toggle ${active ? "on" : ""}`} role="switch" aria-checked={active} aria-label={`${active ? "Deactivate" : "Activate"} ${brand.name}`}
          disabled={actions.setBrandActive.isPending} onClick={() => void toggle(brand.id, brand.name, !active)}><span /></button></div>
    })}</div>
  </>
}
