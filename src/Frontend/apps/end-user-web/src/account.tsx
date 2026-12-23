import {
  useAcknowledgeAllNotifications, useAcknowledgeNotification, useUnreadNotificationCount, useCustomerDesignRequests, useCustomerEnquiries, useCustomerMutation, useCustomerOrders, useMyNotifications, usePackagePurchases, useStorePackages, useWishlist,
  type CustomerAddress, type DesignRequest, type Enquiry, type Package, type TaxInvoiceInput, type WishlistItem,
} from "@dekovino/api-client"
import { FILE_RULES, fieldError, fileProblem, formError, isEmail, isPincode, useApi, useNotify, useListPage, useTransient, useClearOnChange } from "@dekovino/app-shell"
import { Pagination } from "@dekovino/portal-kit/Pagination"
import { useState, type FormEvent } from "react"
import { useCustomer } from "./customer"
import { RatingSheet } from "./recent"
import { AddressFields, orderStatusLabel, readAddress, SignInFirst } from "./orders"
import { InvoiceLink, readInvoiceChoice, TaxInvoiceFields, useInvoiceChoice } from "./invoices"
import { completePayment, PaymentCancelled, PaymentFailed, payOnce } from "./payments"
import { useRoomLookup } from "./my-rooms"
import { readVisuals } from "./rooms"
import { day, Empty, FormError, go, Icon, LoadError, Loading, money, Sheet, Title, usePagedRows, type Place } from "./ui"

const enquiryStatus: Record<Enquiry["status"], string> = { AwaitingClient: "Waiting for an answer", InReview: "Waiting for an answer", Answered: "Answered", Closed: "Closed" }
const designStatus: Record<DesignRequest["status"], string> = { New: "Received", Assigned: "Designer assigned", InProgress: "In progress", Delivered: "Delivered", Cancelled: "Cancelled" }

/** The "Account & support" card: on the account page and on Account details, so the same links are always at hand. */
function AccountSupport({ place }: { place?: Place }) {
  const customer = useCustomer()
  const [feedback, setFeedback] = useState(place?.query.get("feedback") === "1")
  const [rating, setRating] = useState(false)
  return <>
    <section className="space-section" aria-labelledby="space-support-title"><h2 id="space-support-title">Account & support</h2>
      <div className="space-support-links">
        {[["UserRound", "Account details", "#account-details"], ["History", "Recently viewed", "#recent"]].map(([icon, name, href]) => <a key={name} href={href}><Icon name={icon!} size={18} />{name}</a>)}
        <button type="button" className="space-feedback" onClick={() => customer.whenSignedIn(() => setRating(true))}><Icon name="Star" size={18} /> Rate your experience</button>
        {[["Bell", "Notifications", "#notifications"], ["CircleHelp", "Help", "#help"], ["ShieldCheck", "Data protection", "#help"]].map(([icon, name, href]) => <a key={name} href={href}><Icon name={icon!} size={18} />{name}</a>)}
        <button type="button" className="space-feedback" onClick={() => customer.whenSignedIn(() => setFeedback(true))}><Icon name="MessageSquare" size={18} /> Feedback</button>
      </div>
      {customer.signedIn
        ? <p><button type="button" className="btn-outline" onClick={() => void customer.signOut()}><Icon name="LogOut" size={16} /> Sign out</button></p>
        : <p><button type="button" className="text-link" onClick={customer.openSignIn}>Register or sign in</button> to continue with enquiries and orders.</p>}
    </section>
    {rating && customer.signedIn && <RatingSheet onClose={() => setRating(false)} />}
    {feedback && customer.signedIn && <FeedbackSheet onClose={() => { setFeedback(false); if (place?.query.has("feedback")) go("#account") }} />}
  </>
}

