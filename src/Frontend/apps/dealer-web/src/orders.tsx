import { useDealerActions, useDealerOrder, useDealerOrders, type DealerOrderStage, type OrderStatus, type OrderSummary } from "@dekovino/api-client"
import { QueryState, fieldError, formError, isMoney, useApi, useNotify, useSession, useTransient } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { useState, type FormEvent } from "react"
import { Boundary, DetailShell, Empty, Facts, PageHead, RecordList, Status, go, money, when, type Section } from "./ui"

const copy: Record<DealerOrderStage, { section: Section; title: string; body: string; empty: string }> = {
  Requests: { section: "requests", title: "Buy order requests", body: "Review assigned orders and confirm available quantity and delivery days.", empty: "New buy order requests for your active brands will appear here." },
  Fulfilment: { section: "fulfilment", title: "Pending fulfilment", body: "Paid orders: customer delivery details are released. Deliver, then attach the signed challan.", empty: "Paid orders waiting for delivery will appear here." },
  Completed: { section: "completed", title: "Completed orders", body: "Orders that have been delivered.", empty: "Delivered orders will appear here." },
}
const steps: { label: string; icon: string; reached: (status: OrderStatus) => boolean }[] = [
  { label: "Confirm", icon: "PackageSearch", reached: status => status !== "Placed" },
  { label: "Payment", icon: "WalletCards", reached: status => status === "PaymentDone" || status === "OutForDelivery" || status === "Delivered" },
  { label: "Prepare", icon: "Boxes", reached: status => status === "OutForDelivery" || status === "Delivered" },
  { label: "Challan", icon: "FileCheck", reached: status => status === "Delivered" },
  { label: "Complete", icon: "BadgeCheck", reached: status => status === "Delivered" },
]
// Ordering:MaxDeliveryDays (30): checked here for a quick answer; the API checks again.
const MAX_DELIVERY_DAYS = 30
const label = (order: OrderSummary) => order.status === "Placed" ? (order.isOverdue ? "Overdue · Needs response" : "Needs response") : order.status === "Confirmed" ? "Awaiting payment" : order.status === "PaymentDone" ? "Paid · to fulfil" : order.status === "OutForDelivery" ? "Out for delivery" : "Delivered"

