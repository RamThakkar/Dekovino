import { useAdminOrder, useAdminOrders, useOperationsMutation, type OrderRoute, type OrderStatus } from "@dekovino/api-client"
import { QueryState, isMoney, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useState } from "react"
import { can } from "./permissions"
import { AccessRestricted, formatDate, Heading, InputError, ListPager, money, optional, useHashPlace, useRun, words, type IconType } from "./shared"
import { InfoList, Pill, RecordRows, SplitDetail, SplitLayout, SplitList, SplitPlaceholder } from "./split"

const statuses: OrderStatus[] = ["Placed", "Confirmed", "PaymentDone", "OutForDelivery", "Delivered"]
const statusLabel = (status: OrderStatus) => (status === "PaymentDone" ? "Payment done" : words(status))
const routes: OrderRoute[] = ["Dealer", "Direct"]

/**
 * The order console on the API, laid out like the approved design: Dealer and Direct tabs, a
 * list card (search and status, one row per order) and the selected order in a detail card
 * beside it, with its history and the quote and status actions. The API allows forward moves
 * only, and payment needs a quote. Follows SuperAdmin.Orders.*.
 */
export function OrderConsole({ Icon, area = "Admin" }: { Icon: IconType; area?: "Admin" | "Designer" }) {
  const api = useApi()
  const { user } = useSession()
  const canEdit = can(user, "Orders", "Edit")
  const { run, error, setError } = useRun()
  const place = useHashPlace("orders", () => setError(""))
  const [route, setRoute] = useState<OrderRoute>("Dealer")
  const [status, setStatus] = useState("")
  const listPage = useListPage({ resetOn: [route, status] })
  // The designer app's "Order watch" shows every order, without the Dealer and Direct tabs.
  const watch = area === "Designer"
  const title = watch ? "Order watch" : "Order console"
  const orders = useAdminOrders(api.operations, { ...(watch ? {} : { route }), ...(status ? { status: status as OrderStatus } : {}), search: listPage.search, ...listPage.page })
  const order = useAdminOrder(api.operations, place.record || undefined)
  const quote = useOperationsMutation(({ id, total }: { id: string; total: number }) => api.operations.setQuote(id, total))
  const move = useOperationsMutation(({ id, to, note }: { id: string; to: OrderStatus; note: string | null }) => api.operations.changeOrderStatus(id, to, note))

  if (!can(user, "Orders")) return <AccessRestricted />
  const detail = place.record ? order.data : undefined

  return <section className="shared-catalogue feedback-console">
    <Heading Icon={Icon} eyebrow={`${area} / ${watch ? "Orders" : "Buy orders"}`} title={title}
      description={watch ? "Inspect status and follow up on dealer and direct orders." : "Track dealer and direct orders, overdue confirmations and follow-ups."}
      back={() => { if (place.record) place.go(); else location.hash = "overview" }} backLabel={place.record ? "Back to list" : "Back to dashboard"} />
    {!watch && <div className="feedback-tabs" role="group" aria-label="Order route">{routes.map(value =>
      <button key={value} type="button" aria-pressed={route === value} onClick={() => { setRoute(value); setStatus(""); place.go() }}>{value}</button>)}</div>}
    {error && <p role="alert" className="catalogue-error">{error}</p>}
    <SplitLayout>
      <SplitList label="Orders" title={title} count={orders.data?.totalCount} noun={["order", "orders"]} filters={<>
        <label>Search orders<input {...listPage.searchProps} placeholder="Search by name or ID" /></label>
        <label>Status<SelectControl Icon={Icon} value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{statuses.map(value => <option key={value} value={value}>{statusLabel(value)}</option>)}</SelectControl></label>
      </>}>
        <QueryState query={orders} label="the orders">{page => <>
          <RecordRows Icon={Icon} selected={place.record} onOpen={id => place.go("", id)} empty="No orders match these filters." rows={page.items.map(row => ({
            id: row.id, title: row.productName,
            summary: [row.code, row.client.name, row.dealer?.name, row.customerName, money(row.total, row.currency)].filter(Boolean).join(" · "),
            status: <>{row.isOverdue && <Pill value="Overdue" tone="danger" />}<Pill value={statusLabel(row.status)} /></>,
          }))} />
          <ListPager list={listPage} total={page.totalCount} label="orders" busy={orders.isPlaceholderData} />
        </>}</QueryState>
      </SplitList>

      {place.record ? <QueryState query={order} label="the order">{() => detail && <SplitDetail Icon={Icon} label={`Order ${detail.summary.code}`} title={detail.summary.productName} subtitle={detail.summary.code}
          status={<Pill value={statusLabel(detail.summary.status)} />} onClose={() => place.go()}
          footer={canEdit && detail.summary.status !== "Delivered" ? <>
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
          </> : undefined}>
          <InfoList label="Order details" rows={[
            ["Route", detail.summary.route], ["Waiting for", detail.summary.awaiting === "None" ? "Nobody" : detail.summary.awaiting],
            ["Overdue", detail.summary.isOverdue ? "Yes" : "No"], ["Client", detail.summary.client.name ?? "Unknown"],
            ["Dealer", detail.summary.dealer?.name ?? "Direct order"],
            ["Customer", `${detail.summary.customerName ?? "Unknown"}${detail.customerMobile ? ` · ${detail.customerMobile}` : ""}`],
            ["Delivery address", `${detail.deliveryAddress ?? ""} ${detail.deliveryPincode}`.trim()],
            ["Product", `${detail.summary.productName} (${detail.summary.designCode})${detail.finish ? ` · ${detail.finish}` : ""}`],
            ["Quantity", String(detail.summary.confirmedQuantity ?? detail.summary.quantity)], ["Total amount", money(detail.summary.total, detail.summary.currency)],
            ["Delivery days", detail.summary.deliveryDays === null ? "Not confirmed" : String(detail.summary.deliveryDays)],
            ["Placed", formatDate(detail.summary.placedAtUtc)],
            ["Delivery challan", detail.challanUrl ? <a href={detail.challanUrl} target="_blank" rel="noreferrer">Open the challan</a> : "Not uploaded"],
          ]} />
          <h3>History</h3>
          <ol className="order-history">{detail.history.map((step, index) => <li key={index}>
            <strong>{statusLabel(step.from)} → {statusLabel(step.to)}</strong> <small>{formatDate(step.atUtc)}{step.by ? ` · ${step.by}` : ""}</small>{step.note && <p>{step.note}</p>}
          </li>)}{!detail.history.length && <li>No changes yet.</li>}</ol>
        </SplitDetail>}</QueryState>
        : <SplitPlaceholder Icon={Icon} />}
    </SplitLayout>
  </section>
}