export function Account({ place }: { place: Place }) {
  const api = useApi()
  const customer = useCustomer()
  const wishlist = useWishlist(api.customer, customer.signedIn)
  const orders = useCustomerOrders(api.customer, customer.signedIn)
  const enquiries = useCustomerEnquiries(api.customer, customer.signedIn)
  const designs = useCustomerDesignRequests(api.customer, customer.signedIn)
  const visuals = readVisuals()
  const roomLookup = useRoomLookup()
  const saved = wishlist.data ?? []
  const latestOrder = orders.data?.items[0]
  const latestEnquiry = enquiries.data?.[0]
  const latestDesign = designs.data?.[0]

  const savedLink = (name: string, href: string, count: number, description: string, icon: string, previews: string[]) =>
    <a className={`space-saved-link${count > 0 ? " has-items" : ""}`} href={href}>
      <span className="space-saved-heading"><Icon name={icon} size={22} /><strong>{name}</strong><span className="space-count">{count}</span><Icon name="ChevronRight" size={20} /></span>
      <span className="space-saved-description">{description}</span>
      {previews.length > 0 && <span className="space-previews" aria-hidden="true">{previews.slice(0, 3).map((src, index) => <img key={`${src}-${index}`} src={src} alt="" loading="lazy" />)}</span>}
    </a>
  const activity = (name: string, href: string, icon: string, count: number | undefined, text: string) =>
    <a href={href}><Icon name={icon} size={22} /><span><strong>{name} <span className="space-count">{count ?? 0}</span></strong><small>{text}</small></span><Icon name="ChevronRight" size={20} /></a>

  return <section className="wrap section my-space">
    <Title back="#home">My space</Title>
    <p className="space-intro">{customer.profile?.name ? `Hello, ${customer.profile.name}. ` : ""}Find your saved ideas and pick up where you left off.</p>
    <section className="space-section" aria-labelledby="space-saved-title"><h2 id="space-saved-title">Saved ideas</h2><div className="space-saved-grid">
      {savedLink("Wishlist", "#saved", saved.length, saved.length ? "Revisit your saved products." : "Save products with the heart while you browse.", "Heart", saved.map(item => item.thumbnailUrl).slice(-3))}
      {savedLink("Saved visualizations", "#visuals", visuals.length, visuals.length ? "Return to your saved room designs." : "Save a room design from the visualizer.", "ScanEye", visuals.flatMap(item => { const image = roomLookup.find(item.roomId)?.image; return image ? [image] : [] }).slice(-3))}
    </div></section>
    <section className="space-section" aria-labelledby="space-activity-title"><h2 id="space-activity-title">Your activity</h2><div className="space-activity-list">
      {activity("Orders", "#orders", "Package", orders.data?.totalCount, latestOrder ? `Latest order ${latestOrder.code} · ${orderStatusLabel(latestOrder)}` : "No orders yet. Your orders and their status will appear here.")}
      {activity("Enquiries", "#enquiries", "MessageCircle", enquiries.data?.length, latestEnquiry ? `Latest enquiry ${latestEnquiry.code} · ${enquiryStatus[latestEnquiry.status]}` : "No enquiries yet. Ask a question from a product page.")}
      {activity("Custom designs", "#custom", "Palette", designs.data?.length, latestDesign ? `Latest request ${latestDesign.code} · ${designStatus[latestDesign.status]}` : "Get a designer to plan your room with our surfaces.")}
    </div></section>
    <AccountSupport place={place} />
  </section>
}

export function FeedbackSheet({ onClose }: { onClose: () => void }) {
  const api = useApi()
  const notify = useNotify()
  const [error, setError] = useTransient("", 10000)
  const send = useCustomerMutation(({ topic, note }: { topic: string; note: string }) => api.customer.sendFeedback(topic, note))
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const note = String(form.get("note") ?? "").trim()
    if (note.length < 5) { setError("Write at least 5 characters so we can help."); return }
    try {
      await send.mutateAsync({ topic: String(form.get("topic")), note })
      notify.success("Thank you. Your feedback was sent.")
      onClose()
    } catch (caught) { setError(fieldError(caught, "note") ?? formError(caught)) }
  }
  return <Sheet title="Share feedback" onClose={onClose}>
    <form className="form" noValidate onSubmit={event => void submit(event)}>
      <div className="form-field"><label htmlFor="feedback-topic">About</label><select id="feedback-topic" name="topic">{["Website", "Order", "Delivery", "Product", "Other"].map(item => <option key={item}>{item}</option>)}</select></div>
      <div className="form-field"><label htmlFor="feedback-note">Your feedback</label><textarea id="feedback-note" name="note" maxLength={1000} /></div>
      <FormError message={error} />
      <button type="submit" className="btn" disabled={send.isPending} aria-busy={send.isPending}>{send.isPending ? "Sending…" : "Send feedback"}</button>
    </form>
  </Sheet>
}

