import {
  useCart, useCustomerMutation, useCustomerOrder, useCustomerOrders, usePaymentQuote,
  type AddressInput, type CartLine, type CustomerAddress, type CustomerOrder, type OrderStatus, type TaxInvoiceInput,
} from "@dekovino/api-client"
import { fieldError, formError, guessGstState, useApi, useNotify, useListPage, useTransient } from "@dekovino/app-shell"
import { Pagination } from "@dekovino/portal-kit/Pagination"
import { useState, type FormEvent } from "react"
import { useCustomer } from "./customer"
import { InvoiceLink, readInvoiceChoice, TaxInvoiceFields, useInvoiceChoice } from "./invoices"
import { completePayment, PaymentCancelled, PaymentFailed, payOnce } from "./payments"
import { day, discountLabel, Empty, EmptyPage, FormError, go, Icon, LoadError, Loading, Stepper, Title, money, type Place } from "./ui"

/** Asks guests to sign in before showing their own pages. */
/** A page for signed-in customers, shown to a guest: the page's own heading, then a prompt to sign in. */
export function SignInFirst({ title, body, eyebrow, heading, back = "#account" }: { title: string; body: string; eyebrow?: string; heading?: string; back?: string }) {
  const customer = useCustomer()
  return <section className="wrap section">
    {heading && <><div className="eyebrow">{eyebrow}</div><Title back={back}>{heading}</Title></>}
    <div style={heading ? { marginTop: 24 } : undefined}><Empty icon="UserRound" title={title} body={body}><button type="button" className="btn" onClick={customer.openSignIn}>Register or sign in</button></Empty></div>
  </section>
}

const steps: { status: OrderStatus; label: string }[] = [
  { status: "Placed", label: "Order placed" },
  { status: "Confirmed", label: "Confirmed by dealer" },
  { status: "PaymentDone", label: "Payment done" },
  { status: "OutForDelivery", label: "Out for delivery" },
  { status: "Delivered", label: "Delivered" },
]
const stepIndex = (status: OrderStatus) => steps.findIndex(step => step.status === status)

export function orderStatusLabel(order: Pick<CustomerOrder, "status" | "awaiting"> & { needsReconfirmation?: boolean }) {
  if (order.status === "Placed" && order.needsReconfirmation) return "Waiting for fresh confirmation"
  if (order.status === "Placed") return "Waiting for dealer confirmation"
  if (order.status === "Confirmed") return order.awaiting === "Customer" ? "Confirmed · ready to pay" : "Confirmed"
  return steps[stepIndex(order.status)]?.label ?? order.status
}

/** The delivery address fields, shared by checkout and account details. */
export function AddressFields({ prefix, address, withLabel }: { prefix: string; address?: Partial<CustomerAddress>; withLabel?: boolean }) {
  return <>
    <div className="form-grid">
      {withLabel && <div className="form-field"><label htmlFor={`${prefix}-label`}>Label (optional)</label><input id={`${prefix}-label`} name="label" maxLength={50} defaultValue={address?.label ?? ""} placeholder="Home, site, office" /></div>}
      <div className="form-field"><label htmlFor={`${prefix}-name`}>Name</label><input id={`${prefix}-name`} name="recipientName" autoComplete="name" maxLength={200} defaultValue={address?.recipientName ?? ""} /></div>
      <div className="form-field"><label htmlFor={`${prefix}-mobile`}>Mobile</label><input id={`${prefix}-mobile`} name="recipientMobile" type="tel" inputMode="numeric" data-digits="mobile" autoComplete="tel-national" defaultValue={address?.recipientMobile ?? ""} /></div>
      <div className="form-field"><label htmlFor={`${prefix}-pin`}>Pincode</label><input id={`${prefix}-pin`} name="pincode" data-digits="pincode" inputMode="numeric" maxLength={6} autoComplete="postal-code" defaultValue={address?.pincode ?? ""} /></div>
      <div className="form-field"><label htmlFor={`${prefix}-city`}>City</label><input id={`${prefix}-city`} name="city" autoComplete="address-level2" maxLength={100} defaultValue={address?.city ?? ""} /></div>
      <div className="form-field"><label htmlFor={`${prefix}-state`}>State</label><input id={`${prefix}-state`} name="state" autoComplete="address-level1" maxLength={100} defaultValue={address?.state ?? ""} /></div>
    </div>
    <div className="form-field"><label htmlFor={`${prefix}-line`}>Full address</label><textarea id={`${prefix}-line`} name="line" autoComplete="street-address" maxLength={300} defaultValue={address?.line ?? ""} /></div>
  </>
}

