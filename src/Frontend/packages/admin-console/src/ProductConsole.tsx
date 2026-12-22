import {
  useBrands,
  useCatalogueMutation,
  useCategories,
  useClient,
  useProduct,
  useProductGroups,
  type DiscountType,
  type Product,
  type ProductInput,
  type PublicationStatus,
} from "@dekovino/api-client"
import { FILE_RULES, QueryState, fileProblem, isMoney, useApi, useSession } from "@dekovino/app-shell"
import { CheckboxDropdown } from "@dekovino/portal-kit/CheckboxDropdown"
import { FileUpload } from "@dekovino/portal-kit/FileUpload"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import "@dekovino/portal-kit/catalogue-console.css"
import "@dekovino/portal-kit/feedback.css"
import "@dekovino/portal-kit/record-toolbar.css"
import { useState, type FormEvent } from "react"
import "./admin-console.css"
import { can } from "./permissions"
import { BrandDirectory, CategoryDirectory, ImportProducts, ProductLibrary, useProductPlace } from "./ProductLibrary"
import { AccessRestricted, ClientDirectory, ConfirmRemove, Facts, formatDate, InputError, optional, text, useRun, type IconType, useClearOnChange, savedText, deletedText } from "./shared"

export interface ProductConsoleProps {
  Icon: IconType
  /** Shown in the eyebrow: whose app this is. */
  area?: "Admin" | "Designer"
}

const statuses: PublicationStatus[] = ["Published", "Draft"]
/** The form's fields; the image files are uploaded when the product is saved. */
type ProductFields = Omit<ProductInput, "imageUploadKey" | "thumbnailUploadKey" | "fullSheetUploadKey">
type ProductFiles = { image: File | null; thumbnail: File | null; fullSheet: File | null }

/**
 * Products on the API, as in the approved design: choose a client, a category and a brand, then
 * browse the brand's designs (surface groups, search, status, sort, gallery or list), add one
 * with its image, import many from a CSV, edit or remove one. Shared by the Super Admin and
 * designer apps; what a user may do follows SuperAdmin.Products.*.
 */
