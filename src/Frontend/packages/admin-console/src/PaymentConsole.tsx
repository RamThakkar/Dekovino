import { useBillingQueue, useInvoices, usePackages, usePaymentSummary, usePayments, type BillingQueueFilter, type OrderSummary, type Payment, type PaymentStatus } from "@dekovino/api-client"
import { QueryState, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { FeedbackTable } from "@dekovino/portal-kit/FeedbackTable"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useState } from "react"
import { InvoiceList } from "./InvoiceList"
import { can } from "./permissions"
import { AccessRestricted, Filters, Heading, ListPager, Status, formatDate, money, today, words, type IconType } from "./shared"

// The prototype's three tabs first (Payments per order, Invoices, Subscriptions); the gateway's own payment rows stay as an extra.
const tabs = [{ key: "orders", label: "Payments", icon: "CreditCard" }, { key: "invoices", label: "Invoices", icon: "FileText" }, { key: "subscriptions", label: "Subscriptions", icon: "CalendarClock" }, { key: "payments", label: "Online payments", icon: "Landmark" }] as const
/** The Payments table's status filter, as in the prototype; the last three have no orders behind them yet. */
const paymentStatuses: [BillingQueueFilter, string][] = [["Paid", "Paid"], ["AwaitingPayment", "Awaiting payment"], ["QuotesPending", "Quote pending"], ["DueOnDelivery", "Due on delivery"], ["Failed", "Failed"], ["Cancelled", "Cancelled"]]
const orderPaymentLabel = (order: OrderSummary) => (order.isPaid ? "Paid" : order.isQuotePending ? "Quote pending" : order.status === "Confirmed" ? "Awaiting payment" : "Not started")
const purposes: Record<string, string> = { order: "Customer order", package: "Design package" }

/**
 * Payments & subscriptions on the API: every online payment through the gateway (Razorpay),
 * the tax invoices issued for them, the order billing queue (quotes pending, payment activity)
 * and the package prices.
 * Read-only: payments are recorded by the gateway; an order's payment is moved in the order
 * console. Follows SuperAdmin.Payments.View.
 */