/** Reads and checks the address fields; returns the problem in plain words, or the address. */
export function readAddress(form: FormData): AddressInput | string {
  const text = (name: string) => String(form.get(name) ?? "").trim()
  const address: AddressInput = {
    label: text("label") || null, recipientName: text("recipientName"), recipientMobile: text("recipientMobile").replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, ""), line: text("line"),
    city: text("city") || null, state: text("state") || null, pincode: text("pincode"), isDefault: form.get("isDefault") === "on",
  }
  if (!address.recipientName) return "Enter the name of the person receiving the delivery."
  if (!/^[6-9]\d{9}$/.test(address.recipientMobile)) return "Enter a 10-digit mobile number for the delivery."
  if (!/^[1-9]\d{5}$/.test(address.pincode)) return "Enter the 6-digit pincode (it doesn't start with 0)."
  if (!address.line) return "Enter the full delivery address."
  return address
}

function CartRow({ line }: { line: CartLine }) {
  const customer = useCustomer()
  const [busy, setBusy] = useState(false)
  const set = (quantity: number, finish = line.finish) => { setBusy(true); void customer.setCartLine(line.productId, quantity, finish, line.name).finally(() => setBusy(false)) }
  return <div className="cart-row">
    <img src={line.thumbnailUrl} alt="" />
    <div>
      <h3><a href={`#product/${line.productId}`}>{line.name}</a></h3>
      <p className="tiny">{line.brandName} · {line.designCode}<br />{line.isAvailable ? "Price on request" : "No longer available: remove it to continue"}</p>
      {line.finishes.length > 1 && <label className="cart-finish"><span className="sr-only">Finish for {line.name}</span><select value={line.finish ?? ""} disabled={busy} onChange={event => set(line.quantity, event.target.value)}>{line.finishes.map(item => <option key={item}>{item}</option>)}</select></label>}
      {line.finishes.length === 1 && <p className="tiny">{line.finish ?? line.finishes[0]}</p>}
      <button type="button" className="text-link cart-remove" disabled={busy} onClick={() => set(0)}>Remove</button>
    </div>
    <Stepper label={line.name} value={line.quantity} min={1} busy={busy} onChange={value => set(value)} />
  </div>
}

export function CartPage() {
  const api = useApi()
  const customer = useCustomer()
  const cart = useCart(api.customer, customer.signedIn)
  if (!customer.signedIn) return <SignInFirst eyebrow="Your selection" heading="Cart." back="#home" title="Your cart is ready for ideas." body="Sign in with your mobile number to add designs and order them." />
  if (cart.isPending) return <section className="wrap section"><Loading label="your cart" /></section>
  if (cart.isError) return <section className="wrap section"><LoadError error={cart.error} retry={() => void cart.refetch()} /></section>
  const { lines } = cart.data
  const blocked = lines.some(line => !line.isAvailable)
  return <section className="wrap section">
    <div className="eyebrow">Your selection</div><Title back="#home">Cart.</Title>
    {lines.length ? <div className="cart-layout" style={{ marginTop: 28 }}>
      <div className="panel">{lines.map(line => <CartRow key={line.productId} line={line} />)}</div>
      <aside className="panel summary">
        <h2>Order summary</h2>
        <p>{cart.data.designCount} {cart.data.designCount === 1 ? "design" : "designs"} · {cart.data.itemCount} sheets</p>
        <p><strong>Quote pending · No total yet</strong></p>
        <p className="tiny muted">Each design becomes its own order. The dealer serving your pincode confirms the quantity, price and delivery days; you pay after that, and can use a promo code then.</p>
        {blocked ? <p className="form-error">Remove the unavailable designs to continue.</p> : <a className="btn" href="#checkout">Continue to delivery details <Icon name="ArrowRight" /></a>}
      </aside>
    </div> : <Empty icon="ShoppingBag" title="Your cart is ready for ideas." body="Add a design to begin an order."><a className="btn" href="#categories">Product categories</a></Empty>}
  </section>
}

