import {
  catalogueKeys,
  useBrands,
  useCategories,
  useProducts,
  type ClientBrand,
  type DiscountType,
  type Product,
  type ProductInput,
  type PublicationStatus,
} from "@dekovino/api-client"
import { FILE_RULES, QueryState, fileProblem, isMoney, useApi, useListPage } from "@dekovino/app-shell"
import { downloadCSV, parseCSV } from "@dekovino/portal-kit/csv"
import { FileUpload } from "@dekovino/portal-kit/FileUpload"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useQueries, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { formatDate, hashParams, ListPager, type IconType } from "./shared"

/** Where the products screen is: client → category → brand → product (all in the hash). */
export type ProductPlace = { client: string; category: string; brand: string; record: string }

export function useProductPlace(onChange?: () => void) {
  const read = (): ProductPlace => {
    const p = hashParams()
    return { client: p.get("client") ?? "", category: p.get("category") ?? "", brand: p.get("brand") ?? "", record: p.get("record") ?? "" }
  }
  const [place, setPlace] = useState(read)
  useEffect(() => {
    const sync = () => { setPlace(read()); onChange?.() }
    addEventListener("hashchange", sync)
    addEventListener("popstate", sync)
    return () => { removeEventListener("hashchange", sync); removeEventListener("popstate", sync) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  function go(next: Partial<ProductPlace> = {}) {
    const full = { client: "", category: "", brand: "", record: "", ...next }
    const params = new URLSearchParams()
    for (const key of ["client", "category", "brand", "record"] as const) if (full[key]) params.set(key, full[key])
    history.pushState(null, "", `#products${params.size ? `?${params}` : ""}`)
    setPlace(full)
    onChange?.()
  }
  return { ...place, go }
}

const sorts = [
  { value: "", label: "Featured materials" },
  { value: "DesignCode", label: "Design ID" },
  { value: "Name", label: "Name A–Z" },
  { value: "Newest", label: "Recently updated" },
] as const

/** The client's categories (those its brands are registered for), with product and brand counts. */
export function CategoryDirectory({ Icon, clientId, onOpen }: { Icon: IconType; clientId: string; onOpen: (categoryId: string) => void }) {
  const api = useApi()
  const [query, setQuery] = useState("")
  const categories = useCategories(api.catalogue)
  const brands = useBrands(api.catalogue, clientId)
  const offered = (categories.data ?? []).filter(c => (brands.data?.items ?? []).some(b => b.categories.some(x => x.id === c.id)))
  const counts = useQueries({
    queries: offered.map(c => ({
      queryKey: catalogueKeys.products(clientId, { categoryId: c.id, pageSize: 1 }),
      queryFn: () => api.catalogue.products(clientId, { categoryId: c.id, pageSize: 1 }),
    })),
  })
  const shown = offered.filter(c => c.name.toLowerCase().includes(query.trim().toLowerCase()))
  return <QueryState query={brands} label="the brands">{() => <>
    <label className="catalogue-search directory-search">Search categories<input type="search" value={query} placeholder="Category name" onChange={e => setQuery(e.target.value)} /></label>
    {offered.length === 0 && <p>This client has no brand yet. Register one in Brand Management first.</p>}
    <section className="catalogue-directory" aria-label="Choose category">{shown.map(c => {
      const page = counts[offered.indexOf(c)]?.data
      const preview = page?.items[0]
      const brandCount = (brands.data?.items ?? []).filter(b => b.categories.some(x => x.id === c.id)).length
      return <button key={c.id} type="button" onClick={() => onOpen(c.id)}>
        {preview ? <img src={preview.thumbnailUrl ?? preview.imageUrl} alt="" loading="lazy" /> : <span className="catalogue-directory-icon"><Icon name="Layers3" size={26} /></span>}
        <span><strong>{c.name}</strong><small>{page ? `${page.totalCount} ${page.totalCount === 1 ? "product" : "products"}` : "…"} · {brandCount} {brandCount === 1 ? "brand" : "brands"}</small></span>
        <Icon name="ChevronRight" size={18} />
      </button>
    })}</section>
    {offered.length > 0 && !shown.length && <p>No matching categories.</p>}
  </>}</QueryState>
}

/** The client's brands in one category, with their product counts. */
export function BrandDirectory({ Icon, clientId, categoryId, onOpen }: { Icon: IconType; clientId: string; categoryId: string; onOpen: (brandId: string) => void }) {
  const api = useApi()
  const [query, setQuery] = useState("")
  const brands = useBrands(api.catalogue, clientId)
  const inCategory = (brands.data?.items ?? []).filter(b => b.categories.some(x => x.id === categoryId))
  const counts = useQueries({
    queries: inCategory.map(b => ({
      queryKey: catalogueKeys.products(clientId, { categoryId, brandId: b.id, pageSize: 1 }),
      queryFn: () => api.catalogue.products(clientId, { categoryId, brandId: b.id, pageSize: 1 }),
    })),
  })
  const shown = inCategory.filter(b => `${b.name} ${b.code}`.toLowerCase().includes(query.trim().toLowerCase()))
  return <QueryState query={brands} label="the brands">{() => <>
    <label className="catalogue-search directory-search">Search brands<input type="search" value={query} placeholder="Brand name or ID" onChange={e => setQuery(e.target.value)} /></label>
    <section className="catalogue-directory" aria-label="Choose brand">{shown.map((b: ClientBrand) => {
      const page = counts[inCategory.indexOf(b)]?.data
      const preview = b.thumbnailUrl ?? page?.items[0]?.thumbnailUrl ?? page?.items[0]?.imageUrl
      return <button key={b.id} type="button" onClick={() => onOpen(b.id)}>
        {preview ? <img src={preview} alt="" loading="lazy" /> : <span className="catalogue-directory-icon"><Icon name="Building2" size={26} /></span>}
        <span><strong>{b.name}</strong><small>Brand ID: {b.code}</small><small>{page ? `${page.totalCount} ${page.totalCount === 1 ? "product" : "products"}` : "…"}</small></span>
        <Icon name="ChevronRight" size={18} />
      </button>
    })}</section>
    {!shown.length && <p>No matching brands.</p>}
  </>}</QueryState>
}

/**
 * One brand's products in a category, as in the approved design: the totals,
 * search, status and sort, and a gallery or list view.
 */
export function ProductLibrary({ Icon, clientId, categoryId, brandId, canEdit, onOpen, onEdit }: {
  Icon: IconType; clientId: string; categoryId: string; brandId: string; canEdit: boolean
  onOpen: (product: Product) => void; onEdit: (product: Product) => void
}) {
  const api = useApi()
  const [status, setStatus] = useState("")
  const [sort, setSort] = useState("")
  const [view, setView] = useState<"list" | "gallery">("list")
  const listPage = useListPage({ resetOn: [status, sort, clientId, categoryId, brandId] })
  const scope = { categoryId, brandId }
  const products = useProducts(api.catalogue, clientId, {
    ...scope, search: listPage.search, ...listPage.page, ...(status ? { status: status as PublicationStatus } : {}),
    ...(sort ? { sort: sort as "Name" | "Newest" | "DesignCode" } : {}),
  })
  const all = useProducts(api.catalogue, clientId, { ...scope, pageSize: 1 })
  const published = useProducts(api.catalogue, clientId, { ...scope, status: "Published", pageSize: 1 })
  const total = all.data?.totalCount ?? 0
  const publishedCount = published.data?.totalCount ?? 0
  const filtered = !!(listPage.search || status)

  return <>
    <div className="catalogue-overview-strip"><p><strong>{total}</strong> surfaces in your catalogue</p><span>{publishedCount} published · {total - publishedCount} drafts</span></div>
    <section className={`catalogue-library ${view === "gallery" ? "is-gallery" : ""}`} aria-label="Products">
      <div className="catalogue-toolbar">
        <label className="catalogue-search">Search products<div className="catalogue-search-control"><Icon name="Search" size={18} /><input {...listPage.searchProps} placeholder="Search by name or sample code" /></div></label>
        <label>Status<SelectControl Icon={Icon} aria-label="Filter by status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option><option>Published</option><option>Draft</option></SelectControl></label>
        <label>Sort by<SelectControl Icon={Icon} aria-label="Sort products" value={sort} onChange={e => setSort(e.target.value)}>{sorts.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}</SelectControl></label>
      </div>
      <QueryState query={products} label="the products">{page => <>
        <div className="catalogue-list-heading"><span role="status">{page.totalCount} {page.totalCount === 1 ? "product" : "products"}</span>
          <div className="catalogue-view-switch" role="group" aria-label="Product display">
            <button type="button" aria-label="Gallery view" aria-pressed={view === "gallery"} onClick={() => setView("gallery")}><Icon name="LayoutGrid" size={18} /></button>
            <button type="button" aria-label="List view" aria-pressed={view === "list"} onClick={() => setView("list")}><Icon name="List" size={18} /></button>
          </div>
        </div>
        {view === "gallery" ? <div className="catalogue-gallery">{page.items.map(row => <article className="catalogue-gallery-card" key={row.id}>
            <div className="catalogue-gallery-media">
              <button type="button" className="catalogue-product-open catalogue-swatch-open" onClick={() => onOpen(row)} aria-label={`Open ${row.name}`}><img src={row.imageUrl} alt={row.name} loading="lazy" /></button>
              <span className="gallery-sample-code">{row.designCode}</span>
              <span className={`catalogue-record-status gallery-status ${row.status === "Published" ? "is-published" : ""}`}>{row.status}</span>
            </div>
            <div className="catalogue-gallery-copy"><p>{row.designCode}</p><h2><button type="button" onClick={() => onOpen(row)}>{row.name}</button></h2>
              <div className="catalogue-gallery-actions">
                <button type="button" onClick={() => onOpen(row)}><Icon name="ScanEye" size={18} />Details</button>
                {canEdit && <button type="button" aria-label={`Edit ${row.name}`} onClick={() => onEdit(row)}><Icon name="Pencil" size={18} />Edit</button>}
              </div>
            </div>
          </article>)}</div>
          : <div className="catalogue-table-wrap"><table className="catalogue-table"><thead><tr>
              <th scope="col">Product</th><th scope="col" className="catalogue-code-cell">Code</th>
              <th scope="col">Status</th><th scope="col" className="catalogue-updated-cell">Last updated</th><th scope="col"><span className="sr-only">Open product</span></th>
            </tr></thead><tbody>{page.items.map(row => <tr key={row.id}>
              <td><button type="button" className="catalogue-product-open" onClick={() => onOpen(row)} aria-label={`Open ${row.name}`}><img src={row.thumbnailUrl ?? row.imageUrl} alt="" loading="lazy" /><span><strong>{row.name}</strong><small>{row.designCode}</small></span></button></td>
              <td className="catalogue-code-cell">{row.designCode}</td>
              <td><span className={`catalogue-record-status ${row.status === "Published" ? "is-published" : ""}`}>{row.status}</span></td>
              <td className="catalogue-updated-cell">{formatDate(row.updatedAtUtc)}</td>
              <td><button type="button" className="catalogue-row-action" aria-label={`View details for ${row.name}`} onClick={() => onOpen(row)}><Icon name="ChevronRight" size={18} /></button></td>
            </tr>)}</tbody></table></div>}
        {!page.items.length && <div className="catalogue-empty"><Icon name="SearchX" size={28} /><h3>{filtered ? "No matching products" : "No products yet"}</h3>
          <p>{filtered ? "Change your search or clear the filters." : "Add a product, or import several from a CSV file."}</p>
          {filtered && <button type="button" onClick={() => { listPage.setQuery(""); setStatus("") }}>Clear filters</button>}</div>}
        <ListPager list={listPage} total={page.totalCount} label="products" busy={products.isPlaceholderData} />
      </>}</QueryState>
    </section>
  </>
}

/** The CSV columns for Import CSV, in the order of the template. */
export const importColumns = ["name", "designCode", "quantity", "discountApplicable", "discountType", "discountValue", "dimensions", "finishes", "description", "thumbnail", "image", "fullSheet", "status"] as const
const maxImportRows = 50
/** Two example rows for the downloadable template: every column of the Add product form, one with a discount. */
const templateRows: Record<string, string>[] = [
  { name: "Warm oak", designCode: "OAK-001", quantity: "120", discountApplicable: "No", discountType: "", discountValue: "", dimensions: "8 × 4 ft", finishes: "Matt;Suede",
    description: "Natural oak woodgrain.", thumbnail: "oak-001-closeup.jpg", image: "oak-001.jpg", fullSheet: "oak-001-full.jpg", status: "Draft" },
  { name: "Ivory marble", designCode: "MRB-002", quantity: "40", discountApplicable: "Yes", discountType: "Percentage", discountValue: "10", dimensions: "8 × 4 ft", finishes: "Gloss",
    description: "", thumbnail: "", image: "mrb-002.jpg", fullSheet: "", status: "Published" },
]

type ImportRow = { line: number; input: Omit<ProductInput, "imageUploadKey" | "thumbnailUploadKey" | "fullSheetUploadKey">; image: File; thumbnail: File | null; fullSheet: File | null }
type ImportOutcome = { line: number; name: string; ok: boolean; message: string }

/** Reads the CSV against the chosen images; returns the rows, or every problem found (nothing is saved then). */
export function readImport(text: string, images: File[], categoryId: string, brandId: string): { rows: ImportRow[]; problems: string[] } {
  const problems: string[] = []
  let table: string[][]
  try { table = parseCSV(text) } catch (error) { return { rows: [], problems: [(error as Error).message] } }
  const [headers = [], ...lines] = table
  const index = Object.fromEntries(headers.map((h, i) => [h.trim(), i]))
  for (const required of ["name", "designCode", "image"]) if (!(required in index)) problems.push(`The CSV needs a "${required}" column.`)
  if (problems.length) return { rows: [], problems }
  if (!lines.length) return { rows: [], problems: ["The CSV has no product rows."] }
  if (lines.length > maxImportRows) return { rows: [], problems: [`Import up to ${maxImportRows} products at a time; this CSV has ${lines.length}.`] }
  const byName = new Map(images.map(f => [f.name.toLowerCase(), f]))
  const seen = new Set<string>()
  const rows: ImportRow[] = []
  lines.forEach((cells, i) => {
    const line = i + 2
    const get = (key: string) => (index[key] === undefined ? "" : (cells[index[key]!] ?? "").trim())
    const rowProblems: string[] = []
    const name = get("name"), designCode = get("designCode"), quantity = get("quantity"), status = get("status") || "Draft"
    if (!name) rowProblems.push("the name is empty")
    if (!designCode) rowProblems.push("the design code is empty")
    else if (seen.has(designCode.toLowerCase())) rowProblems.push(`design code ${designCode} is used twice in the file`)
    if (quantity && !/^\d+$/.test(quantity)) rowProblems.push("the quantity is not a whole number")
    if (status !== "Draft" && status !== "Published") rowProblems.push("the status is not Draft or Published")
    const image = byName.get(get("image").toLowerCase())
    if (!get("image")) rowProblems.push("no image file is named")
    else if (!image) rowProblems.push(`the image ${get("image")} is not among the chosen images`)
    else { const bad = fileProblem(image, FILE_RULES.image); if (bad) rowProblems.push(`${image.name}: ${bad}`) }
    const picked = (key: string, label: string) => {
      if (!get(key)) return null
      const file = byName.get(get(key).toLowerCase()) ?? null
      if (!file) { rowProblems.push(`the ${label} ${get(key)} is not among the chosen images`); return null }
      const bad = fileProblem(file, FILE_RULES.image)
      if (bad) rowProblems.push(`${file.name}: ${bad}`)
      return file
    }
    const thumbnail = picked("thumbnail", "thumbnail")
    const fullSheet = picked("fullSheet", "full sheet view")
    const applicableText = get("discountApplicable").toLowerCase()
    if (applicableText && applicableText !== "yes" && applicableText !== "no") rowProblems.push("discountApplicable is Yes or No")
    const applicable = applicableText === "yes"
    const discountType = get("discountType"), discountValue = get("discountValue")
    if (applicable) {
      if (discountType !== "Percentage" && discountType !== "Amount") rowProblems.push("discountType is Percentage or Amount when a discount applies")
      else if (!discountValue) rowProblems.push("enter the discountValue")
      else if (!isMoney(discountValue) || (discountType === "Percentage" && Number(discountValue) > 100)) rowProblems.push("a discount is 0 or more with at most 2 decimals; a percentage is at most 100")
    } else if (discountType || discountValue) rowProblems.push("set discountApplicable to Yes to give a discount type or value")
    const finishes = get("finishes").split(/[;|]/).map(f => f.trim()).filter(Boolean)
    if (finishes.length > 20 || finishes.some(f => f.length > 50)) rowProblems.push("use at most 20 finishes, each up to 50 characters")
    seen.add(designCode.toLowerCase())
    if (rowProblems.length) { problems.push(`Row ${line}: ${rowProblems.join("; ")}.`); return }
    rows.push({
      line, image: image!, thumbnail, fullSheet,
      input: {
        categoryId, brandId, catalogueId: null, name, designCode, group: null, description: get("description") || null,
        dimensions: get("dimensions") || null, finishes, quantity: quantity ? Number(quantity) : null,
        discountType: applicable ? (discountType as DiscountType) : null, discountValue: applicable ? Number(discountValue) : null,
        status: status as PublicationStatus,
      },
    })
  })
  return { rows: problems.length ? [] : rows, problems }
}

function readText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ""))
    reader.onerror = () => reject(reader.error ?? new Error("The CSV could not be read."))
    reader.readAsText(file)
  })
}