function OrderDetail({ id, stage }: { id: string; stage: DealerOrderStage }) {
  const api = useApi()
  const notify = useNotify()
  const { user } = useSession()
  const query = useDealerOrder(api.dealer, id)
  const actions = useDealerActions(api.dealer)
  const [error, setError] = useTransient("", 10000)
  const canEdit = !!user?.permissions.includes("Dealer.Orders.Edit")
  const section = copy[stage].section

  return <QueryState query={query} label="the order">{detail => {
    const order = detail.summary
    const busy = actions.confirm.isPending || actions.deliveryToday.isPending || actions.uploadChallan.isPending
    async function confirm(event: FormEvent<HTMLFormElement>) {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      const quantity = Number(form.get("quantity"))
      const deliveryDays = Number(form.get("days"))
      const total = order.isQuotePending ? Number(form.get("total")) : undefined
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > order.quantity) { setError(`Enter a whole quantity from 1 to ${order.quantity}.`); return }
      if (!Number.isInteger(deliveryDays) || deliveryDays < 1 || deliveryDays > MAX_DELIVERY_DAYS) { setError(`Enter a delivery estimate from 1 to ${MAX_DELIVERY_DAYS} days.`); return }
      if (total !== undefined && (!(total > 0) || !isMoney(String(form.get("total") ?? "")))) { setError("Enter the total price for the confirmed quantity, with at most 2 decimals."); return }
      setError("")
      try {
        await actions.confirm.mutateAsync({ id: order.id, quantity, deliveryDays, ...(total !== undefined ? { total } : {}) })
        notify.success(`${order.code} confirmed. The customer can pay now.`)
      } catch (caught) { setError(fieldError(caught, "deliveryDays") ?? fieldError(caught, "quantity") ?? fieldError(caught, "total") ?? formError(caught)) }
    }
    const deliverToday = () => void actions.deliveryToday.mutateAsync(order.id).then(() => notify.success(`${order.code} will be delivered today.`), caught => setError(formError(caught)))
    async function attachChallan(file: File | undefined) {
      if (!file) return
      setError("")
      try {
        const uploadKey = await api.files.upload("delivery-challan", file)
        await actions.uploadChallan.mutateAsync({ id: order.id, uploadKey })
        notify.success(`Challan attached. ${order.code} is delivered.`)
      } catch (caught) { setError(formError(caught)) }
    }

    return <DetailShell onBack={() => go(section)} title={copy[stage].title} id={order.code}>
      <div className="detail-title"><div><p className="eyebrow">{order.brandName ?? order.designCode}</p><h2>{order.productName}</h2></div><Status warning={order.status === "Placed"}>{label(order)}</Status></div>
      <ol className="journey" aria-label="Order progress">{steps.map(step => <li key={step.label} data-done={step.reached(order.status)}><span><LocalIcon name={step.icon} size={17} /></span><small>{step.label}</small></li>)}</ol>
      <Facts values={[
        ["Brand", order.brandName ?? "Not set"], ["Item", `${order.productName} · ${order.designCode}`], ["Finish", detail.finish ?? "Not set"],
        ["Requested quantity", `${order.quantity} sheets`], ["Total amount", money(order.total, order.currency)], ["Delivery pincode", detail.deliveryPincode],
        ...(order.confirmedQuantity ? [["Confirmed quantity", `${order.confirmedQuantity} sheets`] as [string, string], ["Delivery estimate", order.deliveryDays ? `${order.deliveryDays} days` : "Not set"] as [string, string]] : []),
        ...(order.isPaid ? [["Customer", order.customerName ?? "Not shared"] as [string, string], ["Mobile", detail.customerMobile ?? "Not shared"] as [string, string], ["Address", detail.deliveryAddress ?? "Not shared"] as [string, string]] : []),
        ["Placed", when(order.placedAtUtc)],
      ]} />
      {error && <p className="form-error" role="alert">{error}</p>}
      {canEdit && order.status === "Placed" && <form className="confirm-form" noValidate onSubmit={event => void confirm(event)}>
        <div><label htmlFor="quantity">Available quantity</label><input id="quantity" name="quantity" type="number" min="1" max={order.quantity} step="1" defaultValue={order.quantity} required /><small>Maximum requested: {order.quantity} sheets</small></div>
        <div><label htmlFor="days">Expected delivery days</label><input id="days" name="days" type="number" min="1" max={MAX_DELIVERY_DAYS} step="1" required /><small>Enter 1–{MAX_DELIVERY_DAYS} days</small></div>
        {order.isQuotePending && <div><label htmlFor="total">Total price (₹)</label><input id="total" name="total" type="number" min="1" step="0.01" required /><small>No price is quoted yet</small></div>}
        <button className="button primary" type="submit" disabled={busy} aria-busy={busy}>Confirm availability<LocalIcon name="Check" size={17} /></button>
      </form>}
      {order.status === "Confirmed" && <Boundary icon="WalletCards">Waiting for the customer to pay. Customer details are released after payment.</Boundary>}
      {canEdit && order.status === "PaymentDone" && <div className="action-row"><div><strong>Paid: ready to deliver</strong><p>Tell the customer it will be delivered today, or attach the signed challan once delivered.</p></div>
        <button className="button quiet" disabled={busy} aria-busy={busy} onClick={deliverToday}><LocalIcon name="Truck" size={17} />Order will be delivered today</button>
        <label className="button primary">Attach signed challan<input type="file" accept="image/*,application/pdf" hidden disabled={busy} onChange={event => void attachChallan(event.target.files?.[0])} /></label></div>}
      {canEdit && order.status === "OutForDelivery" && <div className="action-row"><div><strong>On its way</strong><p>Attach the signed delivery challan to complete the order.</p></div>
        <label className="button primary">Attach signed challan<input type="file" accept="image/*,application/pdf" hidden disabled={busy} onChange={event => void attachChallan(event.target.files?.[0])} /></label></div>}
      {order.status === "Delivered" && <Boundary icon="BadgeCheck">This order is complete.{detail.challanUrl ? " The signed challan is attached." : ""}</Boundary>}
    </DetailShell>
  }}</QueryState>
}

/** One stage of the dealer's orders: the list, and an order's detail with what the dealer does next. */
export function Orders({ stage, selected }: { stage: DealerOrderStage; selected: string | null }) {
  const api = useApi()
  const [search, setSearch] = useState("")
  const query = useDealerOrders(api.dealer, stage, search)
  if (selected) return <OrderDetail id={selected} stage={stage} />
  const text = copy[stage]

  return <><PageHead title={text.title} body={text.body} />
    <div className="enquiry-filters"><label>Search orders<input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by order ID or item" /></label></div>
    <section className="panel list-panel"><QueryState query={query} label={text.title.toLowerCase()}>{page => page.items.length
      ? <RecordList>{page.items.map(order => <button className="record-row" key={order.id} onClick={() => go(text.section, order.id)}><span className="record-icon"><LocalIcon name="ClipboardList" size={20} /></span><span className="record-copy"><strong>{order.code} · {order.productName}</strong><small>{order.brandName ?? order.designCode} · {order.quantity} sheets · {money(order.total, order.currency)}</small></span><Status warning={order.status === "Placed"}>{label(order)}</Status></button>)}</RecordList>
      : <Empty icon="ClipboardCheck" title={`No ${text.title.toLowerCase()}`} body={text.empty} />}</QueryState></section></>
}
