import { useBrands, useCatalogueMutation, useCategories, useClient, useClients, useECatalogues, type ECatalogue } from "@dekovino/api-client"
import { FILE_RULES, QueryState, fileProblem, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { FileUpload } from "@dekovino/portal-kit/FileUpload"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import { usePdfViewer } from "@dekovino/portal-kit/PdfViewer"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import "@dekovino/portal-kit/catalogue-console.css"
import "@dekovino/portal-kit/feedback.css"
import { useState, type FormEvent } from "react"
import "./admin-console.css"
import { can } from "./permissions"
import { AccessRestricted, formatDate, formatSize, InputError, ListPager, optional, text, useHashPlace, useRun, type IconType } from "./shared"

export interface ECatalogueConsoleProps {
  Icon: IconType
  area?: "Admin" | "Designer"
}

/**
 * E-catalogues on the API: choose a client, see its catalogue PDFs (download, product count)
 * and upload a new one for a category and brand. The API has no edit or delete for them.
 * Follows SuperAdmin.Catalogues.*.
 */
export function ECatalogueConsole({ Icon, area = "Admin" }: ECatalogueConsoleProps) {
  const api = useApi()
  const { user } = useSession()
  const canView = can(user, "Catalogues")
  const canAdd = can(user, "Catalogues", "Add")
  const { run, error, setError } = useRun()
  const place = useHashPlace("catalogues", () => setError(""))
  const client = useClient(api.partners, place.client || undefined)
  const listPage = useListPage({ resetOn: [place.client] })
  const catalogues = useECatalogues(api.catalogue, place.client || undefined, listPage.search ?? "", listPage.page)
  const viewer = usePdfViewer()
  const openPdf = (row: ECatalogue) => viewer.open({ url: row.downloadUrl, title: row.name, subtitle: [row.brand?.name, row.category?.name].filter(Boolean).join(" · ") || undefined })
  const upload = useCatalogueMutation(async ({ file, categoryId, brandId, name }: { file: File; categoryId: string; brandId: string; name: string | null }) =>
    api.catalogue.uploadECatalogue(place.client, { categoryId, brandId, name, uploadKey: await api.files.upload("e-catalogue", file) }))

  if (!canView) return <AccessRestricted />
  const owner = client.data

  return <section className="shared-catalogue feedback-console">
    <header className="catalogue-heading">
      <div>
        <p className="eyebrow">{area} / Catalogue</p>
        <ModuleTitle Icon={Icon} onBack={() => { location.hash = "overview" }} label="Back to dashboard">Upload e-catalogue</ModuleTitle>
        <p>Associate a PDF with its client, product category and brand.</p>
      </div>
    </header>
    {error && <p role="alert" className="catalogue-error">{error}</p>}
    <UploadForm Icon={Icon} clientId={place.client} onClient={id => place.go(id)} canAdd={canAdd} busy={upload.isPending} onError={setError}
      onUpload={input => run(() => upload.mutateAsync(input), result => `${result.name} uploaded (${result.code}).`).then(result => result.ok)} />
    {place.client ? <section aria-label="E-catalogues">
      <label className="catalogue-search">Search {owner ? `${owner.name} e-catalogues` : "e-catalogues"}<input {...listPage.searchProps} placeholder="Name or catalogue ID" /></label>
      <QueryState query={catalogues} label="the e-catalogues">{page => <>
        {page.items.length ? <div className="feedback-records">{page.items.map(row => <button key={row.id} type="button" onClick={() => openPdf(row)}>
          <span><strong>{row.name}</strong><small>{[owner?.name, row.brand?.name, row.category?.name, `${row.productCount} ${row.productCount === 1 ? "product" : "products"}`, `Open PDF · ${formatSize(row.sizeBytes)}`, formatDate(row.uploadedAtUtc)].filter(Boolean).join(" · ")}</small></span>
          <Icon name="Download" size={18} />
        </button>)}</div> : <p>No e-catalogues for this client yet.</p>}
        <ListPager list={listPage} total={page.totalCount} label="e-catalogues" busy={catalogues.isPlaceholderData} />
      </>}</QueryState>
    </section> : <p className="record-count">Choose a client to see its e-catalogues.</p>}
    {viewer.element}
  </section>
}

function UploadForm({ Icon, clientId, onClient, canAdd, busy, onUpload, onError }: {
  Icon: IconType; clientId: string; onClient: (id: string) => void; canAdd: boolean; busy: boolean; onError: (message: string) => void
  onUpload: (input: { file: File; categoryId: string; brandId: string; name: string | null }) => Promise<boolean>
}) {
  const api = useApi()
  const clients = useClients(api.partners, { pageSize: 100 })
  const categories = useCategories(api.catalogue)
  const brands = useBrands(api.catalogue, clientId || undefined)
  const [categoryId, setCategoryId] = useState("")
  const [brandId, setBrandId] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [round, setRound] = useState(0)
  const brandChoices = (brands.data?.items ?? []).filter(brand => !categoryId || brand.categories.some(category => category.id === categoryId))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = optional(text(new FormData(event.currentTarget), "name"))
    try {
      if (!clientId) throw new InputError("Choose the client.")
      if (!categoryId || !brandId) throw new InputError("Choose the product category and brand.")
      if (!file) throw new InputError("Attach the catalogue PDF.")
      const badFile = fileProblem(file, FILE_RULES.pdf)
      if (badFile) throw new InputError(badFile)
      onError("")
    } catch (caught) {
      onError((caught as InputError).message)
      return
    }
    if (await onUpload({ file, categoryId, brandId, name })) { setFile(null); setCategoryId(""); setBrandId(""); setRound(round + 1) }
  }

  return <form className="feedback-panel feedback-grid" key={round} noValidate onSubmit={event => void submit(event)}>
    <label>Client<SelectControl Icon={Icon} required value={clientId} onChange={event => { onClient(event.target.value); setCategoryId(""); setBrandId("") }}>
      <option value="">Choose client</option>{clients.data?.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </SelectControl></label>
    <label>Product Category<SelectControl Icon={Icon} required value={categoryId} onChange={event => { setCategoryId(event.target.value); setBrandId("") }}>
      <option value="">Choose category</option>{categories.data?.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
    </SelectControl></label>
    <label>Brand<SelectControl Icon={Icon} required value={brandId} onChange={event => setBrandId(event.target.value)}>
      <option value="">{categoryId && !brandChoices.length ? "No brand in this category" : "Choose a brand"}</option>{brandChoices.map(brand => <option key={brand.id} value={brand.id}>{brand.name} ({brand.code})</option>)}
    </SelectControl></label>
    <label>Upload File<FileUpload Icon={Icon} aria-label="Upload File" accept="application/pdf" placeholder="Choose a PDF" helper="PDF only · maximum 20 MB." onChange={event => setFile(event.target.files?.[0] ?? null)} /></label>
    <label>Catalogue name (optional)<input name="name" maxLength={200} placeholder="The file's name" /></label>
    {canAdd && <div className="full feedback-actions">
      <button type="submit" className="catalogue-button" disabled={busy} aria-busy={busy}><Icon name="Upload" size={18} />{busy ? "Uploading…" : "Upload e-catalogue"}</button>
    </div>}
  </form>
}
