import { useAdminOrder, useAdminOrders, useClients, useOperationsMutation, type OrderRoute, type OrderStatus } from "@dekovino/api-client"
import { QueryState, isMoney, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useState, type ReactNode } from "react"
import { can } from "./permissions"
import { AccessRestricted, formatDate, Heading, InputError, ListPager, money, optional, Status, useHashPlace, useRun, words, type IconType } from "./shared"

const statuses: OrderStatus[] = ["Placed", "Confirmed", "PaymentDone", "OutForDelivery", "Delivered"]
const statusLabel = (status: OrderStatus) => (status === "PaymentDone" ? "Payment done" : words(status))
const routes: { value: OrderRoute | ""; label: string }[] = [{ value: "", label: "All" }, { value: "Dealer", label: "Dealer" }, { value: "Direct", label: "Direct" }]

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return <div className="split-info-row"><dt>{label}</dt><dd>{value || "—"}</dd></div>
}

/**
 * The order console on the API, laid out like the approved design: route tabs, a list card
 * (search, status, client and overdue filters, one row per order) and the selected order in a
 * detail card beside it, with its history and the quote and status actions. The API allows
 * forward moves only, and payment needs a quote. Follows SuperAdmin.Orders.*.
 */
export function OrderConsole({ Icon, area = "Admin" }: { Icon: IconType; area?: "Admin" | "Designer" }) {
  const api = useApi()
  const { user } = useSession()
  const canEdit = can(user, "Orders", "Edit")
  const { run, error, setError } = useRun()
  const [route, setRoute] = useState<OrderRoute | "">("")
  const [status, setStatus] = useState("")
  const [clientId, setClientId] = useState("")
  const [overdue, setOverdue] = useState(false)
  const place = useHashPlace("orders", () => setError(""))
  const clients = useClients(api.partners, { pageSize: 100 })
  const listPage = useListPage({ resetOn: [route, status, clientId, overdue] })
  const orders = useAdminOrders(api.operations, {
    ...(route ? { route } : {}), ...(status ? { status: status as OrderStatus } : {}), ...(clientId ? { clientId } : {}),
    ...(overdue ? { overdue } : {}), search: listPage.search, ...listPage.page,
  })
  const order = useAdminOrder(api.operations, place.record || undefined)
  const quote = useOperationsMutation(({ id, total }: { id: string; total: number }) => api.operations.setQuote(id, total))
  const move = useOperationsMutation(({ id, to, note }: { id: string; to: OrderStatus; note: string | null }) => api.operations.changeOrderStatus(id, to, note))

  if (!can(user, "Orders")) return <AccessRestricted />
  const detail = place.record ? order.data : undefined

  return <section className="shared-catalogue feedback-console">
    <Heading Icon={Icon} eyebrow={`${area} / Buy orders`} title="Order console" description="Track dealer and direct orders, quotes, payment and delivery."
      back={() => { if (place.record) place.go(); else location.hash = "overview" }} backLabel={place.record ? "Back to list" : "Back to dashboard"} />
    <div className="feedback-tabs" role="group" aria-label="Order route">{routes.map(item =>
      <button key={item.label} type="button" aria-pressed={route === item.value} onClick={() => { setRoute(item.value); setStatus(""); place.go() }}>{item.label}</button>)}</div>
    {error && <p role="alert" className="catalogue-error">{error}</p>}
    <div className="split-grid">
      <section className="split-card" aria-label="Orders">
        <header className="split-card-header">
          <h2>Orders</h2>
          <p>{orders.data ? `${orders.data.totalCount} ${orders.data.totalCount === 1 ? "order" : "orders"} · ` : ""}Select a row to view details</p>
        </header>
        <div className="split-filters" role="group" aria-label="Order filters">
          <label>Search orders<input {...listPage.searchProps} placeholder="Search by order, customer, product or design code" /></label>
          <label>Status<SelectControl Icon={Icon} value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{statuses.map(value => <option key={value} value={value}>{statusLabel(value)}</option>)}</SelectControl></label>
          <label>Client<SelectControl Icon={Icon} value={clientId} onChange={event => setClientId(event.target.value)}><option value="">All clients</option>{clients.data?.items.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}</SelectControl></label>
          <label className="feedback-check"><input type="checkbox" checked={overdue} onChange={event => setOverdue(event.target.checked)} /> Overdue only</label>
        </div>
        <QueryState query={orders} label="the orders">{page => <>
          {page.items.length ? <ul className="split-list">{page.items.map(row => <li key={row.id}>
            <button type="button" className="split-row" data-selected={place.record === row.id} aria-current={place.record === row.id ? "true" : undefined} onClick={() => place.go("", row.id)}>
              <span className="split-row-main"><strong>{row.code} · {row.productName}</strong>
                <small>{[row.route, row.client.name, row.dealer?.name, row.customerName, money(row.total, row.currency)].filter(Boolean).join(" · ")}</small></span>
              <span className="split-row-status"><Status value={statusLabel(row.status)} />{row.isOverdue && <small className="order-overdue">Overdue</small>}</span>
              <Icon name="ChevronRight" size={18} />
            </button></li>)}</ul>
            : <p className="split-empty">No orders match these filters.</p>}
          <ListPager list={listPage} total={page.totalCount} label="orders" busy={orders.isPlaceholderData} />
        </>}</QueryState>
      </section>

      {place.record ? <QueryState query={order} label="the order">{() => detail && <section className="split-card split-detail" aria-label={`Order ${detail.summary.code}`}>
          <header className="split-card-header split-detail-header">
            <div><h2>{detail.summary.productName}</h2><p>{detail.summary.code}</p></div>
            <button type="button" className="split-close" aria-label="Close detail" onClick={() => place.go()}><Icon name="X" size={18} /></button>
          </header>
          <div className="split-detail-body">
            <Status value={statusLabel(detail.summary.status)} />
            <hr />
            <dl className="split-info-list" aria-label="Order details">
              <InfoRow label="Route" value={detail.summary.route} />
              <InfoRow label="Waiting for" value={detail.summary.awaiting === "None" ? "Nobody" : detail.summary.awaiting} />
              <InfoRow label="Overdue" value={detail.summary.isOverdue ? "Yes" : "No"} />
              <InfoRow label="Client" value={detail.summary.client.name ?? "Unknown"} />
              <InfoRow label="Dealer" value={detail.summary.dealer?.name ?? "Direct order"} />
              <InfoRow label="Customer" value={`${detail.summary.customerName ?? "Unknown"}${detail.customerMobile ? ` · ${detail.customerMobile}` : ""}`} />
              <InfoRow label="Delivery address" value={`${detail.deliveryAddress ?? ""} ${detail.deliveryPincode}`.trim()} />
              <InfoRow label="Product" value={`${detail.summary.productName} (${detail.summary.designCode})${detail.finish ? ` · ${detail.finish}` : ""}`} />
              <InfoRow label="Quantity" value={String(detail.summary.confirmedQuantity ?? detail.summary.quantity)} />
              <InfoRow label="Total amount" value={money(detail.summary.total, detail.summary.currency)} />
              <InfoRow label="Delivery days" value={detail.summary.deliveryDays === null ? "Not confirmed" : String(detail.summary.deliveryDays)} />
              <InfoRow label="Placed" value={formatDate(detail.summary.placedAtUtc)} />
              <InfoRow label="Delivery challan" value={detail.challanUrl ? <a href={detail.challanUrl} target="_blank" rel="noreferrer">Open the challan</a> : "Not uploaded"} />
            </dl>
            <h3>History</h3>
            <ol className="order-history">{detail.history.map((step, index) => <li key={index}>
              <strong>{statusLabel(step.from)} → {statusLabel(step.to)}</strong> <small>{formatDate(step.atUtc)}{step.by ? ` · ${step.by}` : ""}</small>{step.note && <p>{step.note}</p>}
            </li>)}{!detail.history.length && <li>No changes yet.</li>}</ol>
          </div>
          {canEdit && detail.summary.status !== "Delivered" && <footer className="split-detail-footer">
            <form className="split-action" noValidate onSubmit={event => {
              event.preventDefault()
              const typed = String(new FormData(event.currentTarget).get("total") ?? "").trim()
              const total = Number(typed)
              void run(async () => { if (!isMoney(typed) || !(total > 0)) throw new InputError("Enter a quoted total more than 0, up to ₹10 crore, with at most 2 decimals."); return quote.mutateAsync({ id: detail.summary.id, total }) },
                () => `The quote for ${detail.summary.code} is saved.`)
            }}>
              <label>Quoted total (₹)<input name="total" inputMode="decimal" defaultValue={detail.summary.total ?? ""} /></label>
              <button type="submit" className="catalogue-button" disabled={quote.isPending}>Save quote</button>
            </form>
            <form className="split-action" noValidate onSubmit={event => {
              event.preventDefault()
              const form = new FormData(event.currentTarget)
              const to = String(form.get("to") ?? "") as OrderStatus
              void run(async () => { if (!to) throw new InputError("Choose the new status."); return move.mutateAsync({ id: detail.summary.id, to, note: optional(String(form.get("note") ?? "").trim()) }) },
                result => `${result.summary.code} is now ${statusLabel(result.summary.status).toLowerCase()}.`)
            }}>
              <label>Move to<SelectControl Icon={Icon} name="to" defaultValue=""><option value="">Choose the new status</option>
                {statuses.filter(value => statuses.indexOf(value) > statuses.indexOf(detail.summary.status)).map(value => <option key={value} value={value}>{statusLabel(value)}</option>)}
              </SelectControl></label>
              <label>Note (optional)<input name="note" maxLength={500} /></label>
              <button type="submit" className="catalogue-button" disabled={move.isPending}>Update status</button>
            </form>
          </footer>}
        </section>}</QueryState>
        : <section className="split-card split-detail split-placeholder" aria-label="Details">
            <header className="split-card-header"><h2>Details</h2><p>Choose a row to review its information and actions.</p></header>
            <div className="split-placeholder-body"><span className="split-placeholder-icon"><Icon name="MousePointerClick" size={18} /></span><strong>Select a row</strong><small>Its details will appear here.</small></div>
          </section>}
    </div>
  </section>
}
