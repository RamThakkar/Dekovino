import { useClientActions, useClientOrder, useClientOrders, type OrderStatus, type OrderSummary } from "@dekovino/api-client"
import { QueryState, fieldError, formError, isMoney, useApi, useListPage, useNotify, useSession, useTransient } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { Pagination } from "@dekovino/portal-kit/Pagination"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useState, type FormEvent } from "react"
import { Boundary, DetailShell, Empty, Facts, PageHead, RecordList, Status, go, money, when, type Section } from "./ui"

const statusLabels: Record<OrderStatus, string> = { Placed: "Needs confirmation", Confirmed: "Awaiting payment", PaymentDone: "Payment confirmed", OutForDelivery: "Out for delivery", Delivered: "Delivered" }
const dealerLabels: Partial<Record<OrderStatus, string>> = { Placed: "Awaiting dealer", Confirmed: "Awaiting payment" }
const journey: { status: OrderStatus; icon: string }[] = [
  { status: "Placed", icon: "PackageSearch" }, { status: "Confirmed", icon: "WalletCards" }, { status: "PaymentDone", icon: "BadgeIndianRupee" },
  { status: "OutForDelivery", icon: "Truck" }, { status: "Delivered", icon: "PackageCheck" },
]
// Ordering:MaxDeliveryDays (30): checked here for a quick answer; the API checks again.
const MAX_DELIVERY_DAYS = 30

const label = (order: OrderSummary) => order.route === "Dealer" ? (order.isOverdue ? "Overdue" : dealerLabels[order.status] ?? statusLabels[order.status]) : statusLabels[order.status]
const warn = (order: OrderSummary) => order.isOverdue || order.awaiting === "Client" || (order.route === "Dealer" && order.awaiting === "Dealer")

function OrderDetail({ id, section }: { id: string; section: Section }) {
  const api = useApi()
  const notify = useNotify()
  const { user } = useSession()
  const query = useClientOrder(api.client, id)
  const actions = useClientActions(api.client)
  const [error, setError] = useTransient("", 10000)
  const canEdit = !!user?.permissions.includes("Client.Orders.Edit")

  return <QueryState query={query} label="the order">{detail => {
    const order = detail.summary
    const index = journey.findIndex(step => step.status === order.status)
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
        await actions.confirmDirectOrder.mutateAsync({ id: order.id, quantity, deliveryDays, ...(total !== undefined ? { total } : {}) })
        notify.success(`${order.code} confirmed. The customer can pay now.`)
      } catch (caught) { setError(fieldError(caught, "deliveryDays") ?? fieldError(caught, "quantity") ?? fieldError(caught, "total") ?? formError(caught)) }
    }
    const fulfil = (status: OrderStatus, done: string) => void actions.fulfilDirectOrder.mutateAsync({ id: order.id, status }).then(() => notify.success(done), () => undefined)
    const busy = actions.confirmDirectOrder.isPending || actions.fulfilDirectOrder.isPending || actions.remindOrderDealer.isPending

    return <DetailShell onBack={() => go(section)} title={order.productName} id={order.code}>
      <div className="detail-title"><div><p className="eyebrow">{order.brandName ?? order.designCode}</p><h2>{order.route === "Dealer" ? "Dealer order" : "Direct order"}</h2></div><Status warning={warn(order)}>{label(order)}</Status></div>
      {order.route === "Direct" && <ol className="journey" aria-label="Direct order journey">{journey.map((step, stepIndex) => <li key={step.status} data-done={stepIndex <= index}><span><LocalIcon name={step.icon} size={17} /></span><small>{statusLabels[step.status]}</small></li>)}</ol>}
      <Facts values={[
        ...(order.route === "Dealer" ? [["Dealer", order.dealer?.name ?? "Not assigned"] as [string, string]] : []),
        ["Customer", order.customerName ?? "Not shared yet"], ["Requested", `${order.quantity} sheets`],
        ["Confirmed", order.confirmedQuantity ? `${order.confirmedQuantity} sheets` : "Not yet"], ["Delivery estimate", order.deliveryDays ? `${order.deliveryDays} days` : "Not yet"],
        ["Total", money(order.total, order.currency)], ["Placed", when(order.placedAtUtc)], ["Delivery pincode", detail.deliveryPincode], ["Address", detail.deliveryAddress ?? "Shared after payment"],
      ]} />
      {order.route === "Dealer" && <>
        <Boundary icon="Clock3">The dealer confirms quantity and fulfils dealer orders. You can follow up when it waits for the dealer.</Boundary>
        {order.awaiting === "Dealer" && <div className="action-row"><div><strong>Follow up with the dealer</strong><p>{order.lastReminderAtUtc ? `Last reminder: ${when(order.lastReminderAtUtc)}` : "No reminder sent yet."}</p></div><button className="button primary" disabled={!canEdit || busy} onClick={() => void actions.remindOrderDealer.mutateAsync(order.id).then(() => notify.success(`${order.dealer?.name ?? "The dealer"} was reminded about ${order.code}.`), () => undefined)}><LocalIcon name="BellRing" size={17} />Send reminder</button></div>}
      </>}
      {order.route === "Direct" && canEdit && <>
        {order.status === "Placed" && <form className="confirm-form" noValidate onSubmit={event => void confirm(event)}>
          <div><label htmlFor="quantity">Available quantity</label><input id="quantity" name="quantity" type="number" min="1" max={order.quantity} step="1" required /><small>Up to {order.quantity} requested sheets</small></div>
          <div><label htmlFor="days">Delivery estimate (days)</label><input id="days" name="days" type="number" min="1" max={MAX_DELIVERY_DAYS} step="1" required /><small>1–{MAX_DELIVERY_DAYS} days</small></div>
          {order.isQuotePending && <div><label htmlFor="total">Total price (₹)</label><input id="total" name="total" type="number" min="1" step="0.01" required /><small>No price is quoted yet</small></div>}
          <button className="button primary" type="submit" disabled={busy} aria-busy={busy}>Confirm terms<LocalIcon name="Check" size={17} /></button>
        </form>}
        {error && <p className="form-error" role="alert">{error}</p>}
        {order.status === "Confirmed" && <Boundary icon="WalletCards">Waiting for the customer to pay. Fulfilment unlocks once the payment is recorded.</Boundary>}
        {order.status === "PaymentDone" && <div className="action-row"><div><strong>Paid: ready to deliver</strong><p>Mark it out for delivery when it leaves your company.</p></div><button className="button primary" disabled={busy} aria-busy={busy} onClick={() => fulfil("OutForDelivery", `${order.code} is out for delivery.`)}><LocalIcon name="Truck" size={17} />Mark out for delivery</button></div>}
        {order.status === "OutForDelivery" && <div className="action-row"><div><strong>On its way</strong><p>Mark it delivered when the customer has it.</p></div><button className="button primary" disabled={busy} aria-busy={busy} onClick={() => fulfil("Delivered", `${order.code} is delivered.`)}><LocalIcon name="PackageCheck" size={17} />Mark delivered</button></div>}
        {order.status === "Delivered" && <Boundary icon="BadgeCheck">This order is complete.</Boundary>}
      </>}
    </DetailShell>
  }}</QueryState>
}

