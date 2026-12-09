import { useCustomerInvoices, useInvoicePreferences, type Invoice, type InvoicePreferences, type TaxInvoiceInput } from "@dekovino/api-client"
import { GST_STATES, formError, gstStateName, isGstin, useApi, useNotify } from "@dekovino/app-shell"
import { usePdfViewer } from "@dekovino/portal-kit/PdfViewer"
import { useEffect, useRef, useState } from "react"
import { useCustomer } from "./customer"
import { Icon, Select } from "./ui"

/** What the customer chose for the tax invoice: the state, and optionally a business with its GSTIN. */
export interface InvoiceChoice {
  stateCode: string
  business: boolean
  companyName: string
  gstin: string
  billingAddress: string
}

/**
 * The invoice choices, filled in from the customer's last invoices: their business (GSTIN) and,
 * unless the order's delivery pincode says otherwise, their state.
 */
export function useInvoiceChoice(stateHint?: string) {
  const api = useApi()
  const customer = useCustomer()
  const preferences = useInvoicePreferences(api.customer, customer.signedIn)
  const [edited, setEdited] = useState<InvoiceChoice | null>(null)
  const choice = edited ?? { ...fromPreferences(preferences.data, stateHint), business: !!preferences.data?.gstin }
  return [choice, setEdited] as const
}

function fromPreferences(preferences: InvoicePreferences | undefined, stateHint?: string): InvoiceChoice {
  return {
    stateCode: stateHint ?? preferences?.stateCode ?? "",
    business: false,
    companyName: preferences?.companyName ?? "",
    gstin: preferences?.gstin ?? "",
    billingAddress: preferences?.billingAddress ?? "",
  }
}

/** Checks the choices; returns the problem in plain words, or what to send to the API. */
export function readInvoiceChoice(choice: InvoiceChoice): TaxInvoiceInput | string {
  if (!choice.stateCode) return "Choose your state for the GST invoice."
  if (!choice.business) return { stateCode: choice.stateCode, companyName: null, gstin: null, billingAddress: null }
  if (!choice.companyName.trim()) return "Enter the registered business name for the GST invoice."
  if (!isGstin(choice.gstin)) return "Enter a valid 15-character GSTIN, like 24AAMFI3667H1Z5."
  if (!choice.billingAddress.trim()) return "Enter the business's billing address."
  return { stateCode: choice.stateCode, companyName: choice.companyName.trim(), gstin: choice.gstin.trim().toUpperCase(), billingAddress: choice.billingAddress.trim() }
}

/** The state of supply, and "I need a GST invoice for my business" with the business details. */
export function TaxInvoiceFields({ id, choice, onChange }: { id: string; choice: InvoiceChoice; onChange: (choice: InvoiceChoice) => void }) {
  const set = (change: Partial<InvoiceChoice>) => onChange({ ...choice, ...change })
  return <fieldset className="tax-invoice">
    <legend>Tax invoice</legend>
    <div className="form-field">
      <Select id={`${id}-state`} label="Your state (place of supply)" value={choice.stateCode} onChange={stateCode => set({ stateCode })}>
        <option value="">Choose your state</option>
        {GST_STATES.map(state => <option key={state.code} value={state.code}>{state.name}</option>)}
      </Select>
    </div>
    <label className="choice-row"><input type="checkbox" checked={choice.business} onChange={event => set({ business: event.target.checked })} /><span>I need a GST invoice for my business</span></label>
    {choice.business && <div className="tax-invoice-business">
      <div className="form-field"><label htmlFor={`${id}-company`}>Registered business name</label><input id={`${id}-company`} value={choice.companyName} maxLength={200} autoComplete="organization" onChange={event => set({ companyName: event.target.value })} /></div>
      <div className="form-field"><label htmlFor={`${id}-gstin`}>GSTIN</label><input id={`${id}-gstin`} value={choice.gstin} maxLength={15} autoCapitalize="characters" spellCheck={false} placeholder="24AAMFI3667H1Z5" onChange={event => set({ gstin: event.target.value.toUpperCase() })} /></div>
      <div className="form-field"><label htmlFor={`${id}-billing`}>Billing address</label><textarea id={`${id}-billing`} value={choice.billingAddress} maxLength={500} onChange={event => set({ billingAddress: event.target.value })} /></div>
      <p className="tiny muted">The invoice is made out to your business with its GSTIN, so it can claim the GST. It can't be changed after you pay.</p>
    </div>}
  </fieldset>
}

/** The tax invoice of an order or package purchase: opens the PDF in the app's viewer. */
export function InvoiceLink({ relatedId }: { relatedId: string }) {
  const api = useApi()
  const notify = useNotify()
  const invoices = useCustomerInvoices(api.customer, relatedId)
  const viewer = usePdfViewer()
  const url = useRef<string | null>(null)
  const [opening, setOpening] = useState(false)
  useEffect(() => () => { if (url.current) URL.revokeObjectURL(url.current) }, [])

  async function open(invoice: Invoice) {
    setOpening(true)
    try {
      const pdf = await api.customer.invoicePdf(invoice.id)
      if (url.current) URL.revokeObjectURL(url.current)
      url.current = URL.createObjectURL(pdf)
      viewer.open({ url: url.current, title: `Tax invoice ${invoice.number}`, subtitle: `${invoice.reference} · ${gstStateName(invoice.placeOfSupply) ?? invoice.placeOfSupplyName}`, fileName: `${invoice.number.replace(/\//g, "-")}.pdf` })
    } catch (caught) {
      notify.error(formError(caught))
    } finally {
      setOpening(false)
    }
  }

  const invoice = invoices.data?.items[0]
  if (invoices.isPending) return null
  if (!invoice) return <p className="tiny muted">Your tax invoice is being prepared. It will appear here.</p>
  return <>
    <button type="button" className="text-link invoice-link" disabled={opening} onClick={() => void open(invoice)}>
      <Icon name="FileText" size={16} /> {opening ? "Opening invoice…" : `Tax invoice ${invoice.number}`}
    </button>
    {viewer.element}
  </>
}