export function Checkout() {
  const api = useApi()
  const notify = useNotify()
  const customer = useCustomer()
  const cart = useCart(api.customer, customer.signedIn)
  const addresses = customer.profile?.addresses ?? []
  const [choice, setChoice] = useState<string | null>(null)
  const [error, setError] = useTransient("", 10000)
  const [coverage, setCoverage] = useState("")
  const place = useCustomerMutation(async ({ input, save }: { input: { addressId: string | null; address: AddressInput | null }; save: boolean }) => {
    let addressId = input.addressId
    if (save && input.address) {
      const profile = await api.customer.addAddress({ ...input.address, isDefault: true })
      addressId = profile.addresses.find(item => item.isDefault)?.id ?? null
    }
    const { address } = input
    return api.customer.checkout({
      addressId,
      address: addressId || !address ? null : { recipientName: address.recipientName, recipientMobile: address.recipientMobile, line: address.line, city: address.city, state: address.state, pincode: address.pincode },
      acceptTerms: true,
    })
  })

  if (!customer.signedIn) return <SignInFirst title="Sign in to place your order" body="Your cart and delivery details are kept with your account." />
  if (cart.isPending) return <section className="wrap section"><Loading label="your cart" /></section>
  if (!cart.data?.lines.length) return <EmptyPage title="Your cart is empty" body="Add a design before checkout." href="#categories" />
  if (cart.data.lines.some(line => !line.isAvailable)) return <EmptyPage title="A selected design is no longer available" body="Remove unavailable designs from your cart before continuing." href="#cart" />
  const selected = choice ?? addresses.find(item => item.isDefault)?.id ?? addresses[0]?.id ?? "new"

  async function checkPin(pin: string) {
    if (!/^\d{6}$/.test(pin)) { setCoverage(""); return }
    try {
      const result = await api.store.pincode(pin)
      setCoverage(result.isServiceable ? `We deliver to ${pin}${result.region ? ` (${result.region})` : ""}.` : `We don't deliver to ${pin} yet. Choose another address, or ask us about it from Help.`)
    } catch { setCoverage("") }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (form.get("terms") !== "on") { setError("Accept the terms and conditions to place the order."); return }
    let input: { addressId: string | null; address: AddressInput | null } = { addressId: selected, address: null }
    if (selected === "new") {
      const address = readAddress(form)
      if (typeof address === "string") { setError(address); return }
      input = { addressId: null, address }
    }
    setError("")
    try {
      const orders = await place.mutateAsync({ input, save: selected === "new" && form.get("save") === "on" })
      const pin = input.address?.pincode ?? addresses.find(item => item.id === input.addressId)?.pincode
      if (pin) customer.setPin(pin)
      notify.success(orders.length === 1 ? `Order ${orders[0]!.code} placed. The dealer will confirm it.` : `${orders.length} orders placed. The dealer will confirm each one.`)
      go(orders.length === 1 ? `#order/${orders[0]!.id}` : "#orders")
    } catch (caught) {
      setError(fieldError(caught, "address") ?? fieldError(caught, "addressId") ?? formError(caught))
    }
  }

  return <section className="wrap section">
    <div className="eyebrow">Checkout</div><Title back="#cart">Delivery details.</Title>
    <form className="panel form" style={{ maxWidth: 820, marginTop: 28 }} noValidate onSubmit={event => void submit(event)}
      onBlur={event => { const target = event.target as EventTarget as HTMLInputElement; if (target.name === "pincode") void checkPin(target.value.trim()) }}>
      <h2>Where should it go?</h2>
      {addresses.length > 0 && <fieldset className="address-choices"><legend className="sr-only">Delivery address</legend>
        {addresses.map(item => <label key={item.id} className="choice-row address-choice"><input type="radio" name="addressId" checked={selected === item.id} onChange={() => setChoice(item.id)} /><span><strong>{item.label ?? item.recipientName}</strong><br />{item.recipientName} · {item.recipientMobile}<br />{item.line}{item.city ? `, ${item.city}` : ""} {item.pincode}</span></label>)}
        <label className="choice-row address-choice"><input type="radio" name="addressId" checked={selected === "new"} onChange={() => setChoice("new")} /><span>Deliver to a new address</span></label>
      </fieldset>}
      {selected === "new" && <>
        <AddressFields prefix="checkout" address={{ recipientName: customer.profile?.name ?? "", recipientMobile: customer.profile?.mobile.replace(/^\+91/, "") ?? "", pincode: customer.pin }} />
        <label className="choice-row" style={{ marginBottom: 16 }}><input type="checkbox" name="save" defaultChecked /><span>Save as my default address</span></label>
      </>}
      {coverage && <p className="notice">{coverage}</p>}
      <label className="choice-row" style={{ marginBottom: 20 }}><input type="checkbox" name="terms" /><span>I accept the <a className="text-link" href="#help">terms and conditions</a></span></label>
      <p className="tiny muted">{cart.data.designCount === 1 ? "Your design becomes one order." : `Your ${cart.data.designCount} designs become ${cart.data.designCount} orders.`} The dealer confirms quantity, price and delivery days before you pay.</p>
      <FormError message={error} />
      <button className="btn" type="submit" disabled={place.isPending}>{place.isPending ? "Placing…" : "Place order request"} <Icon name="ArrowRight" /></button>
    </form>
  </section>
}