function AddressSheet({ address, onClose }: { address?: CustomerAddress; onClose: () => void }) {
  const api = useApi()
  const customer = useCustomer()
  const notify = useNotify()
  const [error, setError] = useTransient("", 10000)
  const save = useCustomerMutation((input: ReturnType<typeof readAddress>) => {
    if (typeof input === "string") throw new Error(input)
    return address ? api.customer.updateAddress(address.id, input) : api.customer.addAddress(input)
  })
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = readAddress(new FormData(event.currentTarget))
    if (typeof input === "string") { setError(input); return }
    try {
      const before = customer.profile?.addresses.length ?? 0
      const profile = await save.mutateAsync(input)
      notify.success(address ? "Address updated." : profile.addresses.length > before ? "Address added." : "This address was already saved.")
      onClose()
    } catch (caught) { setError(formError(caught)) }
  }
  return <Sheet title={address ? "Edit address" : "Add an address"} onClose={onClose}>
    <form className="form" noValidate onSubmit={event => void submit(event)}>
      <AddressFields prefix="address" address={address} withLabel />
      <label className="choice-row" style={{ marginBottom: 16 }}><input type="checkbox" name="isDefault" defaultChecked={address?.isDefault ?? false} /><span>Use as my default address</span></label>
      <FormError message={error} />
      <button type="submit" className="btn" disabled={save.isPending} aria-busy={save.isPending}>{save.isPending ? "Saving…" : "Save address"}</button>
    </form>
  </Sheet>
}