export function ProductConsole({ Icon, area = "Admin" }: ProductConsoleProps) {
  const api = useApi()
  const { user } = useSession()
  const canView = can(user, "Products")
  const canAdd = can(user, "Products", "Add")
  const canEdit = can(user, "Products", "Edit")
  const { run, error, setError } = useRun()
  const [editing, setEditing] = useState<Product | "new" | null>(null)
  const [importing, setImporting] = useState(false)
  const [removing, setRemoving] = useState(false)
  useClearOnChange(setError, editing, importing, removing)
  const place = useProductPlace(() => { setEditing(null); setImporting(false); setRemoving(false); setError("") })

  const client = useClient(api.partners, place.client || undefined)
  const product = useProduct(api.catalogue, place.record || undefined)
  const categories = useCategories(api.catalogue)
  const brands = useBrands(api.catalogue, place.client || undefined)
  const category = categories.data?.find(c => c.id === place.category)
  const brand = brands.data?.items.find(b => b.id === place.brand)

  const save = useCatalogueMutation(async ({ fields, files, previous }: { fields: ProductFields; files: ProductFiles; previous: Product | null }) => {
    const upload = (file: File | null) => file ? api.files.upload("product-image", file) : Promise.resolve(null)
    const input: ProductInput = { ...fields, imageUploadKey: await upload(files.image), thumbnailUploadKey: await upload(files.thumbnail), fullSheetUploadKey: await upload(files.fullSheet) }
    return previous ? api.catalogue.updateProduct(previous.id, input) : api.catalogue.createProduct(place.client, input)
  })
  const remove = useCatalogueMutation((id: string) => api.catalogue.removeProduct(id))

  if (!canView) return <AccessRestricted />

  const owner = client.data
  const scope = { client: place.client, category: place.category, brand: place.brand }
  function back() {
    if (editing || importing) { setEditing(null); setImporting(false); setError("") }
    else if (place.record) place.go(scope)
    else if (place.brand) place.go({ client: place.client, category: place.category })
    else if (place.category) place.go({ client: place.client })
    else if (place.client) place.go()
    else location.hash = "overview"
  }

  async function submit(fields: ProductFields, files: ProductFiles, previous: Product | null) {
    const saved = await run(() => save.mutateAsync({ fields, files, previous }), result => savedText("Product", result.name, !!previous))
    if (saved.ok) {
      setEditing(null)
      place.go({ client: place.client, category: saved.value.category?.id ?? place.category, brand: saved.value.brand?.id ?? place.brand, record: saved.value.id })
    }
  }

  const atLibrary = !!(place.client && place.category && place.brand && !place.record)
  const title = place.record ? product.data?.name ?? "Product"
    : brand ? `${brand.name} products` : category ? `${category.name} brands` : owner ? `${owner.name} categories` : "Clients"
  const description = place.record ? "Product details." : brand && category ? `Manage products in ${category.name} / ${brand.name}.` : category ? "Choose a brand to see its products." : owner ? "Choose a product category." : "Choose a client to manage their products."

  const detail = place.record ? product.data : undefined
  return <section className="shared-catalogue feedback-console">
    <header className="catalogue-heading">
      <div>
        <p className="eyebrow">{area} / Catalogue</p>
        <ModuleTitle Icon={Icon} onBack={back} label={place.record ? "Back to products" : place.brand ? "Back to brands" : place.category ? "Back to categories" : place.client ? "Back to clients" : "Back to dashboard"}>{title}</ModuleTitle>
        <p>{description}</p>
      </div>
      {atLibrary && !editing && !importing && canAdd && <div className="catalogue-heading-actions">
        <button type="button" onClick={() => { setImporting(true); setError("") }}><Icon name="Upload" size={18} />Import CSV</button>
        <button type="button" className="catalogue-button" onClick={() => { setEditing("new"); setError("") }}><Icon name="Plus" size={18} />Add product</button>
      </div>}
    </header>
    {place.client && <nav className="catalogue-breadcrumb" aria-label="Product location">
      <button type="button" onClick={() => place.go()}>Clients</button>
      {owner && <><Icon name="ChevronRight" size={14} /><button type="button" onClick={() => place.go({ client: place.client })}>{owner.name}</button></>}
      {owner && category && <><Icon name="ChevronRight" size={14} /><button type="button" onClick={() => place.go({ client: place.client, category: place.category })}>{category.name}</button></>}
      {owner && category && brand && <><Icon name="ChevronRight" size={14} /><button type="button" onClick={() => place.go(scope)}>{brand.name}</button></>}
    </nav>}
    {error && <p role="alert" className="catalogue-error">{error}</p>}

    {editing ? <ProductForm Icon={Icon} clientId={place.client} editing={editing} busy={save.isPending} onError={setError}
        initialCategory={place.category} initialBrand={place.brand}
        onSubmit={(fields, files, previous) => void submit(fields, files, previous)} onCancel={() => { setEditing(null); setError("") }} />
      : importing && atLibrary ? <ImportProducts Icon={Icon} clientId={place.client} categoryId={place.category} brandId={place.brand} brandName={brand?.name ?? "this brand"}
          onClose={() => setImporting(false)} />
      : !place.client ? <ClientDirectory Icon={Icon} onOpen={id => place.go({ client: id })} />
      : place.record ? <QueryState query={product} label="the product">{() => detail && <article className="feedback-panel catalogue-record">
          <img className="catalogue-record-image" src={detail.imageUrl} alt={`${detail.name} design`} />
          <h2>{detail.name}</h2>
          <Facts label="Product details" facts={[
            ["Product ID", detail.code], ["Design code", detail.designCode], ["Status", detail.status],
            ["Category", detail.category?.name ?? "Not set"], ["Brand", detail.brand ? `${detail.brand.name} (${detail.brand.code})` : "Not set"],
            ["E-catalogue", detail.catalogue?.name ?? "None"], ["Surface group", detail.group], ["Dimensions", detail.dimensions ?? "Not provided"],
            ["Finishes", detail.finishes.join(", ") || "Not provided"], ["Quantity", detail.quantity === null ? "Not provided" : String(detail.quantity)],
            ["Discount", detail.discountType ? (detail.discountType === "Percentage" ? `${detail.discountValue}%` : `₹${detail.discountValue}`) : "None"],
            ["Description", detail.description ?? "Not provided"], ["Updated", formatDate(detail.updatedAtUtc)],
          ]} />
          {canEdit && <div className="feedback-actions">
            <button type="button" className="catalogue-button" onClick={() => { setEditing(detail); setError("") }}><Icon name="Pencil" size={18} />Edit product</button>
            <button type="button" onClick={() => setRemoving(true)}><Icon name="Trash2" size={18} />Remove product</button>
          </div>}
          {canEdit && removing && <ConfirmRemove name={detail.name} busy={remove.isPending} onCancel={() => setRemoving(false)}
            onConfirm={() => void run(() => remove.mutateAsync(detail.id), () => deletedText("Product", detail.name)).then(result => { if (result.ok) place.go(scope) })} />}
        </article>}</QueryState>
      : !place.category ? <CategoryDirectory Icon={Icon} clientId={place.client} onOpen={id => place.go({ client: place.client, category: id })} />
      : !place.brand ? <BrandDirectory Icon={Icon} clientId={place.client} categoryId={place.category} onOpen={id => place.go({ client: place.client, category: place.category, brand: id })} />
      : <ProductLibrary Icon={Icon} clientId={place.client} categoryId={place.category} brandId={place.brand} canEdit={canEdit}
          onOpen={row => place.go({ ...scope, record: row.id })} onEdit={row => { setEditing(row); setError("") }} />}
  </section>
}

