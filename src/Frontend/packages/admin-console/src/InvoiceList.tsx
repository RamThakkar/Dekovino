import { useInvoices, type Invoice, type InvoiceKind } from "@dekovino/api-client"
import { QueryState, formError, useApi, useListPage, useTransient } from "@dekovino/app-shell"
import { FeedbackTable } from "@dekovino/portal-kit/FeedbackTable"
import { usePdfViewer } from "@dekovino/portal-kit/PdfViewer"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useEffect, useRef, useState } from "react"
import { Filters, ListPager, formatDate, money, type IconType } from "./shared"

const thisMonth = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * "Tax invoices" on Payments & subscriptions: every invoice issued for a paid payment, by
 * number, buyer or GSTIN, type and month; open one as a PDF, or export a month as CSV for
 * the accountant (taxable value, CGST, SGST and IGST per invoice).
 */
export function InvoiceList({ Icon }: { Icon: IconType }) {
  const api = useApi()
  const [kind, setKind] = useState<"" | InvoiceKind>("")
  const [month, setMonth] = useState(thisMonth())
  const [error, setError] = useTransient("", 10000)
  const [busy, setBusy] = useState("")
  const list = useListPage({ resetOn: [kind, month] })
  const invoices = useInvoices(api.billing, { search: list.search, ...list.page, ...(kind ? { kind } : {}), ...(month ? { month } : {}) })
  const viewer = usePdfViewer()
  const opened = useRef<string | null>(null)
  useEffect(() => () => { if (opened.current) URL.revokeObjectURL(opened.current) }, [])
  const exportMonth = month || thisMonth()

  async function open(invoice: Invoice) {
    setBusy(invoice.id)
    setError("")
    try {
      const pdf = await api.billing.invoicePdf(invoice.id)
      if (opened.current) URL.revokeObjectURL(opened.current)
      opened.current = URL.createObjectURL(pdf)
      viewer.open({ url: opened.current, title: `Tax invoice ${invoice.number}`, subtitle: `${invoice.buyerCompany ?? invoice.buyerName} · ${invoice.reference}`, fileName: `${invoice.number.replace(/\//g, "-")}.pdf` })
    } catch (caught) {
      setError(formError(caught))
    } finally {
      setBusy("")
    }
  }

  async function exportCsv() {
    setBusy("export")
    setError("")
    try {
      save(await api.billing.exportInvoices(exportMonth), `invoices-${exportMonth}.csv`)
    } catch (caught) {
      setError(formError(caught))
    } finally {
      setBusy("")
    }
  }

  return <>
    <Filters label="Invoice filters">
      <label>Search invoices<input {...list.searchProps} placeholder="Invoice number, buyer, GSTIN or order" /></label>
      <label>Type<SelectControl Icon={Icon} value={kind} onChange={event => setKind(event.target.value as "" | InvoiceKind)}>
        <option value="">B2C and B2B</option><option value="Consumer">B2C (consumers)</option><option value="Business">B2B (with GSTIN)</option>
      </SelectControl></label>
      <label>Month<input type="month" value={month} onChange={event => setMonth(event.target.value)} /></label>
      <button type="button" className="catalogue-button" disabled={busy === "export"} aria-busy={busy === "export"} onClick={() => void exportCsv()}>
        <Icon name="Download" size={18} />{busy === "export" ? "Exporting…" : `Export ${exportMonth} CSV`}
      </button>
    </Filters>
    {error && <p role="alert" className="catalogue-error">{error}</p>}
    <QueryState query={invoices} label="the invoices">{page => <><FeedbackTable<Invoice> totalCount={page.totalCount} rows={page.items} Icon={Icon} label="Tax invoices" initialSort="date" initialDirection="desc"
      onOpen={row => void open(row)} columns={[
        { key: "number", label: "Invoice", value: row => row.number, render: row => <strong className="table-record-name">{busy === row.id ? "Opening…" : row.number}</strong> },
        { key: "date", label: "Date", value: row => row.invoiceDate, render: row => formatDate(row.invoiceDate) },
        { key: "buyer", label: "Buyer", value: row => row.buyerCompany ?? row.buyerName, render: row => <span>{row.buyerCompany ?? row.buyerName}{row.buyerGstin && <small className="table-sub"> GSTIN {row.buyerGstin}</small>}</span> },
        { key: "for", label: "For", value: row => row.reference },
        { key: "place", label: "Place of supply", value: row => row.placeOfSupplyName },
        { key: "tax", label: "GST", value: row => String(row.cgst + row.sgst + row.igst).padStart(12, "0"), render: row => <span>{money(row.cgst + row.sgst + row.igst, row.currency)}<small className="table-sub"> {row.igst > 0 ? "IGST" : "CGST + SGST"}</small></span> },
        { key: "total", label: "Total", value: row => String(row.total).padStart(12, "0"), render: row => money(row.total, row.currency) },
      ]} />
      <ListPager list={list} total={page.totalCount} label="invoices" busy={invoices.isPlaceholderData} /></>}</QueryState>
    {viewer.element}
  </>
}