export function AccountDetails() {
  const api = useApi()
  const notify = useNotify()
  const customer = useCustomer()
  const profile = customer.profile
  const [error, setError] = useTransient("", 10000)
  const [editing, setEditing] = useState<CustomerAddress | "new" | null>(null)
  useClearOnChange(setError, editing)
  const [dataRequest, setDataRequest] = useState<"Copy" | "Delete" | null>(null)
  const [confirmText, setConfirmText] = useState("")
  const [downloading, setDownloading] = useState(false)
  const update = useCustomerMutation(({ name, email }: { name: string; email: string | null }) => api.customer.updateProfile(name, email))
  const remove = useCustomerMutation((id: string) => api.customer.removeAddress(id))
  const request = useCustomerMutation(({ kind, note }: { kind: "Copy" | "Delete"; note: string | null }) => api.customer.requestData(kind, note))

  if (!customer.signedIn) return <section className="wrap section account-details-page"><Title back="#account" previous={false}>Account details</Title><div className="panel account-profile"><h2>Keep your plans together.</h2><p>Register or sign in to continue with enquiries and orders.</p><button type="button" className="btn" onClick={customer.openSignIn}>Register or sign in</button></div><AccountSupport /></section>
  if (!profile) return <section className="wrap section"><Loading label="your account" /></section>

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get("name") ?? "").trim()
    const email = String(form.get("email") ?? "").trim()
    if (!name) { setError("Enter your name."); return }
    if (email && !isEmail(email)) { setError("Enter a valid email, or leave it empty."); return }
    setError("")
    try { await update.mutateAsync({ name, email: email || null }); notify.success("Your details are saved.") } catch (caught) { setError(fieldError(caught, "email") ?? fieldError(caught, "name") ?? formError(caught)) }
  }

  async function downloadData() {
    setDownloading(true)
    try {
      const file = await api.customer.exportData()
      const link = document.createElement("a")
      link.href = URL.createObjectURL(file); link.download = "my-dekovino-data.json"
      document.body.append(link); link.click(); link.remove()
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
      notify.success("Your data file is downloaded.")
    } catch (caught) { notify.error(caught) } finally { setDownloading(false) }
  }

  async function sendDataRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!dataRequest) return
    const note = String(new FormData(event.currentTarget).get("note") ?? "").trim()
    try {
      await request.mutateAsync({ kind: dataRequest, note: note || null })
      notify.success(dataRequest === "Copy" ? "We'll send a copy of your data to you." : "Your deletion request was sent. We'll confirm before anything is removed.")
      setDataRequest(null); setConfirmText("")
    } catch (caught) { notify.error(caught) }
  }

  return <section className="wrap section account-details-page">
    <Title back="#account" previous={false}>Account details</Title>
    <form className="panel form account-profile" noValidate onSubmit={event => void saveProfile(event)} style={{ maxWidth: 820 }}>
      <h2>Your details</h2>
      <p>Mobile {profile.mobile} · Terms accepted {day(profile.termsAcceptedAtUtc)}</p>
      <div className="form-grid">
        <div className="form-field"><label htmlFor="profile-name">Name</label><input id="profile-name" name="name" autoComplete="name" maxLength={200} defaultValue={profile.name ?? ""} /></div>
        <div className="form-field"><label htmlFor="profile-email">Email</label><input id="profile-email" name="email" type="email" autoComplete="email" maxLength={256} defaultValue={profile.email ?? ""} /></div>
      </div>
      <FormError message={error} />
      <button type="submit" className="btn" disabled={update.isPending} aria-busy={update.isPending}>{update.isPending ? "Saving…" : "Save details"}</button>
    </form>
    <div className="panel" style={{ maxWidth: 820, marginTop: 20 }}>
      <div className="section-head" style={{ marginBottom: 12 }}><h2>Addresses</h2><button type="button" className="btn-outline" onClick={() => setEditing("new")}><Icon name="Plus" size={16} /> Add address</button></div>
      {profile.addresses.length ? profile.addresses.map(address => <div key={address.id} className="address-row">
        <p><strong>{address.label ?? address.recipientName}</strong>{address.isDefault && <> <span className="tag">Default</span></>}<br />{address.recipientName} · {address.recipientMobile}<br />{address.line}{address.city ? `, ${address.city}` : ""}{address.state ? `, ${address.state}` : ""} {address.pincode}</p>
        <div className="stack"><button type="button" className="btn-outline" onClick={() => setEditing(address)}><Icon name="Pencil" size={16} /> Edit</button><button type="button" className="btn-outline" disabled={remove.isPending} aria-busy={remove.isPending && remove.variables === address.id} onClick={() => void remove.mutateAsync(address.id).then(() => notify.success("Address removed."), caught => notify.error(caught))}><Icon name="Trash2" size={16} /> Remove</button></div>
      </div>) : <p>No address saved yet. Add one now or at checkout.</p>}
    </div>
    <div className="panel" style={{ maxWidth: 820, marginTop: 20 }}>
      <h2>Your data and privacy</h2>
      <p>You decide what we keep. We use your mobile number to sign you in and to send updates about your orders. We never sell your data.</p>
      <div className="privacy-row">
        <p><strong>Get a copy of my data</strong><br />Your details, addresses, orders, payments, enquiries and custom designs, in one file you can download now.</p>
        <div><button type="button" className="btn-outline" disabled={downloading} onClick={() => void downloadData()}>{downloading ? "Preparing…" : "Download my data"}</button></div>
      </div>
      <div className="privacy-row">
        <p><strong>Delete my account and data</strong><br />Your name, mobile number, email, addresses, saved designs, rooms and room photos are erased. Orders and invoices are kept, without your personal details, because tax law requires it. This cannot be undone.</p>
        <div><button type="button" className="btn-outline btn-danger-outline" onClick={() => setDataRequest("Delete")}>Delete my account</button></div>
      </div>
      <p className="privacy-note">Your request goes to our team, who confirm with you before anything is removed.</p>
    </div>
    <div style={{ maxWidth: 820, marginTop: 20 }}><AccountSupport /></div>
    {editing && <AddressSheet address={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    {dataRequest && <Sheet title={dataRequest === "Copy" ? "Request a copy of your data" : "Request account deletion"} onClose={() => { setDataRequest(null); setConfirmText("") }}>
      <form className="form" onSubmit={event => void sendDataRequest(event)}>
        {dataRequest === "Delete" && <p>This erases your account and personal data. Orders and invoices stay, without your personal details. To go ahead, type <strong>DELETE</strong> below.</p>}
        {dataRequest === "Delete" && <div className="form-field"><label htmlFor="data-confirm">Type DELETE to confirm</label><input id="data-confirm" autoComplete="off" value={confirmText} onChange={event => setConfirmText(event.target.value)} /></div>}
        <div className="form-field"><label htmlFor="data-note">Note (optional)</label><textarea id="data-note" name="note" maxLength={1000} /></div>
        <button type="submit" className="btn" disabled={request.isPending || (dataRequest === "Delete" && confirmText.trim().toUpperCase() !== "DELETE")}>{request.isPending ? "Sending…" : dataRequest === "Delete" ? "Delete my account" : "Send request"}</button>
      </form>
    </Sheet>}
  </section>
}

function SavedCard({ item }: { item: WishlistItem }) {
  const customer = useCustomer()
  return <article className="product-card">
    <a className="product-image" href={`#product/${item.productId}?return=%23saved`}><img src={item.thumbnailUrl} alt={`${item.name} · ${item.designCode}`} loading="lazy" /></a>
    <button type="button" className="icon-button card-heart" aria-label={`Remove ${item.name} from wishlist`} aria-pressed="true" onClick={() => customer.toggleSaved(item.productId, item.name)}><Icon name="Heart" /></button>
    <div className="product-body">
      <span className="tag">{item.brandName} · {item.designCode}</span>
      <h3><a href={`#product/${item.productId}?return=%23saved`}>{item.name}</a></h3>
      <p>{item.isAvailable ? "Price on request" : "No longer available"} · Saved {day(item.addedAtUtc)}</p>
      <div className="product-actions"><a className="btn-outline" href={`#product/${item.productId}?return=%23saved`}>Details</a><a className="text-link" href={`#visualizer/${item.productId}?return=%23saved`}><Icon name="ScanEye" size={16} /> View in visualiser</a></div>
    </div>
  </article>
}

export function Saved() {
  const api = useApi()
  const customer = useCustomer()
  const wishlist = useWishlist(api.customer, customer.signedIn)
  const paged = usePagedRows(wishlist.data ?? [], "saved designs")
  if (!customer.signedIn) return <SignInFirst eyebrow="Your wishlist" heading="Saved designs" title="Keep an idea for later." body="Sign in to save designs to your wishlist." />
  return <section className="wrap section">
    <div className="eyebrow">Your wishlist</div><Title back="#account">Saved designs</Title>
    {wishlist.isPending ? <Loading label="your wishlist" /> : wishlist.isError ? <LoadError error={wishlist.error} retry={() => void wishlist.refetch()} />
      : wishlist.data.length ? <><div className="grid">{paged.rows.map(item => <SavedCard key={item.productId} item={item} />)}</div>{paged.pager}</>
        : <Empty icon="Heart" title="Keep an idea for later." body="Save any design to see it here."><a className="btn" href="#categories">Product categories</a></Empty>}
  </section>
}

export function Enquiries() {
  const api = useApi()
  const customer = useCustomer()
  const enquiries = useCustomerEnquiries(api.customer, customer.signedIn)
  const paged = usePagedRows(enquiries.data ?? [], "enquiries")
  if (!customer.signedIn) return <SignInFirst eyebrow="My enquiries" heading="Questions, kept together" title="No enquiries yet." body="Sign in to see your questions and their answers." />
  return <section className="wrap section">
    <div className="eyebrow">My enquiries</div><Title back="#account">Questions, kept together</Title>
    {enquiries.isPending ? <Loading label="enquiries" /> : enquiries.isError ? <LoadError error={enquiries.error} retry={() => void enquiries.refetch()} />
      : enquiries.data.length ? <>{paged.rows.map(enquiry => <article key={enquiry.id} className="panel order-card">
        <span className="tag"><Icon name="MessageCircle" size={15} /> {enquiryStatus[enquiry.status]}</span>
        <h2 style={{ fontSize: "1.5rem", margin: "12px 0" }}>Enquiry {enquiry.code}</h2>
        <p><strong>{enquiry.productName ?? enquiry.subject}</strong> · {enquiry.client.name ?? "DEKOVINO"} · {day(enquiry.raisedAtUtc)}</p>
        <p>{enquiry.question}</p>
        {enquiry.answer && <div className="notice"><strong>Answer{enquiry.answeredAtUtc ? ` · ${day(enquiry.answeredAtUtc)}` : ""}</strong><p style={{ margin: "6px 0 0" }}>{enquiry.answer}</p></div>}
        {enquiry.productId && <p style={{ marginTop: 14 }}><a className="btn-outline" href={`#product/${enquiry.productId}`}>View design</a></p>}
      </article>)}{paged.pager}</>
        : <Empty icon="MessageCircle" title="No enquiries yet." body="Open a design and ask a question about it."><a className="btn" href="#categories">Product categories</a></Empty>}
  </section>
}

/** Custom room designs: buy a design package, then send the room photo and brief to a designer. */
export function CustomDesigns() {
  const api = useApi()
  const notify = useNotify()
  const customer = useCustomer()
  const packages = useStorePackages(api.store)
  const purchases = usePackagePurchases(api.customer, customer.signedIn)
  const requests = useCustomerDesignRequests(api.customer, customer.signedIn)
  const [error, setError] = useTransient("", 10000)
  const [requesting, setRequesting] = useState(false)
  const [buying, setBuying] = useState<Package | null>(null)
  const raise = useCustomerMutation(async ({ packageId, title, brief, file }: { packageId: string; title: string; brief: string | null; file: File | null }) =>
    api.customer.requestDesign({ packageId, title, brief, referenceImageUploadKey: file ? await api.files.upload("design-reference", file) : null }))
  const usable = (purchases.data ?? []).filter(item => item.isUsable)
  const packagePages = usePagedRows(packages.data ?? [], "design packages")
  const purchasePages = usePagedRows(purchases.data ?? [], "your packages")
  const requestPages = usePagedRows(requests.data ?? [], "design requests")

  const purchase = (item: Package) => customer.whenSignedIn(() => setBuying(item))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const title = String(form.get("title") ?? "").trim()
    const file = form.get("reference")
    const image = file instanceof File && file.size ? file : null
    if (!title) { setError("Give your room a short title, like \"Master bedroom wardrobe\"."); return }
    if (image && fileProblem(image, FILE_RULES.image)) { setError("Choose a JPEG, PNG or WebP photo up to 12 MB."); return }
    setError("")
    try {
      const created = await raise.mutateAsync({ packageId: String(form.get("packageId")), title, brief: String(form.get("brief") ?? "").trim() || null, file: image })
      notify.success(`Request ${created.code} sent. A designer will pick it up soon.`)
      setRequesting(false)
    } catch (caught) { setError(fieldError(caught, "packageId") ?? fieldError(caught, "title") ?? formError(caught)) }
  }

  return <section className="wrap section">
    <div className="eyebrow">Design service</div><Title back="#account">Your room, designed</Title>
    <p style={{ maxWidth: 720 }}>Send a photo of your room and a short brief. A DEKOVINO designer suggests surfaces from our brands and returns a designed picture of your room.</p>
    <h2 style={{ marginTop: 32 }}>Design packages</h2>
    {packages.isPending ? <Loading label="packages" /> : packages.isError ? <LoadError error={packages.error} retry={() => void packages.refetch()} />
      : packages.data.length ? <><div className="source-product-grid">{packagePages.rows.map(item => <article key={item.id} className="panel promotion-card">
        <span className="tag">Valid {item.validityDays} days</span><h3>{item.name}</h3>{item.description && <p>{item.description}</p>}<p><strong>{money(item.price, item.currency)}</strong></p>
        <button type="button" className="btn" onClick={() => purchase(item)}>Buy package</button>
      </article>)}</div>{packagePages.pager}</> : <p>No design packages are on offer right now.</p>}

    {customer.signedIn && <>
      <div className="section-head" style={{ marginTop: 40 }}><h2>Your packages</h2>{usable.length > 0 && <button type="button" className="btn" onClick={() => setRequesting(true)}><Icon name="ImagePlus" size={18} /> Request a design</button>}</div>
      {purchases.data?.length ? <>{purchasePages.rows.map(item => <article key={item.id} className="panel order-card">
        <span className="tag">{item.isUsable ? "Ready to use" : item.usedAtUtc ? `Used ${day(item.usedAtUtc)}` : "Expired"}</span>
        <h3 style={{ margin: "10px 0" }}>{item.packageName}</h3><p>Bought {day(item.purchasedAtUtc)} for {money(item.price, item.currency)} · Valid until {day(item.validUntil)}</p>
        <InvoiceLink relatedId={item.id} />
      </article>)}{purchasePages.pager}</> : <p>Buy a package to request a custom design.</p>}

      <h2 style={{ marginTop: 40 }}>Your design requests</h2>
      {requests.data?.length ? <>{requestPages.rows.map(item => <article key={item.id} className="panel order-card room-request-card">
        <span className="tag"><Icon name="Palette" size={15} /> {designStatus[item.status]}</span>
        <h3 style={{ margin: "10px 0" }}>{item.title} · {item.code}</h3>
        <p>Sent {day(item.raisedAtUtc)}{item.designer?.name ? ` · Designer ${item.designer.name}` : ""}</p>
        {item.brief && <p>{item.brief}</p>}
        {item.status === "Delivered" && item.hotspots.length > 0 && <p><a className="btn" href={`#visualizer?design=${item.id}&return=%23custom`}><Icon name="ScanEye" size={18} /> Try designs in your room</a>{item.looks.length > 0 && <span className="tiny muted"> · {item.looks.length} saved {item.looks.length === 1 ? "version" : "versions"}</span>}</p>}
        <div className="stack">
          {item.referenceImageUrl && <figure className="request-figure"><img className="request-image" src={item.referenceImageUrl} alt={`Your room photo for ${item.code}`} /><figcaption className="tiny muted">Your photo</figcaption></figure>}
          {item.resultImageUrl && <figure className="request-figure"><img className="request-image" src={item.resultImageUrl} alt={`Designed room for ${item.code}`} /><figcaption className="tiny"><a className="text-link" href={item.resultImageUrl} target="_blank" rel="noopener noreferrer" download>Download the design</a></figcaption></figure>}
        </div>
      </article>)}{requestPages.pager}</> : <p>No requests yet.</p>}
    </>}
    {!customer.signedIn && <p style={{ marginTop: 24 }}><button type="button" className="text-link" onClick={customer.openSignIn}>Sign in</button> to see your packages and requests.</p>}

    {buying && <BuyPackageSheet item={buying} onClose={() => setBuying(null)} />}

    {requesting && <Sheet title="Request a custom design" onClose={() => setRequesting(false)}>
      <form className="form" noValidate onSubmit={event => void submit(event)}>
        <div className="form-field"><label htmlFor="design-package">Package</label><select id="design-package" name="packageId">{usable.map(item => <option key={item.id} value={item.packageId}>{item.packageName} · valid until {day(item.validUntil)}</option>)}</select></div>
        <div className="form-field"><label htmlFor="design-title">Room or project</label><input id="design-title" name="title" maxLength={200} placeholder="Master bedroom wardrobe" /></div>
        <div className="form-field"><label htmlFor="design-brief">Brief (optional)</label><textarea id="design-brief" name="brief" maxLength={2000} placeholder="Colours you like, designs you saved, budget, timeline" /></div>
        <div className="form-field"><label htmlFor="design-reference">Room photo (optional)</label><input id="design-reference" name="reference" type="file" accept="image/jpeg,image/png,image/webp" /></div>
        <FormError message={error} />
        <button type="submit" className="btn" disabled={raise.isPending} aria-busy={raise.isPending}>{raise.isPending ? "Sending…" : "Send request"}</button>
      </form>
    </Sheet>}
  </section>
}

