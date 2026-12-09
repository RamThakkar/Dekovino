import { useBrands, useCatalogueMutation, useCategories, useClient, useECatalogues, type ECatalogue } from "@dekovino/api-client"
import { FILE_RULES, QueryState, fileProblem, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { FeedbackTable } from "@dekovino/portal-kit/FeedbackTable"
import { FileUpload } from "@dekovino/portal-kit/FileUpload"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import { usePdfViewer } from "@dekovino/portal-kit/PdfViewer"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import "@dekovino/portal-kit/catalogue-console.css"
import "@dekovino/portal-kit/feedback.css"
import { useState, type FormEvent } from "react"
import "./admin-console.css"
import { can } from "./permissions"
import { AccessRestricted, ClientDirectory, formatDate, formatSize, InputError, ListPager, optional, text, useHashPlace, useRun, type IconType } from "./shared"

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
        <ModuleTitle Icon={Icon} onBack={() => { if (place.client) place.go(); else location.hash = "overview" }} label={place.client ? "Back to clients" : "Back to dashboard"}>
          {owner ? `${owner.name} e-catalogues` : "Upload e-catalogue"}
        </ModuleTitle>
        <p>{owner ? "Upload a catalogue PDF for one of this client's brands." : "Choose a client to see and upload their catalogue PDFs."}</p>
      </div>
    </header>
    {error && <p role="alert" className="catalogue-error">{error}</p>}
    {!place.client ? <ClientDirectory Icon={Icon} onOpen={id => place.go(id)} /> : <>
      {canAdd && <UploadForm Icon={Icon} clientId={place.client} busy={upload.isPending} onError={setError}
        onUpload={input => run(() => upload.mutateAsync(input), result => `${result.name} uploaded (${result.code}).`).then(result => result.ok)} />}
      <label className="partner-directory-search">Search e-catalogues<input {...listPage.searchProps} placeholder="Name or catalogue ID" /></label>
      <QueryState query={catalogues} label="the e-catalogues">{page => <><FeedbackTable<ECatalogue> totalCount={page.totalCount} rows={page.items} Icon={Icon} label="E-catalogues" initialSort="uploaded" initialDirection="desc"
        onOpen={openPdf} columns={[
          { key: "name", label: "Catalogue", value: row => row.name, render: row => <strong className="table-record-name">{row.name}</strong> },
          { key: "code", label: "Catalogue ID", value: row => row.code },
          { key: "category", label: "Category", value: row => row.category?.name ?? "" },
          { key: "brand", label: "Brand", value: row => row.brand?.name ?? "" },
          { key: "products", label: "Products", value: row => String(row.productCount).padStart(5, "0"), render: row => String(row.productCount) },
          { key: "file", label: "PDF", value: row => String(row.sizeBytes), render: row => <button type="button" className="pdf-open-link" onClick={() => openPdf(row)}>Open · {formatSize(row.sizeBytes)}</button> },
          { key: "uploaded", label: "Uploaded", value: row => row.uploadedAtUtc, render: row => formatDate(row.uploadedAtUtc) },
        ]} />
            <ListPager list={listPage} total={page.totalCount} label="e-catalogues" busy={catalogues.isPlaceholderData} /></>}</QueryState>
    </>}
    {viewer.element}
  </section>
}

function UploadForm({ Icon, clientId, busy, onUpload, onError }: {
  Icon: IconType; clientId: string; busy: boolean; onError: (message: string) => void
  onUpload: (input: { file: File; categoryId: string; brandId: string; name: string | null }) => Promise<boolean>
}) {
  const api = useApi()
  const categories = useCategories(api.catalogue)
  const brands = useBrands(api.catalogue, clientId)
  const [categoryId, setCategoryId] = useState("")
  const [brandId, setBrandId] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [round, setRound] = useState(0)
  const brandChoices = (brands.data?.items ?? []).filter(brand => !categoryId || brand.categories.some(category => category.id === categoryId))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = optional(text(new FormData(event.currentTarget), "name"))
    try {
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
    <h2 className="full">Upload e-catalogue</h2>
    <label>Product category<SelectControl Icon={Icon} value={categoryId} onChange={event => { setCategoryId(event.target.value); setBrandId("") }}>
      <option value="">Choose a category</option>{categories.data?.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
    </SelectControl></label>
    <label>Brand<SelectControl Icon={Icon} value={brandId} onChange={event => setBrandId(event.target.value)}>
      <option value="">{categoryId && !brandChoices.length ? "No brand in this category" : "Choose a brand"}</option>{brandChoices.map(brand => <option key={brand.id} value={brand.id}>{brand.name} ({brand.code})</option>)}
    </SelectControl></label>
    <label>Catalogue name (optional)<input name="name" maxLength={200} placeholder="The file's name" /></label>
    <label>Catalogue PDF<FileUpload Icon={Icon} aria-label="Catalogue PDF" accept="application/pdf" placeholder="Attach the PDF" helper="PDF · up to 10 MB" onChange={event => setFile(event.target.files?.[0] ?? null)} /></label>
    <div className="full feedback-actions">
      <button type="submit" className="catalogue-button" disabled={busy}><Icon name="Upload" size={18} />{busy ? "Uploading…" : "Upload e-catalogue"}</button>
    </div>
  </form>
}