export function Orders() {
  const api = useApi()
  const customer = useCustomer()
  const list = useListPage({ pageSize: 10 })
  const orders = useCustomerOrders(api.customer, customer.signedIn, list.page)
  if (!customer.signedIn) return <SignInFirst eyebrow="Your orders" heading="Order history." title="No orders yet." body="Sign in to see your orders and their status." />
  return <section className="wrap section">
    <div className="eyebrow">Your orders</div><Title back="#account">Order history.</Title>
    {orders.isPending ? <Loading label="orders" /> : orders.isError ? <LoadError error={orders.error} retry={() => void orders.refetch()} />
      : orders.data.items.length ? <div style={{ marginTop: 24 }}>{orders.data.items.map(order => <article key={order.id} className="panel order-card">
        <span className="tag"><Icon name="PackageCheck" size={15} /> {orderStatusLabel(order)}</span>
        <h2 style={{ fontSize: "1.5rem", margin: "12px 0" }}>Order {order.code}</h2>
        <p>{order.productName} · {order.designCode}{order.finish ? ` · ${order.finish}` : ""}<br />{order.quantity} sheets · Placed {day(order.placedAtUtc)}{order.total !== null ? ` · ${money(order.total, order.currency)}` : ""}</p>
        <div className="stack"><a className="btn-outline" href={`#order/${order.id}`}>{order.awaiting === "Customer" ? "Review and pay" : "Track order"}</a><a className="btn-outline" href={`#product/${order.productId}`}>Order again</a></div>
      </article>)}
        <Pagination label="orders" pageNumber={list.pageNumber} pageSize={list.pageSize} totalCount={orders.data.totalCount} onPage={page => { list.setPage(page); scrollTo({ top: 0 }) }} pageSizes={[10, 20, 50]} onPageSize={list.setPageSize} busy={orders.isPlaceholderData} /></div>
        : <div style={{ marginTop: 24 }}><Empty icon="Package" title="No orders yet." body="Your orders will appear here after checkout."><a className="btn" href="#categories">Product categories</a></Empty></div>}
  </section>
}