/** "Buy package": the price, the tax invoice choices, then the online payment. */
function BuyPackageSheet({ item, onClose }: { item: Package; onClose: () => void }) {
  const api = useApi()
  const notify = useNotify()
  const [choice, setChoice] = useInvoiceChoice()
  const [error, setError] = useTransient("", 10000)
  const buy = useCustomerMutation(async (invoice: TaxInvoiceInput) => completePayment(api.customer, await api.customer.buyPackage(item.id, invoice)))

  async function pay() {
    const invoice = readInvoiceChoice(choice)
    if (typeof invoice === "string") { setError(invoice); return }
    setError("")
    try {
      const payment = await payOnce(() => buy.mutateAsync(invoice))
      if (!payment) return // a second tap while the first payment is open
      if (payment.status === "Paid") { notify.success(`${item.name} is ready to use. Send your room details below.`); onClose() }
      else setError(payment.failureReason ?? "The payment did not go through. Try again.")
    } catch (caught) {
      if (caught instanceof PaymentCancelled) notify.info(caught.message)
      else if (caught instanceof PaymentFailed) setError(caught.message)
      else setError(fieldError(caught, "invoice.gstin") ?? formError(caught))
    }
  }

  return <Sheet title={`Buy ${item.name}`} onClose={onClose}>
    <p>{item.description ?? "A custom design by a DEKOVINO designer."} Valid {item.validityDays} days.</p>
    <dl className="pay-summary"><div className="pay-total"><dt>To pay (GST included)</dt><dd>{money(item.price, item.currency)}</dd></div></dl>
    <form className="form" noValidate onSubmit={event => { event.preventDefault(); void pay() }}>
      <TaxInvoiceFields id="package-invoice" choice={choice} onChange={setChoice} />
      <FormError message={error} />
      <button type="submit" className="btn" disabled={buy.isPending} aria-busy={buy.isPending}>{buy.isPending ? "Opening payment…" : `Pay ${money(item.price, item.currency)} online`}</button>
    </form>
  </Sheet>
}

