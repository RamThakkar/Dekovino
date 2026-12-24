import {
  useBrands,
  useCategories,
  useClients,
  useECatalogues,
  useMarketingMutation,
  usePromotion,
  usePromotions,
  useProducts,
  type DiscountType,
  type Promotion,
  type PromotionInput,
  type PromotionKind,
  type PromotionState,
} from "@dekovino/api-client"
import { QueryState, isMoney, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import "@dekovino/portal-kit/catalogue-console.css"
import "@dekovino/portal-kit/feedback.css"
import "@dekovino/portal-kit/record-toolbar.css"
import { useState, type FormEvent } from "react"
import "./admin-console.css"
import { can } from "./permissions"
import { AccessRestricted, ConfirmRemove, Facts, formatDate, InputError, ListPager, optional, text, endDateMin, defaultEndDate, useClearOnChange, useHashPlace, useRun, type IconType, savedText, deletedText } from "./shared"

export interface PromotionConsoleProps {
  kind: PromotionKind
  Icon: IconType
  area?: "Admin" | "Designer"
  /** The app's hash for this screen (the admin app uses offers/ranges, the designer app promotions/ranges). */
  section?: string
}

const copy = {
  "promo-codes": { title: "Promo codes", one: "promo code", permission: "PromoCodes" as const, section: "offers" },
  "discounted-ranges": { title: "Discounted range", one: "discounted range", permission: "DiscountedRanges" as const, section: "ranges" },
}
const states: PromotionState[] = ["Active", "Expired"]
export const discountText = (type: DiscountType, value: number) => (type === "Percentage" ? `${value}%` : `₹${value.toLocaleString("en-IN")}`)

/**
 * Promo codes and discounted ranges on the API: search and filter, add one for a client's
 * product (category, brand, product and e-catalogue), edit, remove. A range always names its
 * e-catalogue. The status follows the expiry date. Follows SuperAdmin.PromoCodes.* or
 * SuperAdmin.DiscountedRanges.*.
 */
export function PromotionConsole({ kind, Icon, area = "Admin", section }: PromotionConsoleProps) {
  const labels = copy[kind]
  const api = useApi()
  const { user } = useSession()
  const canView = can(user, labels.permission)
  const canAdd = can(user, labels.permission, "Add")
  const canEdit = can(user, labels.permission, "Edit")
  const { run, error, setError } = useRun()
  const [editing, setEditing] = useState<Promotion | "new" | null>(null)
  const [removing, setRemoving] = useState(false)
  useClearOnChange(setError, editing, removing)
  const [status, setStatus] = useState("")
  const [clientId, setClientId] = useState("")
  const place = useHashPlace(section ?? labels.section, () => { setEditing(null); setRemoving(false); setError("") })
  const clients = useClients(api.partners, { pageSize: 100 })
  const listPage = useListPage({ resetOn: [status, clientId] })
  const promotions = usePromotions(api.marketing, kind, { search: listPage.search, ...listPage.page, ...(status ? { status: status as PromotionState } : {}), ...(clientId ? { clientId } : {}) })
  const promotion = usePromotion(api.marketing, kind, place.record || undefined)
  const save = useMarketingMutation(({ input, previous }: { input: PromotionInput; previous: Promotion | null }) =>
    previous ? api.marketing.updatePromotion(kind, previous.id, input) : api.marketing.createPromotion(kind, input))
  const remove = useMarketingMutation((id: string) => api.marketing.removePromotion(kind, id))

  if (!canView) return <AccessRestricted />

  function back() {
    if (editing) { setEditing(null); setError("") }
    else if (place.record) place.go()
    else location.hash = "overview"
  }

  async function submit(input: PromotionInput, previous: Promotion | null) {
    const saved = await run(() => save.mutateAsync({ input, previous }), result => `${savedText("Promotion", result.name, !!previous).slice(0, -1)} (${result.code}).`)
    if (saved.ok) { setEditing(null); place.go("", saved.value.id) }
  }

  const detail = place.record ? promotion.data : undefined
  return <section className="shared-catalogue feedback-console">
    <header className="catalogue-heading">
      <div>
        <p className="eyebrow">{area} / Promotions</p>
        <ModuleTitle Icon={Icon} onBack={back} label={place.record ? `Back to ${labels.title.toLowerCase()}` : "Back to dashboard"}>{labels.title}</ModuleTitle>
        <p>Manage product eligibility, discounts and expiry dates.</p>
      </div>
      {!place.record && !editing && canAdd && <button type="button" className="catalogue-button" onClick={() => { setEditing("new"); setError("") }}><Icon name="Plus" size={18} />{kind === "discounted-ranges" ? "Add range" : `Add ${labels.one}`}</button>}
    </header>
    {error && <p role="alert" className="catalogue-error">{error}</p>}

    {editing ? <PromotionForm kind={kind} Icon={Icon} editing={editing} busy={save.isPending} onError={setError}
        onSubmit={(input, previous) => void submit(input, previous)} onCancel={() => { setEditing(null); setError("") }} />
      : place.record ? <QueryState query={promotion} label={`the ${labels.one}`}>{() => detail && <article className="feedback-panel">
          <h2>{detail.name}</h2>
          <Facts label={`${labels.title} details`} facts={[
            ["Code", detail.code], ["Status", detail.status], ["Discount", discountText(detail.discountType, detail.discountValue)],
            ["Expiry date", formatDate(detail.validTill)], ["Client", detail.client.name ?? "Unknown"], ["Product category", detail.category.name ?? "Unknown"],
            ["Brand", detail.brand.name ?? "Unknown"], ["Product", detail.product.name ?? "Unknown"], ["E-catalogue", detail.catalogue?.name ?? "None"],
            ["Eligibility conditions", detail.condition ?? "None"], ["Updated", formatDate(detail.updatedAtUtc)],
          ]} />
          {canEdit && <div className="feedback-actions">
            <button type="button" className="catalogue-button" onClick={() => { setEditing(detail); setError("") }}><Icon name="Pencil" size={18} />Edit details</button>
            <button type="button" onClick={() => setRemoving(true)}><Icon name="Trash2" size={18} />Remove {labels.one}</button>
          </div>}
          {canEdit && removing && <ConfirmRemove name={detail.name} busy={remove.isPending} onCancel={() => setRemoving(false)}
            onConfirm={() => void run(() => remove.mutateAsync(detail.id), () => deletedText("Promotion", detail.name)).then(result => { if (result.ok) place.go() })} />}
        </article>}</QueryState>
      : <>
          <section className="record-toolbar" aria-label={`${labels.title} filters`}>
            <div className="record-toolbar-main catalogue-filters">
              <label>Search {labels.title.toLowerCase()}<input {...listPage.searchProps} placeholder="Name or code" /></label>
              <label>Status<SelectControl Icon={Icon} value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{states.map(value => <option key={value}>{value}</option>)}</SelectControl></label>
              <label>Client<SelectControl Icon={Icon} value={clientId} onChange={event => setClientId(event.target.value)}><option value="">All clients</option>{clients.data?.items.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}</SelectControl></label>
            </div>
          </section>
          <QueryState query={promotions} label={labels.title.toLowerCase()}>{page => <section aria-label={labels.title}>
            <p className="record-count" role="status">{page.totalCount} {labels.one}{page.totalCount === 1 ? "" : "s"}</p>
            {page.items.length ? <div className="feedback-records">{page.items.map(row => <button key={row.id} type="button" onClick={() => place.go("", row.id)}>
              <span><strong>{row.name}</strong><small>{[row.code, row.status, formatDate(row.validTill), discountText(row.discountType, row.discountValue), row.client.name, row.product.name].filter(Boolean).join(" · ")}</small></span>
              <Icon name="ChevronRight" size={18} />
            </button>)}</div> : <p>No matching {labels.title.toLowerCase()}. Change your search or add one.</p>}
            <ListPager list={listPage} total={page.totalCount} label={labels.title.toLowerCase()} busy={promotions.isPlaceholderData} />
          </section>}</QueryState>
        </>}
  </section>
}

function PromotionForm({ kind, Icon, editing, busy, onSubmit, onError, onCancel }: {
  kind: PromotionKind; Icon: IconType; editing: Promotion | "new"; busy: boolean
  onSubmit: (input: PromotionInput, previous: Promotion | null) => void; onError: (message: string) => void; onCancel: () => void
}) {
  const api = useApi()
  const current = editing === "new" ? null : editing
  const [scope, setScope] = useState({
    clientId: current?.client.id ?? "", categoryId: current?.category.id ?? "", brandId: current?.brand.id ?? "",
    productId: current?.product.id ?? "", catalogueId: current?.catalogue?.id ?? "",
  })
  const [discountType, setDiscountType] = useState<DiscountType>(current?.discountType ?? "Percentage")
  const clients = useClients(api.partners, { pageSize: 100 })
  const categories = useCategories(api.catalogue)
  const brands = useBrands(api.catalogue, scope.clientId || undefined)
  const products = useProducts(api.catalogue, scope.brandId ? scope.clientId : undefined, { categoryId: scope.categoryId, brandId: scope.brandId, pageSize: 100 })
  const catalogues = useECatalogues(api.catalogue, scope.brandId ? scope.clientId : undefined)
  const brandChoices = (brands.data?.items ?? []).filter(brand => brand.categories.some(category => category.id === scope.categoryId))
  const catalogueChoices = (catalogues.data?.items ?? []).filter(item => item.category?.id === scope.categoryId && item.brand?.id === scope.brandId)
  const range = kind === "discounted-ranges"
  // Choosing a level clears the levels under it (a brand belongs to a category, a product to a brand).
  const choose = (level: keyof typeof scope, value: string) => setScope(previous => {
    const order: (keyof typeof scope)[] = ["clientId", "categoryId", "brandId", "productId"]
    const next = { ...previous, [level]: value }
    if (level !== "catalogueId" && level !== "productId") for (const below of order.slice(order.indexOf(level) + 1)) next[below] = ""
    if (level !== "catalogueId" && level !== "productId") next.catalogueId = ""
    return next
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = Number(text(form, "discountValue"))
    const validTill = text(form, "validTill")
    try {
      if (!text(form, "name")) throw new InputError("Enter the offer name.")
      if (!scope.clientId || !scope.categoryId || !scope.brandId || !scope.productId) throw new InputError("Choose the client, product category, brand and product.")
      if (range && !scope.catalogueId) throw new InputError("Choose the e-catalogue of the range.")
      if (!isMoney(text(form, "discountValue")) || (discountType === "Percentage" && value > 100)) throw new InputError("A discount has at most 2 decimals, and a percentage is at most 100.")
      if (value <= 0) throw new InputError("Enter a discount of more than 0.")
      if (!validTill) throw new InputError("Choose the expiry date.")
      onError("")
      onSubmit({
        clientId: scope.clientId, name: text(form, "name"), discountType, discountValue: value, validTill, condition: optional(text(form, "condition")),
        categoryId: scope.categoryId, brandId: scope.brandId, productId: scope.productId, catalogueId: scope.catalogueId || null,
      }, current)
    } catch (caught) {
      if (!(caught instanceof InputError)) throw caught
      onError(caught.message)
    }
  }

  const select = (label: string, level: keyof typeof scope, items: { id: string; name: string }[], prompt: string, disabled = false) =>
    <label>{label}<SelectControl Icon={Icon} required={!label.includes("optional")} value={scope[level]} disabled={disabled} onChange={event => choose(level, event.target.value)}>
      <option value="">{prompt}</option>{items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </SelectControl></label>

  return <form className="feedback-panel feedback-grid" noValidate onSubmit={submit}>
    <label>Offer name<input name="name" required maxLength={150} defaultValue={current?.name ?? ""} /></label>
    <label>Discount type<SelectControl Icon={Icon} value={discountType} onChange={event => setDiscountType(event.target.value as DiscountType)}>
      <option value="Percentage">Percentage</option><option value="Amount">Amount (₹)</option>
    </SelectControl></label>
    <label>Discount value<input name="discountValue" inputMode="decimal" required defaultValue={current?.discountValue ?? ""} /></label>
    <label>Expiry Date<input name="validTill" type="date" required min={endDateMin(current?.validTill)} defaultValue={current?.validTill ?? defaultEndDate()} /></label>
    <fieldset className="full feedback-grid eligibility-group"><legend>Applies to</legend>
      {select("Client", "clientId", clients.data?.items ?? [], "Choose a client", !!current)}
      {select("Product Category", "categoryId", categories.data ?? [], scope.clientId ? "Choose a category" : "Choose the client first", !scope.clientId)}
      {select("Brand", "brandId", brandChoices.map(brand => ({ id: brand.id, name: `${brand.name} (${brand.code})` })), scope.categoryId ? (brandChoices.length ? "Choose a brand" : "No brand in this category") : "Choose the category first", !scope.categoryId)}
      <label>Catalogue<SelectControl Icon={Icon} required={range} value={scope.catalogueId} disabled={!scope.brandId} onChange={event => choose("catalogueId", event.target.value)}>
        <option value="">{scope.brandId ? (catalogueChoices.length ? (range ? "Choose the e-catalogue" : "Choose catalogue") : "No e-catalogue for this brand") : "Choose the brand first"}</option>
        {catalogueChoices.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </SelectControl><small>Choose a catalogue for the selected client, category and brand.</small></label>
    </fieldset>
    {select("Product", "productId", (products.data?.items ?? []).map(item => ({ id: item.id, name: `${item.name} (${item.designCode})` })), scope.brandId ? "Choose a product" : "Choose the brand first", !scope.brandId)}
    <p className="full promotion-scope-note">Select Client → Product Category → Brand, then Catalogue and Product.{current ? ` A ${copy[kind].one} stays with its client; add a new one for another client.` : ""}</p>
    <label>Eligibility conditions<textarea name="condition" maxLength={500} rows={2} defaultValue={current?.condition ?? ""} /></label>
    <div className="full feedback-actions">
      <button type="submit" className="catalogue-button" disabled={busy} aria-busy={busy}>{busy ? "Saving…" : "Save changes"}</button>
      <button type="button" onClick={onCancel}>Cancel</button>
    </div>
  </form>
}
