import {
  useBrands,
  useCatalogueMutation,
  useCategories,
  useClient,
  useECatalogues,
  useProduct,
  useProductGroups,
  type DiscountType,
  type Product,
  type ProductInput,
  type PublicationStatus,
} from "@dekovino/api-client"
import { FILE_RULES, QueryState, fileProblem, isMoney, useApi, useSession } from "@dekovino/app-shell"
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
import { AccessRestricted, ClientDirectory, ConfirmRemove, Facts, formatDate, InputError, list, optional, text, useRun, type IconType, useClearOnChange } from "./shared"

export interface ProductConsoleProps {
  Icon: IconType
  /** Shown in the eyebrow: whose app this is. */
  area?: "Admin" | "Designer"
}

const statuses: PublicationStatus[] = ["Published", "Draft"]
/** The form's fields; the image files are uploaded when the product is saved. */
type ProductFields = Omit<ProductInput, "imageUploadKey" | "thumbnailUploadKey">
type ProductFiles = { image: File | null; thumbnail: File | null }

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
    const input: ProductInput = { ...fields, imageUploadKey: await upload(files.image), thumbnailUploadKey: await upload(files.thumbnail) }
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
    const saved = await run(() => save.mutateAsync({ fields, files, previous }), result => `${result.name} saved.`)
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
            onConfirm={() => void run(() => remove.mutateAsync(detail.id), () => `${detail.name} removed.`).then(result => { if (result.ok) place.go(scope) })} />}
        </article>}</QueryState>
      : !place.category ? <CategoryDirectory Icon={Icon} clientId={place.client} onOpen={id => place.go({ client: place.client, category: id })} />
      : !place.brand ? <BrandDirectory Icon={Icon} clientId={place.client} categoryId={place.category} onOpen={id => place.go({ client: place.client, category: place.category, brand: id })} />
      : <ProductLibrary Icon={Icon} clientId={place.client} categoryId={place.category} brandId={place.brand} canEdit={canEdit}
          onOpen={row => place.go({ ...scope, record: row.id })} onEdit={row => { setEditing(row); setError("") }} />}
  </section>
}