function PayPanel({ order }: { order: CustomerOrder }) {
  const api = useApi()
  const notify = useNotify()
  const [code, setCode] = useState("")
  const [applied, setApplied] = useState("")
  const [accepted, setAccepted] = useState(false)
  const [error, setError] = useTransient("", 10000)
  const quote = usePaymentQuote(api.customer, order.id, applied)
  const base = usePaymentQuote(api.customer, order.id)
  const shown = quote.data ?? base.data
  const [invoiceChoice, setInvoiceChoice] = useInvoiceChoice(guessGstState(order.deliveryPincode))
  const pay = useCustomerMutation(async (invoice: TaxInvoiceInput) =>
    completePayment(api.customer, await api.customer.payOrder(order.id, applied || null, true, invoice)))

  async function submit() {
    const invoice = readInvoiceChoice(invoiceChoice)
    if (typeof invoice === "string") { setError(invoice); return }
    if (!accepted) { setError("Accept the confirmed quantity and the terms to pay."); return }
    setError("")
    try {
      const payment = await payOnce(() => pay.mutateAsync(invoice))
      if (!payment) return // a second tap while the first payment is open
      if (payment.status === "Paid") notify.success(`Payment ${payment.code} received. Thank you.`)
      else if (payment.status === "Refunded") notify.info(payment.failureReason ?? "This was already paid; the extra payment is refunded.")
      else setError(payment.failureReason ?? "The payment did not go through. Try again.")
    } catch (caught) {
      if (caught instanceof PaymentCancelled) notify.info(caught.message)
      else if (caught instanceof PaymentFailed) setError(caught.message)
      else setError(fieldError(caught, "promoCode") ?? fieldError(caught, "invoice.gstin") ?? formError(caught))
    }
  }

  if (!shown) return base.isError ? <LoadError error={base.error} retry={() => void base.refetch()} /> : <Loading label="your quote" />
  return <>
    <p>Confirmed quantity: <strong>{shown.confirmedQuantity} {shown.confirmedQuantity === 1 ? "sheet" : "sheets"}</strong>{shown.confirmedQuantity !== order.quantity ? ` (you asked for ${order.quantity})` : ""}. Delivery in <strong>{shown.deliveryDays} days</strong>.</p>
    <dl className="pay-summary">
      <div><dt>Order total</dt><dd>{money(shown.total, shown.currency)}</dd></div>
      {shown.discount > 0 && <div><dt>Promo {shown.promoCode}</dt><dd>− {money(shown.discount, shown.currency)}</dd></div>}
      <div className="pay-total"><dt>To pay</dt><dd>{money(shown.payable, shown.currency)}</dd></div>
    </dl>
    <form className="form" noValidate onSubmit={event => { event.preventDefault(); setApplied(code.trim().toUpperCase()) }}>
      <div className="form-field"><label htmlFor="promo">Promo code</label><div className="promo-bar"><input id="promo" value={code} onChange={event => { const next = event.target.value; setCode(next); if (next.trim().toUpperCase() !== applied) setApplied("") }} placeholder="Enter code" /><button type="submit" className="btn-outline">Apply</button></div>
        {applied && quote.isError && <p className="form-error" role="alert">{fieldError(quote.error, "promoCode") ?? formError(quote.error)}</p>}
        {applied && quote.data?.promoCode && <p className="tiny">Code {quote.data.promoCode} applied.</p>}
        {!!base.data?.offers.length && <div className="offer-list" role="group" aria-label="Offers for this design">
          <p className="offer-heading">Offers for this design</p>
          {base.data.offers.map(offer => {
            const on = applied === offer.code.toUpperCase() && !quote.isError
            const title = discountLabel(offer.discountType === "Percentage" ? "Percentage" : "Amount", offer.discountValue)
            return <button key={offer.code} type="button" className="offer-card" aria-pressed={on} onClick={() => { if (on) { setCode(""); setApplied("") } else { setCode(offer.code); setApplied(offer.code.toUpperCase()) } }}>
              <span className="offer-icon"><Icon name={on ? "Check" : "BadgePercent"} size={18} /></span>
              <span className="offer-text"><strong>{offer.code}</strong><span>{[title, offer.condition, `Valid till ${day(offer.validTill)}`].filter(Boolean).join(" · ")}</span></span>
              <span className="offer-action">{on ? "Applied" : "Apply"}</span>
            </button>
          })}
        </div>}
      </div>
    </form>
    <TaxInvoiceFields id="pay-invoice" choice={invoiceChoice} onChange={setInvoiceChoice} />
    <label className="choice-row"><input type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} /><span>I accept the confirmed quantity, price and the <a className="text-link" href="#help">terms</a></span></label>
    <FormError message={error} />
    <div className="stack" style={{ marginTop: 20 }}><button type="button" className="btn" disabled={pay.isPending || (!!applied && quote.isError)} onClick={() => void submit()}>{pay.isPending ? "Opening payment…" : `Pay ${money(shown.payable, shown.currency)} online`}</button></div>
    <p className="tiny muted">Secure payment by card or UPI. Prices include GST; your tax invoice is ready right after you pay.</p>
  </>
}