export function Notifications() {
  const api = useApi()
  const customer = useCustomer()
  const list = useListPage()
  const notices = useMyNotifications(api.myNotifications, list.page)
  const acknowledge = useAcknowledgeNotification(api.myNotifications)
  const acknowledgeAll = useAcknowledgeAllNotifications(api.myNotifications)
  const notify = useNotify()
  const unread = useUnreadNotificationCount(api.myNotifications)
  // Only the notice being marked shows the spinner, not every "Mark as read" button.
  const marking = acknowledge.isPending ? acknowledge.variables : null
  if (!customer.signedIn) return <SignInFirst eyebrow="Updates" heading="Notifications" title="Nothing new yet." body="Sign in to see updates about your orders, enquiries and designs." />
  const link = (type: string | null, id: string | null) => {
    if (!id) return null
    if (type?.includes("Order")) return `#order/${id}`
    if (type?.includes("Enquiry")) return "#enquiries"
    if (type?.includes("Design") || type?.includes("Package")) return "#custom"
    return null
  }
  return <section className="wrap section">
    <div className="eyebrow">Updates</div><Title back="#account">Notifications</Title>
    {notices.isPending ? <Loading label="notifications" /> : notices.isError ? <LoadError error={notices.error} retry={() => void notices.refetch()} />
      : notices.data.items.length ? <>
        {unread > 1 && <div className="notice-toolbar"><button type="button" className="btn-outline" disabled={acknowledgeAll.isPending} aria-busy={acknowledgeAll.isPending}
          onClick={() => acknowledgeAll.mutate(undefined, { onSuccess: count => notify.success(`${count} ${count === 1 ? "notification" : "notifications"} marked as read.`) })}><Icon name="Check" size={16} /> Mark all as read ({unread})</button></div>}
        {notices.data.items.map(notice => {
        const href = link(notice.relatedType, notice.relatedId)
        return <div key={notice.id} className={`panel order-card ${notice.acknowledgedAtUtc ? "" : "is-unread"}`}>
          <strong><Icon name="Bell" size={18} /> {notice.subject}</strong>
          <p>{notice.text}</p>
          <p className="tiny muted">{day(notice.createdAtUtc)}</p>
          <div className="stack">
            {href && <a className="btn" href={href} onClick={() => !notice.acknowledgedAtUtc && acknowledge.mutate(notice.id)}>Open</a>}
            {!notice.acknowledgedAtUtc && <button type="button" className="btn-outline" disabled={marking === notice.id} aria-busy={marking === notice.id} onClick={() => acknowledge.mutate(notice.id)}><Icon name="Check" size={16} /> Mark as read</button>}
          </div>
        </div>
      })}
        <Pagination label="notifications" pageNumber={list.pageNumber} pageSize={list.pageSize} totalCount={notices.data.totalCount} onPage={page => { list.setPage(page); scrollTo({ top: 0 }) }} onPageSize={list.setPageSize} busy={notices.isPlaceholderData} /></>
      : <Empty icon="Bell" title="All quiet for now." body="Order, enquiry and design updates will appear here." />}
  </section>
}