function ProductForm({ Icon, clientId, editing, busy, onSubmit, onError, onCancel, initialCategory = "", initialBrand = "" }: {
  Icon: IconType; clientId: string; editing: Product | "new"; busy: boolean; initialCategory?: string; initialBrand?: string
  onSubmit: (fields: ProductFields, files: ProductFiles, previous: Product | null) => void; onError: (message: string) => void; onCancel: () => void
}) {
  const api = useApi()
  const current = editing === "new" ? null : editing
  const [categoryId, setCategoryId] = useState(current?.category?.id ?? initialCategory)
  const [brandId, setBrandId] = useState(current?.brand?.id ?? initialBrand)
  const [discount, setDiscount] = useState<DiscountType | "">(current?.discountType ?? "")
  const [image, setImage] = useState<File | null>(null)
  const [thumbnail, setThumbnail] = useState<File | null>(null)
  const categories = useCategories(api.catalogue)
  const brands = useBrands(api.catalogue, clientId)
  const catalogues = useECatalogues(api.catalogue, clientId)
  const groups = useProductGroups(api.catalogue, clientId)
  // A brand is offered under the categories it is registered for; an e-catalogue under its category and brand.
  const brandChoices = (brands.data?.items ?? []).filter(brand => !categoryId || brand.categories.some(category => category.id === categoryId))
  const catalogueChoices = (catalogues.data?.items ?? []).filter(item => item.category?.id === categoryId && item.brand?.id === brandId)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const quantity = text(form, "quantity")
    const discountValue = text(form, "discountValue")
    try {
      if (!text(form, "name") || !text(form, "designCode")) throw new InputError("Enter the product name and design code.")
      if (!categoryId || !brandId) throw new InputError("Choose the product category and brand.")
      if (!current && !image) throw new InputError("Attach the product image.")
      if (quantity && !/^\d+$/.test(quantity)) throw new InputError("The quantity is a whole number, 0 or more.")
      if (discount && !discountValue) throw new InputError("Enter the discount value.")
      if (discount && (!isMoney(discountValue) || (discount === "Percentage" && Number(discountValue) > 100))) throw new InputError("A discount is 0 or more with at most 2 decimals; a percentage is at most 100.")
      const finishes = list(text(form, "finishes"), /,/)
      if (finishes.length > 20 || finishes.some(finish => finish.length > 50)) throw new InputError("Enter at most 20 finishes, each up to 50 characters.")
      const badFile = (image && fileProblem(image, FILE_RULES.image)) || (thumbnail && fileProblem(thumbnail, FILE_RULES.image))
      if (badFile) throw new InputError(badFile)
      onError("")
      onSubmit({
        categoryId, brandId, catalogueId: optional(text(form, "catalogueId")),
        name: text(form, "name"), designCode: text(form, "designCode"), group: optional(text(form, "group")),
        description: optional(text(form, "description")), dimensions: optional(text(form, "dimensions")),
        finishes: list(text(form, "finishes"), /,/), quantity: quantity ? Number(quantity) : null,
        discountType: discount || null, discountValue: discount ? Number(discountValue) : null,
        status: text(form, "status") as PublicationStatus,
      }, { image, thumbnail }, current)
    } catch (caught) {
      if (!(caught instanceof InputError)) throw caught
      onError(caught.message)
    }
  }

  return <form className="feedback-panel feedback-grid" noValidate onSubmit={submit}>
    <h2 className="full">{current ? `Edit ${current.name}` : "Add product"}</h2>
    <label>Product name<input name="name" required maxLength={200} defaultValue={current?.name ?? ""} /></label>
    <label>Design code<input name="designCode" required maxLength={64} defaultValue={current?.designCode ?? ""} /></label>
    <label>Product category<SelectControl Icon={Icon} required value={categoryId} onChange={event => { setCategoryId(event.target.value); setBrandId("") }}>
      <option value="">Choose a category</option>{categories.data?.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
    </SelectControl></label>
    <label>Brand<SelectControl Icon={Icon} required value={brandId} onChange={event => setBrandId(event.target.value)}>
      <option value="">{categoryId && !brandChoices.length ? "No brand in this category" : "Choose a brand"}</option>{brandChoices.map(brand => <option key={brand.id} value={brand.id}>{brand.name} ({brand.code})</option>)}
    </SelectControl></label>
    <label>E-catalogue<SelectControl Icon={Icon} name="catalogueId" key={`${categoryId}-${brandId}`} defaultValue={current?.catalogue?.id ?? ""}>
      <option value="">None</option>{catalogueChoices.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </SelectControl></label>
    <label>Surface group<input name="group" list="product-groups" maxLength={100} placeholder="Supplied samples" defaultValue={current?.group ?? ""} />
      <datalist id="product-groups">{groups.data?.map(group => <option key={group} value={group} />)}</datalist></label>
    <label>Dimensions<input name="dimensions" maxLength={100} placeholder="8 ft × 4 ft" defaultValue={current?.dimensions ?? ""} /></label>
    <label>Finishes<input name="finishes" placeholder="Matt, Gloss" defaultValue={current?.finishes.join(", ") ?? ""} /></label>
    <label>Quantity<input name="quantity" inputMode="numeric" defaultValue={current?.quantity ?? ""} /></label>
    <label>Status<SelectControl Icon={Icon} name="status" defaultValue={current?.status ?? "Draft"}>{statuses.map(value => <option key={value}>{value}</option>)}</SelectControl></label>
    <label>Discount<SelectControl Icon={Icon} value={discount} onChange={event => setDiscount(event.target.value as DiscountType | "")}>
      <option value="">No discount</option><option value="Percentage">Percentage</option><option value="Amount">Amount (₹)</option>
    </SelectControl></label>
    {discount && <label>Discount value<input name="discountValue" inputMode="decimal" defaultValue={current?.discountValue ?? ""} /></label>}
    <label className="full">Description<textarea name="description" maxLength={2000} rows={3} defaultValue={current?.description ?? ""} /></label>
    <label>Product image<FileUpload Icon={Icon} aria-label="Product image" accept="image/jpeg,image/png,image/webp" placeholder={current ? "Keep the current image" : "Attach the image"}
      helper="JPG, PNG or WebP · up to 12 MB" onChange={event => setImage(event.target.files?.[0] ?? null)} /></label>
    <label>Thumbnail (optional)<FileUpload Icon={Icon} aria-label="Thumbnail" accept="image/jpeg,image/png,image/webp" placeholder={current?.thumbnailUrl ? "Keep the current thumbnail" : "Attach a thumbnail"}
      helper="Shown in lists" onChange={event => setThumbnail(event.target.files?.[0] ?? null)} /></label>
    <div className="full feedback-actions">
      <button type="submit" className="catalogue-button" disabled={busy}><Icon name="Save" size={18} />{busy ? "Saving…" : "Save product"}</button>
      <button type="button" onClick={onCancel}>Cancel</button>
    </div>
  </form>
}