export function PaymentConsole({ Icon }: { Icon: IconType }) {
  const api = useApi()
  const { user } = useSession()
  const [tab, setTab] = useState<(typeof tabs)[number]["key"]>("orders")
  const [status, setStatus] = useState("")
  const [purpose, setPurpose] = useState("")
  const [filter, setFilter] = useState<BillingQueueFilter>("All")
  // Each tab keeps its own search and page.
  const paymentList = useListPage({ resetOn: [status, purpose] })
  const queueList = useListPage({ resetOn: [filter] })
  const payments = usePayments(api.billing, { search: paymentList.search, ...paymentList.page, ...(status ? { status: status as PaymentStatus } : {}), ...(purpose ? { purpose } : {}) })
  const summary = usePaymentSummary(api.billing)
  const queue = useBillingQueue(api.billing, { search: queueList.search, ...queueList.page, filter })
  const quotes = useBillingQueue(api.billing, { filter: "QuotesPending" })
  // The invoice of each order on this page of the Payments table, in one request.
  const orderIds = (queue.data?.items ?? []).map(order => order.id).join(",")
  const orderInvoices = useInvoices(api.billing, { relatedIds: orderIds, pageSize: 100, enabled: tab === "orders" && !!orderIds })
  const invoiceOf = new Map((orderInvoices.data?.items ?? []).map(invoice => [invoice.relatedId, invoice]))
  const packages = usePackages(api.billing, { isActive: true })
  // Subscriptions: the paid design packages (newest first); each lasts its package's validity.
  const purchases = usePayments(api.billing, { purpose: "package", status: "Paid", pageSize: 12 })

  if (!can(user, "Payments")) return <AccessRestricted />

  return <section className="shared-catalogue feedback-console">
    <Heading Icon={Icon} eyebrow="Admin / Payments & subscriptions" title="Payments & subscriptions"
      description="Review orders before payment, payments collected online, their tax invoices and package prices."
      back={() => { location.hash = "overview" }} backLabel="Back to dashboard" />
    <div className="billing-summary" aria-label="Payment summary">
      <div><span>Collected online</span><strong>{money(summary.data?.collected ?? 0, summary.data?.currency)}</strong><small>{summary.data?.paidCount ?? 0} paid payments</small></div>
      <div><span>Quotes pending</span><strong>{String(quotes.data?.totalCount ?? 0).padStart(2, "0")}</strong><small>Amount not confirmed yet</small></div>
      <div><span>Package prices</span><strong>{String(packages.data?.totalCount ?? 0).padStart(2, "0")}</strong><small><a href="#packages">Configured under Platform</a></small></div>
    </div>
    <div className="billing-tabs" role="tablist" aria-label="Payment views">{tabs.map(item =>
      <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} onClick={() => setTab(item.key)}><Icon name={item.icon} size={18} />{item.label}</button>)}</div>
    {tab === "orders" ? <div className="billing-orders">
        <div className="billing-card-head"><div><h2>Payments</h2><p>Review payment status across customer checkouts and buy orders.</p></div>
          <button type="button" onClick={() => { location.hash = "orders" }}>Open buy orders <Icon name="ArrowUpRight" size={16} /></button></div>
        <Filters label="Payment filters">
          <label>Search payments<input {...queueList.searchProps} placeholder="Order, customer or design code" /></label>
          <label>Status<SelectControl Icon={Icon} value={filter === "All" ? "" : filter} onChange={event => setFilter((event.target.value || "All") as BillingQueueFilter)}>
            <option value="">All statuses</option>{paymentStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </SelectControl></label>
        </Filters>
        <QueryState query={queue} label="the payments">{page => <><FeedbackTable<OrderSummary> totalCount={page.totalCount} rows={page.items} Icon={Icon} label="Payments" initialSort="placed" initialDirection="desc"
          onOpen={row => { location.hash = `orders?record=${row.id}` }} columns={[
            { key: "order", label: "Order / Customer", value: row => `${row.code} ${row.customerName ?? ""}`, render: row => <span><strong className="table-record-name">{row.code}</strong><small className="table-sub"> {row.customerName ?? "Customer"}</small><small className="table-sub"> {row.productName}</small></span> },
            { key: "amount", label: "Amount", value: row => String(row.total ?? 0).padStart(12, "0"), render: row => (row.total === null ? "Quote pending" : money(row.total, row.currency)) },
            { key: "status", label: "Payment status", value: row => orderPaymentLabel(row), render: row => <Status value={orderPaymentLabel(row)} /> },
            { key: "invoice", label: "Invoice", value: row => invoiceOf.get(row.id)?.number ?? "", render: row => invoiceOf.get(row.id) ? <button type="button" className="billing-link" onClick={event => { event.stopPropagation(); setTab("invoices") }}>View invoice <Icon name="ArrowUpRight" size={16} /></button> : <span className="billing-muted">Not generated</span> },
            { key: "open", label: "Order", value: row => row.code, render: row => <button type="button" className="billing-link" onClick={event => { event.stopPropagation(); location.hash = `orders?record=${row.id}` }}>Open <Icon name="ArrowUpRight" size={16} /></button> },
          ]} />
          <ListPager list={queueList} total={page.totalCount} label="payments" busy={queue.isPlaceholderData} /></>}</QueryState>
      </div>
      : tab === "invoices" ? <InvoiceList Icon={Icon} />
      : tab === "subscriptions" ? <div className="billing-bottom-grid">
      <section className="billing-panel billing-subscriptions" aria-labelledby="billing-subscriptions-title">
        <div className="billing-panel-head"><div><h2 id="billing-subscriptions-title">Subscriptions</h2><p>Design packages customers paid for, and when each runs out.</p></div></div>
        <QueryState query={purchases} label="the subscriptions">{page => page.items.length ? <div className="billing-table-wrap"><table className="billing-table"><thead><tr><th>Subscription</th><th>Plan</th><th>Renewal</th><th>Status</th></tr></thead><tbody>
          {page.items.map(row => {
            const plan = (packages.data?.items ?? []).find(item => row.reference.startsWith(`${item.code} `))
            const ends = plan && row.paidAtUtc ? addDays(row.paidAtUtc, plan.validityDays) : null
            const status = ends ? (ends >= today() ? "Active" : "Expired") : "Paid"
            return <tr key={row.id}><td><strong>{row.code}</strong><span>{money(row.amount, row.currency)}</span></td><td>{plan?.name ?? row.reference}</td><td>{ends ? formatDate(ends) : "Not set"}</td><td><Status value={status} /></td></tr>
          })}</tbody></table></div>
          : <p className="billing-no-packages billing-empty-note">No design package has been bought yet.</p>}</QueryState>
      </section>
      </div>
      : <>
        <Filters label="Payment filters">
          <label>Search payments<input {...paymentList.searchProps} placeholder="Payment code or reference" /></label>
          <label>Status<SelectControl Icon={Icon} value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option><option>Paid</option><option>Pending</option><option>Failed</option><option>Refunded</option></SelectControl></label>
          <label>For<SelectControl Icon={Icon} value={purpose} onChange={event => setPurpose(event.target.value)}><option value="">Orders and packages</option>{Object.entries(purposes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</SelectControl></label>
        </Filters>
        <QueryState query={payments} label="the payments">{page => <><FeedbackTable<Payment> totalCount={page.totalCount} rows={page.items} Icon={Icon} label="Payments" initialSort="created" initialDirection="desc"
          onOpen={row => { if (row.purpose === "order") location.hash = `orders?record=${row.relatedId}` }} columns={[
            { key: "code", label: "Payment", value: row => row.code, render: row => <strong className="table-record-name">{row.code}</strong> },
            { key: "for", label: "For", value: row => `${purposes[row.purpose] ?? words(row.purpose)} ${row.reference}`, render: row => <span>{purposes[row.purpose] ?? words(row.purpose)}<small className="table-sub"> {row.reference}</small></span> },
            { key: "customer", label: "Customer", value: row => row.customerName ?? "", render: row => row.customerName ?? "—" },
            { key: "amount", label: "Amount", value: row => String(row.amount).padStart(12, "0"), render: row => money(row.amount, row.currency) },
            { key: "status", label: "Payment status", value: row => row.status, render: row => <span><Status value={row.status} />{row.failureReason && <small className="table-sub"> {row.failureReason}</small>}</span> },
            { key: "method", label: "Method", value: row => row.method ?? "", render: row => row.method ? `${row.method} · ${row.gateway}` : row.gateway },
            { key: "created", label: "Started", value: row => row.createdAtUtc, render: row => formatDate(row.createdAtUtc) },
            { key: "paid", label: "Paid", value: row => row.paidAtUtc ?? "", render: row => (row.paidAtUtc ? formatDate(row.paidAtUtc) : "Not paid") },
          ]} />
          <ListPager list={paymentList} total={page.totalCount} label="payments" busy={payments.isPlaceholderData} /></>}</QueryState>
      </>}
    <div className="billing-bottom-grid">
      <section className="billing-panel" aria-labelledby="billing-packages-title">
        <div className="billing-panel-head"><div><h2 id="billing-packages-title">Custom design packages</h2><p>Prices and validity set in Platform management.</p></div>
          <button type="button" onClick={() => { location.hash = "packages" }}>Manage prices <Icon name="ArrowRight" size={16} /></button></div>
        <div className="billing-package-list">{(packages.data?.items ?? []).map(plan => <div key={plan.id}>
          <span className="billing-package-symbol"><Icon name="Layers3" size={19} /></span>
          <div><strong>{plan.name}</strong><small>{plan.validityDays ? `${plan.validityDays} days validity` : "Validity not set"}</small></div>
          <span className="billing-package-price">{money(plan.price, plan.currency)}</span>
        </div>)}
          {packages.data && !packages.data.items.length && <p className="billing-no-packages">No packages have been configured. Add a price and validity period in Platform management.</p>}</div>
      </section>
    </div>
  </section>
}

/** yyyy-mm-dd, `days` after the given time (the purchase date plus the package's validity). */
function addDays(at: string, days: number) {
  const date = new Date(at)
  date.setDate(date.getDate() + Math.max(days, 1))
  return date.toLocaleDateString("en-CA")
}