/** The finishes the prototype offers; a product may carry others (shown too, so none is lost on edit). */
const FINISH_CHOICES = ["Gloss", "Matt", "Suede", "To be confirmed"]
const FINISH_CODES: Record<string, string> = { Gloss: "GL", Matt: "MT", Suede: "SF" }

function ProductForm({ Icon, clientId, editing, busy, onSubmit, onError, onCancel, initialCategory = "", initialBrand = "" }: {
  Icon: IconType; clientId: string; editing: Product | "new"; busy: boolean; initialCategory?: string; initialBrand?: string
  onSubmit: (fields: ProductFields, files: ProductFiles, previous: Product | null) => void; onError: (message: string) => void; onCancel: () => void
}) {
  const api = useApi()
  const current = editing === "new" ? null : editing
  const [categoryId, setCategoryId] = useState(current?.category?.id ?? initialCategory)
  const [brandId, setBrandId] = useState(current?.brand?.id ?? initialBrand)
  const [discount, setDiscount] = useState<DiscountType | "">(current?.discountType ?? "")
  const [applicable, setApplicable] = useState(!!current?.discountType)
  const [finishes, setFinishes] = useState<string[]>(current?.finishes ?? [])
  const [image, setImage] = useState<File | null>(null)
  const [thumbnail, setThumbnail] = useState<File | null>(null)
  const [fullSheet, setFullSheet] = useState<File | null>(null)
  const categories = useCategories(api.catalogue)
  // Added from inside Client > Category > Brand: the place is fixed, so category, brand and client are view only.
  const placed = !current && !!initialCategory && !!initialBrand
  const brands = useBrands(api.catalogue, clientId)
  const client = useClient(api.partners, clientId || undefined)
  const groups = useProductGroups(api.catalogue, clientId)
  // A brand is offered under the categories it is registered for; an e-catalogue under its category and brand.
  const brandChoices = (brands.data?.items ?? []).filter(brand => !categoryId || brand.categories.some(category => category.id === categoryId))
  const brandName = brands.data?.items.find(brand => brand.id === brandId)?.name ?? ""
  const [addingFinish, setAddingFinish] = useState(false)
  const [newFinish, setNewFinish] = useState("")
  const [finishProblem, setFinishProblem] = useState("")
  const finishOptions = [...FINISH_CHOICES, ...finishes.filter(finish => !FINISH_CHOICES.includes(finish))]

  /** "Add new finish": adds a name to the list and ticks it for this product. */
  function addFinish() {
    const name = newFinish.trim().replace(/\s+/g, " ")
    if (!name) { setFinishProblem("Type the finish name."); return }
    if (name.length > 50) { setFinishProblem("A finish name is at most 50 characters."); return }
    const existing = finishOptions.find(option => option.toLowerCase() === name.toLowerCase())
    if (existing) {
      setFinishes(list => list.includes(existing) ? list : [...list, existing])
      setNewFinish(""); setFinishProblem(""); setAddingFinish(false)
      return
    }
    if (finishes.length >= 20) { setFinishProblem("Choose at most 20 finishes."); return }
    setFinishes(list => [...list, name])
    setNewFinish(""); setFinishProblem(""); setAddingFinish(false)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const quantity = text(form, "quantity")
    const discountValue = text(form, "discountValue")
    const discountType = applicable ? discount : ""
    try {
      if (!text(form, "name")) throw new InputError("Enter the product name.")
      if (!categoryId || !brandId) throw new InputError("Choose the product category and brand.")
      if (!current && !image) throw new InputError("Attach the product image.")
      if (quantity && !/^\d+$/.test(quantity)) throw new InputError("The quantity is a whole number, 0 or more.")
      if (discountType && !discountValue) throw new InputError("Enter the discount value.")
      if (discountType && (!isMoney(discountValue) || (discountType === "Percentage" && Number(discountValue) > 100))) throw new InputError("A discount is 0 or more with at most 2 decimals; a percentage is at most 100.")
      if (finishes.length > 20) throw new InputError("Choose at most 20 finishes.")
      const badFile = (image && fileProblem(image, FILE_RULES.image)) || (thumbnail && fileProblem(thumbnail, FILE_RULES.image)) || (fullSheet && fileProblem(fullSheet, FILE_RULES.image))
      if (badFile) throw new InputError(badFile)
      onError("")
      onSubmit({
        categoryId, brandId, catalogueId: current?.catalogue?.id ?? null, // the e-catalogue is no longer chosen here; keep an existing link
        name: text(form, "name"), designCode: text(form, "designCode"), group: optional(text(form, "group")),
        description: optional(text(form, "description")), dimensions: optional(text(form, "dimensions")),
        finishes, quantity: quantity ? Number(quantity) : null,
        discountType: discountType || null, discountValue: discountType ? Number(discountValue) : null,
        status: text(form, "status") as PublicationStatus,
      }, { image, thumbnail, fullSheet }, current)
    } catch (caught) {
      if (!(caught instanceof InputError)) throw caught
      onError(caught.message)
    }
  }

  return <form className="feedback-panel feedback-grid product-form-single" noValidate onSubmit={submit}>
    <h2 className="full">{current ? `Edit ${current.name}` : "Add product"}</h2>
    <label>Name<input name="name" required maxLength={200} defaultValue={current?.name ?? ""} /></label>
    <label>Design ID<input name="designCode" maxLength={64} placeholder="Generated if left empty" defaultValue={current?.designCode ?? ""} /></label>
    {placed ? <label>Category<input value={categories.data?.find(category => category.id === categoryId)?.name ?? ""} readOnly /></label> : <label>Category<SelectControl Icon={Icon} required value={categoryId} onChange={event => { setCategoryId(event.target.value); setBrandId("") }}>
      <option value="">Choose a category</option>{categories.data?.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
    </SelectControl></label>}
    {placed ? <label>Brand<input value={brandName} readOnly /></label> : <label>Brand<SelectControl Icon={Icon} required value={brandId} onChange={event => setBrandId(event.target.value)}>
      <option value="">{categoryId && !brandChoices.length ? "No brand in this category" : "Choose a brand"}</option>{brandChoices.map(brand => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
    </SelectControl></label>}
    <label>Client<input value={client.data?.name ?? ""} readOnly /></label>
    <label>Available Qty<input name="quantity" inputMode="numeric" defaultValue={current?.quantity ?? ""} /></label>
    <label>Discount applicable<SelectControl Icon={Icon} value={applicable ? "Yes" : "No"} onChange={event => { setApplicable(event.target.value === "Yes"); if (event.target.value === "Yes" && !discount) setDiscount("Percentage") }}>
      <option>No</option><option>Yes</option>
    </SelectControl></label>
    <label>Discount Brand<input value={brandName} readOnly /></label>
    <label>Discount type<SelectControl Icon={Icon} disabled={!applicable} value={discount} onChange={event => setDiscount(event.target.value as DiscountType | "")}>
      <option value="Percentage">%</option><option value="Amount">Amount (₹)</option>
    </SelectControl></label>
    <label>Discount value<input name="discountValue" inputMode="decimal" disabled={!applicable} required={applicable} defaultValue={current?.discountValue ?? ""} /></label>
    <label>Surface group<input name="group" list="product-groups" maxLength={100} placeholder="Supplied samples" defaultValue={current?.group ?? ""} />
      <datalist id="product-groups">{groups.data?.map(group => <option key={group} value={group} />)}</datalist></label>
    <label>Dimensions<input name="dimensions" maxLength={100} placeholder="Leave blank when unconfirmed" defaultValue={current?.dimensions ?? ""} /></label>
    <fieldset className="product-finishes"><legend>Finishes</legend>
      <CheckboxDropdown Icon={Icon} placeholder="Choose finishes" summary={finishes.join(", ")}>
        {finishOptions.map(finish => <label key={finish}><input type="checkbox" checked={finishes.includes(finish)}
          onChange={event => setFinishes(list => event.target.checked ? [...list, finish] : list.filter(item => item !== finish))} /><span>{finish}{FINISH_CODES[finish] ? ` (${FINISH_CODES[finish]})` : ""}</span></label>)}
        <div className="checkbox-dropdown-add">
          {addingFinish
            ? <div className="checkbox-dropdown-add-row">
              <input aria-label="New finish name" maxLength={50} placeholder="New finish name" value={newFinish} autoFocus
                onChange={event => { setNewFinish(event.target.value); setFinishProblem("") }}
                onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); addFinish() } }} />
              <button type="button" className="checkbox-dropdown-add-button" onClick={addFinish}>Add</button>
              <button type="button" className="checkbox-dropdown-add-cancel" onClick={() => { setAddingFinish(false); setNewFinish(""); setFinishProblem("") }}>Cancel</button>
            </div>
            : <button type="button" className="checkbox-dropdown-add-button" onClick={() => setAddingFinish(true)}><Icon name="Plus" size={18} />Add new finish</button>}
          {finishProblem && <p role="alert" className="checkbox-dropdown-problem">{finishProblem}</p>}
        </div>
      </CheckboxDropdown></fieldset>
    <label className="full">Description<textarea name="description" maxLength={2000} rows={3} defaultValue={current?.description ?? ""} /></label>
    <label>Thumbnail (optional)<FileUpload Icon={Icon} aria-label="Thumbnail" accept="image/jpeg,image/png,image/webp" placeholder={current?.thumbnailUrl ? "Keep the current thumbnail" : "Attach a thumbnail"}
      helper="Shown in lists" onChange={event => setThumbnail(event.target.files?.[0] ?? null)} /></label>
    <label>Image 1 (JPG, PNG or WebP)<FileUpload Icon={Icon} aria-label="Image 1" accept="image/jpeg,image/png,image/webp" placeholder={current ? "Keep the current image" : "Attach an image"}
      helper="JPG, PNG or WebP · maximum 12 MB" onChange={event => setImage(event.target.files?.[0] ?? null)} /></label>
    <label>Full sheet view (optional)<FileUpload Icon={Icon} aria-label="Full sheet view" accept="image/jpeg,image/png,image/webp" placeholder={current?.fullSheetUrl ? "Keep the current full sheet view" : "Attach the full sheet picture"}
      helper="Opens in a pop-up on the product page" onChange={event => setFullSheet(event.target.files?.[0] ?? null)} /></label>
    <label>Status<SelectControl Icon={Icon} name="status" defaultValue={current?.status ?? "Draft"}>{statuses.map(value => <option key={value}>{value}</option>)}</SelectControl></label>
    <div className="full feedback-actions">
      <button type="submit" className="catalogue-button" disabled={busy} aria-busy={busy}><Icon name="Save" size={18} />{busy ? "Saving…" : "Save changes"}</button>
      <button type="button" onClick={onCancel}>Cancel</button>
    </div>
  </form>
}