export function Help() {
  const customer = useCustomer()
  const [feedback, setFeedback] = useState(false)
  return <section className="wrap section">
    <div className="eyebrow">Help and data protection</div><Title back="#home">How it works</Title>
    <div className="panel" style={{ maxWidth: 800 }}>
      <h2>Ordering</h2>
      <p>Add designs to your cart and place an order request. The dealer serving your pincode (or DEKOVINO directly) confirms the quantity, price and delivery days. You then pay online with card or UPI, and track the delivery here.</p>
      <h2>Prices</h2>
      <p>Prices depend on the size, finish and quantity, so every order is quoted before you pay. Promo codes are applied at payment.</p>
      <h2>Terms and conditions</h2>
      <p>Orders are confirmed by the dealer before payment. Colours and finishes on screen and in the visualizer are a guide; check them with a physical sample. Delivery dates are the dealer's estimate.</p>
      <h2>Your data</h2>
      <p>We use your mobile number to sign you in and to send updates about your orders. You can ask for a copy of your data, or for its deletion, from <a className="text-link" href="#account-details">Account details</a>.</p>
      <div className="stack"><a className="btn" href="#designs">Browse designs</a><button type="button" className="btn-outline" onClick={() => customer.whenSignedIn(() => setFeedback(true))}>Share feedback</button></div>
    </div>
    {feedback && <FeedbackSheet onClose={() => setFeedback(false)} />}
  </section>
}