/** Import CSV: many products at once into the brand on screen, each with its image. */
export function ImportProducts({ Icon, clientId, categoryId, brandId, brandName, onClose }: {
  Icon: IconType; clientId: string; categoryId: string; brandId: string; brandName: string; onClose: () => void
}) {
  const api = useApi()
  const queryClient = useQueryClient()
  const [csv, setCsv] = useState<File | null>(null)
  const [images, setImages] = useState<File[]>([])
  const [problems, setProblems] = useState<string[]>([])
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [outcomes, setOutcomes] = useState<ImportOutcome[]>([])

  async function start() {
    setOutcomes([])
    if (!csv) { setProblems(["Choose the CSV file."]); return }
    const { rows, problems: found } = readImport(await readText(csv), images, categoryId, brandId)
    setProblems(found)
    if (found.length) return
    const results: ImportOutcome[] = []
    setProgress({ done: 0, total: rows.length })
    for (const row of rows) {
      try {
        const imageUploadKey = await api.files.upload("product-image", row.image)
        const thumbnailUploadKey = row.thumbnail ? await api.files.upload("product-image", row.thumbnail) : null
        const fullSheetUploadKey = row.fullSheet ? await api.files.upload("product-image", row.fullSheet) : null
        const saved = await api.catalogue.createProduct(clientId, { ...row.input, imageUploadKey, thumbnailUploadKey, fullSheetUploadKey })
        results.push({ line: row.line, name: saved.name, ok: true, message: `${saved.name} (${saved.designCode}) added.` })
      } catch (error) {
        results.push({ line: row.line, name: row.input.name, ok: false, message: (error as Error).message || "Not saved." })
      }
      setProgress({ done: results.length, total: rows.length })
      setOutcomes([...results])
    }
    setProgress(null)
    await queryClient.invalidateQueries({ queryKey: catalogueKeys.all })
  }

  const added = outcomes.filter(o => o.ok).length
  return <section className="feedback-panel product-import" aria-label="Import products">
    <h2>Import products into {brandName}</h2>
    <p>One row per product, up to {maxImportRows} rows. Download the CSV template, fill it in, then choose it here together with the pictures it names.</p>
    <p className="import-columns">Columns: {importColumns.map(column => <code key={column}>{column}</code>)}</p>
    <ul className="import-notes">
      <li>Required: <code>name</code>, <code>designCode</code> and <code>image</code>.</li>
      <li><code>thumbnail</code>, <code>image</code> and <code>fullSheet</code> are file names of the pictures you choose below.</li>
      <li>Separate several <code>finishes</code> with a semicolon.</li>
      <li><code>discountApplicable</code> is Yes or No. Yes also needs a <code>discountType</code> (Percentage or Amount) and a <code>discountValue</code>.</li>
      <li><code>status</code> is Draft (default) or Published. The category and brand are the ones on this screen.</li>
    </ul>
    <div className="feedback-actions">
      <button type="button" onClick={() => downloadCSV("products-template.csv", templateRows, [...importColumns])}><Icon name="Download" size={18} />Download CSV template</button>
    </div>
    <div className="feedback-grid">
      <label>CSV file<FileUpload Icon={Icon} aria-label="Products CSV" accept=".csv,text/csv" placeholder="Choose the CSV" helper="Saved from Excel as CSV" onChange={e => setCsv(e.target.files?.[0] ?? null)} /></label>
      <label>Product images<FileUpload Icon={Icon} aria-label="Product images" accept="image/jpeg,image/png,image/webp" multiple placeholder="Choose the images"
        selectedName={images.length ? `${images.length} images chosen` : undefined} helper="JPG, PNG or WebP · up to 12 MB each" onChange={e => setImages([...(e.target.files ?? [])])} /></label>
    </div>
    {problems.length > 0 && <div role="alert" className="catalogue-error"><p>Nothing was imported. Fix these and try again:</p><ul>{problems.map(p => <li key={p}>{p}</li>)}</ul></div>}
    {progress && <p role="status">Importing {progress.done} of {progress.total}…</p>}
    {outcomes.length > 0 && !progress && <div role="status" className="catalogue-notice"><p>{added} of {outcomes.length} products imported.</p>
      <ul>{outcomes.filter(o => !o.ok).map(o => <li key={o.line}>Row {o.line} ({o.name}): {o.message}</li>)}</ul></div>}
    <div className="feedback-actions">
      <button type="button" className="catalogue-button" disabled={!!progress} onClick={() => void start()}><Icon name="Upload" size={18} />{progress ? "Importing…" : "Import products"}</button>
      <button type="button" disabled={!!progress} onClick={onClose}>{outcomes.length ? "Done" : "Cancel"}</button>
    </div>
  </section>
}
