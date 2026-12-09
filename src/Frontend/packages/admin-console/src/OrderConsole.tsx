import { useAdminOrder, useAdminOrders, useClients, useOperationsMutation, type OrderRoute, type OrderStatus, type OrderSummary } from "@dekovino/api-client"
import { QueryState, isMoney, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { FeedbackTable } from "@dekovino/portal-kit/FeedbackTable"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useState } from "react"
import { can } from "./permissions"
import { AccessRestricted, Facts, Filters, formatDate, Heading, InputError, ListPager, money, optional, Status, useHashPlace, useRun, words, type IconType } from "./shared"

const statuses: OrderStatus[] = ["Placed", "Confirmed", "PaymentDone", "OutForDelivery", "Delivered"]
const statusLabel = (status: OrderStatus) => (status === "PaymentDone" ? "Payment done" : words(status))

/**
 * The order console on the API: dealer and direct orders, filtered by route, status, client
 * and overdue; an order's history; set the quoted total and move the order forward (the API
 * allows forward moves only, and payment needs a quote). Follows SuperAdmin.Orders.*.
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
      back={() => { if (place.record) place.go(); else location.hash = "overview" }} backLabel={place.record ? "Back to orders" : "Back to dashboard"} />
    {error && <p role="alert" className="catalogue-error">{error}</p>}
    {place.record ? <QueryState query={order} label="the order">{() => detail && <article className="feedback-panel">
        <h2>{detail.summary.code} · {detail.summary.productName}</h2>
        <Facts label="Order details" facts={[
          ["Route", detail.summary.route], ["Status", <Status key="s" value={statusLabel(detail.summary.status)} />],
          ["Waiting for", detail.summary.awaiting === "None" ? "Nobody" : detail.summary.awaiting], ["Overdue", detail.summary.isOverdue ? "Yes" : "No"],
          ["Client", detail.summary.client.name ?? "Unknown"], ["Dealer", detail.summary.dealer?.name ?? "Direct order"],
          ["Customer", `${detail.summary.customerName ?? "Unknown"}${detail.customerMobile ? ` · ${detail.customerMobile}` : ""}`],
          ["Delivery", `${detail.deliveryAddress ?? ""} ${detail.deliveryPincode}`.trim()],
          ["Product", `${detail.summary.productName} (${detail.summary.designCode})${detail.finish ? ` · ${detail.finish}` : ""}`],
          ["Quantity", String(detail.summary.confirmedQuantity ?? detail.summary.quantity)], ["Total", money(detail.summary.total, detail.summary.currency)],
          ["Delivery days", detail.summary.deliveryDays === null ? "Not confirmed" : String(detail.summary.deliveryDays)],
          ["Placed", formatDate(detail.summary.placedAtUtc)], ["Delivery challan", detail.challanUrl ? <a key="c" href={detail.challanUrl} target="_blank" rel="noreferrer">Open the challan</a> : "Not uploaded"],
        ]} />
        <h3>History</h3>
        <ol className="order-history">{detail.history.map((step, index) => <li key={index}>
          <strong>{statusLabel(step.from)} → {statusLabel(step.to)}</strong> <small>{formatDate(step.atUtc)}{step.by ? ` · ${step.by}` : ""}</small>{step.note && <p>{step.note}</p>}
        </li>)}{!detail.history.length && <li>No changes yet.</li>}</ol>
        {canEdit && detail.summary.status !== "Delivered" && <div className="feedback-grid order-actions">
          <form className="feedback-confirm" noValidate onSubmit={event => {
            event.preventDefault()
            const typed = String(new FormData(event.currentTarget).get("total") ?? "").trim()
            const total = Number(typed)
            void run(async () => { if (!isMoney(typed) || !(total > 0)) throw new InputError("Enter a quoted total more than 0, up to ₹10 crore, with at most 2 decimals."); return quote.mutateAsync({ id: detail.summary.id, total }) },
              () => `The quote for ${detail.summary.code} is saved.`)
          }}>
            <label>Quoted total (₹)<input name="total" inputMode="decimal" defaultValue={detail.summary.total ?? ""} /></label>
            <button type="submit" className="catalogue-button" disabled={quote.isPending}>Save quote</button>
          </form>
          <form className="feedback-confirm" noValidate onSubmit={event => {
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
        </div>}
      </article>}</QueryState>
      : <>
          <Filters label="Order filters">
            <label>Search orders<input {...listPage.searchProps} placeholder="Order, customer, product or design code" /></label>
            <label>Route<SelectControl Icon={Icon} value={route} onChange={event => setRoute(event.target.value as OrderRoute | "")}><option value="">Dealer and direct</option><option>Dealer</option><option>Direct</option></SelectControl></label>
            <label>Status<SelectControl Icon={Icon} value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{statuses.map(value => <option key={value} value={value}>{statusLabel(value)}</option>)}</SelectControl></label>
            <label>Client<SelectControl Icon={Icon} value={clientId} onChange={event => setClientId(event.target.value)}><option value="">All clients</option>{clients.data?.items.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}</SelectControl></label>
            <label className="feedback-check"><input type="checkbox" checked={overdue} onChange={event => setOverdue(event.target.checked)} /> Overdue only</label>
          </Filters>
          <QueryState query={orders} label="the orders">{page => <><FeedbackTable<OrderSummary> totalCount={page.totalCount} rows={page.items} Icon={Icon} label="Orders" initialSort="placed" initialDirection="desc" onOpen={row => place.go("", row.id)} columns={[
            { key: "code", label: "Order", value: row => row.code, render: row => <strong className="table-record-name">{row.code}</strong> },
            { key: "route", label: "Route", value: row => row.route },
            { key: "client", label: "Client", value: row => row.client.name ?? "" },
            { key: "dealer", label: "Dealer", value: row => row.dealer?.name ?? "" },
            { key: "product", label: "Product", value: row => `${row.productName} (${row.designCode})` },
            { key: "total", label: "Total", value: row => String(row.total ?? 0).padStart(12, "0"), render: row => money(row.total, row.currency) },
            { key: "status", label: "Status", value: row => row.status, render: row => <span><Status value={statusLabel(row.status)} />{row.isOverdue && <small className="order-overdue"> Overdue</small>}</span> },
            { key: "placed", label: "Placed", value: row => row.placedAtUtc, render: row => formatDate(row.placedAtUtc) },
          ]} />
            <ListPager list={listPage} total={page.totalCount} label="orders" busy={orders.isPlaceholderData} /></>}</QueryState>
        </>}
  </section>
}