/** The delivery pincode, kept in this browser. */
export function PinSheet({ onClose }: { onClose: () => void }) {
  const notify = useNotify()
  const customer = useCustomer()
  const [error, setError] = useTransient("", 10000)
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const pin = String(new FormData(event.currentTarget).get("pin") ?? "").trim()
    if (!isPincode(pin)) { setError("Enter a 6-digit pincode (it doesn't start with 0)."); return }
    setBusy(true); setError("")
    try {
      customer.setPin(pin)
      notify.success(`Delivery pincode ${pin} saved.`)
      onClose()
    } catch (caught) { setError(fieldError(caught, "code") ?? formError(caught)); setBusy(false) }
  }
  return <Sheet title="Delivery pincode" onClose={onClose}>
    <form className="form" noValidate onSubmit={event => void submit(event)}>
      <p className="auth-intro">Enter your pincode to check delivery from a dealer near you.</p>
      <div className="form-field"><label htmlFor="pin-input">Pincode</label><input id="pin-input" name="pin" data-digits="pincode" inputMode="numeric" maxLength={6} autoComplete="postal-code" defaultValue={customer.pin} /></div>
      <FormError message={error} />
      <button type="submit" className="btn" disabled={busy} aria-busy={busy}>{busy ? "Checking…" : "Save pincode"}</button>
    </form>
  </Sheet>
}