/** Dealer orders (watch and remind) or direct orders (confirm, then fulfil after payment). */
export function Orders({ route, selected }: { route: "Dealer" | "Direct"; selected: string | null }) {
  const api = useApi()
  const section: Section = route === "Dealer" ? "dealer-orders" : "direct-orders"
  const [show, setShow] = useState("")
  const list = useListPage({ resetOn: [route, show] })
  const query = useClientOrders(api.client, { route, ...(show === "overdue" ? { overdue: true } : show ? { status: show as OrderStatus } : {}), ...list.page })
  if (selected) return <OrderDetail id={selected} section={section} />
  const copy = route === "Dealer"
    ? { eyebrow: "Dealer fulfilment watch", title: "Dealer orders", body: "Orders your dealers fulfil. Follow up when one waits for the dealer.", icon: "ClipboardList" }
    : { eyebrow: "Company fulfilment", title: "Direct orders", body: "Confirm the available terms, then deliver once the customer has paid.", icon: "PackageCheck" }

  return <><PageHead eyebrow={copy.eyebrow} title={copy.title} body={copy.body} />
    <div className="enquiry-filters"><label>Show<SelectControl Icon={LocalIcon} aria-label="Show orders" value={show} onChange={event => setShow(event.target.value)}><option value="">All orders</option><option value="overdue">Overdue (running late)</option>{(Object.keys(statusLabels) as OrderStatus[]).map(key => <option key={key} value={key}>{route === "Dealer" ? dealerLabels[key] ?? statusLabels[key] : statusLabels[key]}</option>)}</SelectControl></label></div>
    <section className="panel list-panel"><QueryState query={query} label={copy.title.toLowerCase()}>{page => page.items.length
      ? <><RecordList>{page.items.map(order => <button className="record-row" key={order.id} onClick={() => go(section, order.id)}><span className="record-icon"><LocalIcon name={copy.icon} size={20} /></span><span className="record-copy"><strong>{order.code} · {order.productName}</strong><small>{route === "Dealer" ? order.dealer?.name ?? "No dealer" : order.customerName ?? "Customer"} · {order.quantity} sheets</small><em>{money(order.total, order.currency)} · {when(order.placedAtUtc)}</em></span><span className="record-meta"><Status warning={warn(order)}>{label(order)}</Status><LocalIcon name="ChevronRight" size={18} /></span></button>)}</RecordList>
        <Pagination label="orders" pageNumber={list.pageNumber} pageSize={list.pageSize} totalCount={page.totalCount} onPage={list.setPage} onPageSize={list.setPageSize} busy={query.isPlaceholderData} /></>
      : <Empty icon="ClipboardCheck" title={`No ${copy.title.toLowerCase()}`} body="New orders for your brands will appear here." />}</QueryState></section></>
}