export function OrderPage({ place }: { place: Place }) {
  const api = useApi()
  const customer = useCustomer()
  const order = useCustomerOrder(api.customer, customer.signedIn ? place.segments[0] : undefined)
  if (!customer.signedIn) return <SignInFirst title="Your order" body="Sign in to track this order." />
  if (order.isPending) return <section className="wrap section"><Loading label="the order" /></section>
  if (order.isError) return <section className="wrap section"><LoadError error={order.error} retry={() => void order.refetch()} /></section>
  const o = order.data
  const reached = stepIndex(o.status)
  const when = (status: OrderStatus) => (status === "Placed" ? o.placedAtUtc : o.history.find(item => item.to === status)?.atUtc)
  return <section className="wrap section">
    <a className="text-link back-link" href="#orders"><Icon name="ArrowLeft" size={16} /> All orders</a>
    <div className="eyebrow" style={{ marginTop: 28 }}>Order {o.code}</div>
    <h1>{orderStatusLabel(o)}.</h1>
    <div className="cart-layout" style={{ marginTop: 28 }}>
      <div className="panel">
        <h2>Track your order</h2>
        <p>{o.status === "Placed" && o.needsReconfirmation ? `Your confirmation was not paid within the allowed days, so ${o.route === "Dealer" ? "the dealer" : "the company"} must confirm the stock again. Your order stays here.` : o.status === "Placed" ? `Waiting for ${o.route === "Dealer" ? "the dealer" : "the company"} to confirm the quantity, price and delivery days.` : `Last update ${day(o.statusChangedAtUtc)}.`}</p>
        <ol className="timeline">{steps.map((step, index) => {
          const done = reached >= index
          const at = when(step.status)
          return <li key={step.status} className={done ? "done" : ""}><span className="timeline-mark"><Icon name={done ? "Check" : "Circle"} size={18} /></span><div><strong>{step.label}</strong><p>{step.status === "Confirmed" && o.confirmedQuantity !== null ? `Confirmed ${o.confirmedQuantity} sheets${o.deliveryDays !== null ? ` · delivery in ${o.deliveryDays} days` : ""}${at ? ` · ${day(at)}` : ""}` : at && done ? day(at) : "Pending"}</p></div></li>
        })}</ol>
        <h3>Design</h3>
        <p><a className="text-link" href={`#product/${o.productId}`}>{o.productName}</a> · {o.designCode}{o.brandName ? ` · ${o.brandName}` : ""}{o.finish ? ` · ${o.finish}` : ""}<br />Requested {o.quantity} sheets{o.confirmedQuantity !== null ? ` · Confirmed ${o.confirmedQuantity} sheets` : ""}</p>
        <h3>Delivery address</h3>
        <p>{o.recipientName}{o.recipientMobile ? ` · ${o.recipientMobile}` : ""}<br />{o.deliveryAddress} {o.deliveryPincode}</p>
        <p className="tiny">{o.challanUrl ? <a className="text-link" href={o.challanUrl} target="_blank" rel="noopener noreferrer"><Icon name="FileText" size={16} /> Delivery challan</a> : "Delivery challan: available once the order is out for delivery"}</p>
        <a className="text-link" href="#help">Get help</a>
      </div>
      <aside className="panel">
        <h2>Next step</h2>
        {o.status === "Placed" && o.needsReconfirmation && <p>The stock may have changed since the last confirmation, so we asked {o.route === "Dealer" ? "the dealer" : "the company"} to confirm again. We'll notify you, and you can pay here once it is confirmed.</p>}
        {o.status === "Placed" && !o.needsReconfirmation && <p>The dealer confirms the available quantity and delivery days. We'll notify you, and you can pay here.</p>}
        {o.status === "Confirmed" && o.awaiting === "Customer" && o.confirmationExpiresAtUtc && <p className="tiny muted">The confirmed stock is kept for you until {day(o.confirmationExpiresAtUtc)}. After that the dealer confirms again.</p>}
        {o.status === "Confirmed" && o.awaiting === "Customer" && <PayPanel order={o} />}
        {o.status === "Confirmed" && o.awaiting !== "Customer" && <p>Your order is confirmed and being prepared.</p>}
        {(o.status === "PaymentDone" || o.status === "OutForDelivery") && <p>Paid {money(o.amountPaid ?? o.total, o.currency)}{o.promoCode ? ` with code ${o.promoCode}` : ""}. {o.status === "PaymentDone" ? "The dealer will dispatch it soon." : "It's on the way."}</p>}
        {o.status === "Delivered" && <><p>Delivered. We hope you love your new surfaces.</p><a className="btn-outline" href="#account?feedback=1">Share feedback</a></>}
        {o.amountPaid !== null && <InvoiceLink relatedId={o.id} />}
      </aside>
    </div>
  </section>
}
