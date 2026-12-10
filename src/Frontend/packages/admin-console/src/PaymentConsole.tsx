import { useBillingQueue, usePackages, usePaymentSummary, usePayments, type BillingQueueFilter, type OrderSummary, type Payment, type PaymentStatus } from "@dekovino/api-client"
import { QueryState, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { FeedbackTable } from "@dekovino/portal-kit/FeedbackTable"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useState } from "react"
import { InvoiceList } from "./InvoiceList"
import { can } from "./permissions"
import { AccessRestricted, Filters, Heading, ListPager, Status, formatDate, money, words, type IconType } from "./shared"

const tabs = [{ key: "payments", label: "Online payments" }, { key: "invoices", label: "Tax invoices" }, { key: "queue", label: "Order billing queue" }] as const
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
  const [tab, setTab] = useState<(typeof tabs)[number]["key"]>("payments")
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
  const packages = usePackages(api.billing, { isActive: true })

  if (!can(user, "Payments")) return <AccessRestricted />

  return <section className="shared-catalogue feedback-console">
    <Heading Icon={Icon} eyebrow="Admin / Payments & subscriptions" title="Payments & subscriptions"
      description="Review orders before payment, payments collected online, their tax invoices and package prices."
      back={() => { location.hash = "overview" }} backLabel="Back to dashboard"
      action={<button type="button" onClick={() => { location.hash = "orders" }}><Icon name="ShoppingBag" size={18} />Open buy orders</button>} />
    <div className="billing-summary" aria-label="Payment summary">
      <div><span>Collected online</span><strong>{money(summary.data?.collected ?? 0, summary.data?.currency)}</strong><small>{summary.data?.paidCount ?? 0} paid payments</small></div>
      <div><span>Quotes pending</span><strong>{String(quotes.data?.totalCount ?? 0).padStart(2, "0")}</strong><small>Amount not confirmed yet</small></div>
      <div><span>Package prices</span><strong>{String(packages.data?.totalCount ?? 0).padStart(2, "0")}</strong><small><a href="#packages">Configured under Platform</a></small></div>
    </div>
    <div className="feedback-tabs" role="tablist" aria-label="Payment views">{tabs.map(item =>
      <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} onClick={() => setTab(item.key)}>{item.label}</button>)}</div>
    {tab === "payments" ? <>
        <Filters label="Payment filters">
          <label>Search payments<input {...paymentList.searchProps} placeholder="Payment code or reference" /></label>
          <label>Status<SelectControl Icon={Icon} value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option><option>Paid</option><option>Pending</option><option>Failed</option><option>Refunded</option></SelectControl></label>
          <label>For<SelectControl Icon={Icon} value={purpose} onChange={event => setPurpose(event.target.value)}><option value="">Orders and packages</option>{Object.entries(purposes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</SelectControl></label>
        </Filters>
        <QueryState query={payments} label="the payments">{page => <><FeedbackTable<Payment> totalCount={page.totalCount} rows={page.items} Icon={Icon} label="Payments" initialSort="created" initialDirection="desc"
          onOpen={row => { if (row.purpose === "order") location.hash = `orders?record=${row.relatedId}` }} columns={[
            { key: "code", label: "Payment", value: row => row.code, render: row => <strong className="table-record-name">{row.code}</strong> },
            { key: "for", label: "For", value: row => `${purposes[row.purpose] ?? words(row.purpose)} ${row.reference}`, render: row => <span>{purposes[row.purpose] ?? words(row.purpose)}<small className="table-sub"> {row.reference}</small></span> },
            { key: "amount", label: "Amount", value: row => String(row.amount).padStart(12, "0"), render: row => money(row.amount, row.currency) },
            { key: "status", label: "Status", value: row => row.status, render: row => <span><Status value={row.status} />{row.failureReason && <small className="table-sub"> {row.failureReason}</small>}</span> },
            { key: "method", label: "Method", value: row => row.method ?? "", render: row => row.method ? `${row.method} · ${row.gateway}` : row.gateway },
            { key: "created", label: "Started", value: row => row.createdAtUtc, render: row => formatDate(row.createdAtUtc) },
            { key: "paid", label: "Paid", value: row => row.paidAtUtc ?? "", render: row => (row.paidAtUtc ? formatDate(row.paidAtUtc) : "Not paid") },
          ]} />
          <ListPager list={paymentList} total={page.totalCount} label="payments" busy={payments.isPlaceholderData} /></>}</QueryState>
      </>
      : tab === "invoices" ? <InvoiceList Icon={Icon} />
      : <>
          <Filters label="Billing queue filters">
            <label>Search orders<input {...queueList.searchProps} placeholder="Order, customer, product or design code" /></label>
            <label>Show<SelectControl Icon={Icon} value={filter} onChange={event => setFilter(event.target.value as BillingQueueFilter)}>
              <option value="All">All orders</option><option value="QuotesPending">Quotes pending</option><option value="PaymentActivity">Payment activity</option>
            </SelectControl></label>
          </Filters>
          <QueryState query={queue} label="the billing queue">{page => <><FeedbackTable<OrderSummary> totalCount={page.totalCount} rows={page.items} Icon={Icon} label="Order billing queue" initialSort="placed" initialDirection="desc"
            onOpen={row => { location.hash = `orders?record=${row.id}` }} columns={[
              { key: "code", label: "Order", value: row => row.code, render: row => <strong className="table-record-name">{row.code}</strong> },
              { key: "customer", label: "Customer", value: row => row.customerName ?? "" },
              { key: "product", label: "Product", value: row => `${row.productName} (${row.designCode})` },
              { key: "total", label: "Amount", value: row => String(row.total ?? 0).padStart(12, "0"), render: row => money(row.total, row.currency) },
              { key: "paid", label: "Payment", value: row => (row.isPaid ? "Paid" : row.isQuotePending ? "Quote pending" : "Not paid"), render: row => <Status value={row.isPaid ? "Paid" : row.isQuotePending ? "Quote pending" : "Not paid"} /> },
              { key: "placed", label: "Placed", value: row => row.placedAtUtc, render: row => formatDate(row.placedAtUtc) },
            ]} />
            <ListPager list={queueList} total={page.totalCount} label="orders" busy={queue.isPlaceholderData} /></>}</QueryState>
        </>}
  </section>
}
