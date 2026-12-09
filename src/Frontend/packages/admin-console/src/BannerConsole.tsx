import { useBanners, useCatalogueMutation, type Banner, type BannerInput, type BannerState, type PublicationStatus } from "@dekovino/api-client"
import { FILE_RULES, QueryState, fileProblem, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { FeedbackTable } from "@dekovino/portal-kit/FeedbackTable"
import { FileUpload } from "@dekovino/portal-kit/FileUpload"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import "@dekovino/portal-kit/catalogue-console.css"
import "@dekovino/portal-kit/feedback.css"
import "@dekovino/portal-kit/record-toolbar.css"
import { useState, type FormEvent } from "react"
import "./admin-console.css"
import { can } from "./permissions"
import { AccessRestricted, ConfirmRemove, Facts, formatDate, InputError, ListPager, optional, text, today, useHashPlace, useRun, type IconType } from "./shared"

export interface BannerConsoleProps {
  Icon: IconType
  area?: "Admin" | "Designer"
}

const states: BannerState[] = ["Published", "Draft", "Expired"]
// The storefront's own pages only (the API checks the same pattern).
const linkPattern = /^#[a-z][a-z0-9/?=&%:._-]*$/
type BannerFields = Omit<BannerInput, "imageUploadKey">

/**
 * Storefront banners on the API: list in display order, search, filter by state, add with
 * the image, edit, remove. Platform-wide (no client). Follows SuperAdmin.Banners.*.
 */
export function BannerConsole({ Icon, area = "Admin" }: BannerConsoleProps) {
  const api = useApi()
  const { user } = useSession()
  const canView = can(user, "Banners")
  const canAdd = can(user, "Banners", "Add")
  const canEdit = can(user, "Banners", "Edit")
  const { run, error, setError } = useRun()
  const [editing, setEditing] = useState<Banner | "new" | null>(null)
  const [removing, setRemoving] = useState(false)
  const [status, setStatus] = useState("")
  const place = useHashPlace("banners", () => { setEditing(null); setRemoving(false); setError("") })
  const listPage = useListPage({ resetOn: [status] })
  const banners = useBanners(api.catalogue, { search: listPage.search, ...listPage.page, ...(status ? { status: status as BannerState } : {}) })
  // The detail comes from the unfiltered list, so a saved banner shows even if it leaves the filter.
  const all = useBanners(api.catalogue)
  const detail = place.record ? (all.data?.items.find(item => item.id === place.record) ?? banners.data?.items.find(item => item.id === place.record)) : undefined

  const save = useCatalogueMutation(async ({ fields, image, previous }: { fields: BannerFields; image: File | null; previous: Banner | null }) => {
    const input: BannerInput = { ...fields, imageUploadKey: image ? await api.files.upload("banner-image", image) : null }
    return previous ? api.catalogue.updateBanner(previous.id, input) : api.catalogue.createBanner(input)
  })
  const remove = useCatalogueMutation((id: string) => api.catalogue.removeBanner(id))

  if (!canView) return <AccessRestricted />

  function back() {
    if (editing) { setEditing(null); setError("") }
    else if (place.record) place.go()
    else location.hash = "overview"
  }

  async function submit(fields: BannerFields, image: File | null, previous: Banner | null) {
    const saved = await run(() => save.mutateAsync({ fields, image, previous }), result => `${result.name} saved.`)
    if (saved.ok) { setEditing(null); place.go("", saved.value.id) }
  }

  return <section className="shared-catalogue feedback-console">
    <header className="catalogue-heading">
      <div>
        <p className="eyebrow">{area} / Catalogue</p>
        <ModuleTitle Icon={Icon} onBack={back} label={place.record ? "Back to banners" : "Back to dashboard"}>Banners</ModuleTitle>
        <p>Set banner images, display order, links and expiry dates for the storefront.</p>
      </div>
      {!place.record && !editing && canAdd && <button type="button" className="catalogue-button" onClick={() => { setEditing("new"); setError("") }}><Icon name="Plus" size={18} />Add banner</button>}
    </header>
    {error && <p role="alert" className="catalogue-error">{error}</p>}

    {editing ? <BannerForm Icon={Icon} editing={editing} busy={save.isPending} onError={setError}
        onSubmit={(fields, image, previous) => void submit(fields, image, previous)} onCancel={() => { setEditing(null); setError("") }} />
      : place.record ? <QueryState query={all} label="the banner">{() => detail ? <article className="feedback-panel catalogue-record">
          <img className="catalogue-record-image catalogue-banner-image" src={detail.imageUrl} alt={`${detail.name} banner`} />
          <h2>{detail.name}</h2>
          <Facts label="Banner details" facts={[
            ["Banner ID", detail.code], ["Status", detail.status], ["Display order", String(detail.sequence)],
            ["Expires", detail.expiresOn ? formatDate(detail.expiresOn) : "No expiry"], ["Link", detail.link ?? "None"],
            ["Button label", detail.actionLabel], ["Description", detail.description ?? "Not provided"], ["Updated", formatDate(detail.updatedAtUtc)],
          ]} />
          {canEdit && <div className="feedback-actions">
            <button type="button" className="catalogue-button" onClick={() => { setEditing(detail); setError("") }}><Icon name="Pencil" size={18} />Edit banner</button>
            <button type="button" onClick={() => setRemoving(true)}><Icon name="Trash2" size={18} />Remove banner</button>
          </div>}
          {canEdit && removing && <ConfirmRemove name={detail.name} busy={remove.isPending} onCancel={() => setRemoving(false)}
            onConfirm={() => void run(() => remove.mutateAsync(detail.id), () => `${detail.name} removed.`).then(result => { if (result.ok) place.go() })} />}
        </article> : <p>This banner no longer exists.</p>}</QueryState>
      : <>
          <section className="record-toolbar" aria-label="Banner filters">
            <div className="record-toolbar-main catalogue-filters">
              <label>Search banners<input {...listPage.searchProps} placeholder="Name or banner ID" /></label>
              <label>Status<SelectControl Icon={Icon} value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{states.map(value => <option key={value}>{value}</option>)}</SelectControl></label>
            </div>
          </section>
          <QueryState query={banners} label="the banners">{page => <><FeedbackTable<Banner> totalCount={page.totalCount} rows={page.items} Icon={Icon} label="Banners" initialSort="order" onOpen={row => place.go("", row.id)} columns={[
            { key: "name", label: "Banner", value: row => row.name, render: row => <span className="catalogue-row-name"><img src={row.imageUrl} alt="" loading="lazy" /><strong>{row.name}</strong></span> },
            { key: "order", label: "Display order", value: row => String(row.sequence).padStart(4, "0"), render: row => String(row.sequence) },
            { key: "status", label: "Status", value: row => row.status, render: row => <span className="table-status" data-status={row.status}>{row.status}</span> },
            { key: "expires", label: "Expires", value: row => row.expiresOn ?? "", render: row => row.expiresOn ? formatDate(row.expiresOn) : "No expiry" },
            { key: "link", label: "Link", value: row => row.link ?? "" },
          ]} />
            <ListPager list={listPage} total={page.totalCount} label="banners" busy={banners.isPlaceholderData} /></>}</QueryState>
        </>}
  </section>
}

function BannerForm({ Icon, editing, busy, onSubmit, onError, onCancel }: {
  Icon: IconType; editing: Banner | "new"; busy: boolean
  onSubmit: (fields: BannerFields, image: File | null, previous: Banner | null) => void; onError: (message: string) => void; onCancel: () => void
}) {
  const current = editing === "new" ? null : editing
  const [image, setImage] = useState<File | null>(null)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const sequence = text(form, "sequence")
    const link = text(form, "link")
    const expiresOn = text(form, "expiresOn")
    try {
      if (!text(form, "name")) throw new InputError("Enter the banner name.")
      if (!/^\d+$/.test(sequence) || Number(sequence) < 1) throw new InputError("The display order is a whole number from 1.")
      if (link && !linkPattern.test(link)) throw new InputError("Use an internal storefront link such as #catalogue.")
      if (!current && !image) throw new InputError("Attach the banner image.")
      const badFile = image && fileProblem(image, FILE_RULES.image)
      if (badFile) throw new InputError(badFile)
      if (expiresOn && expiresOn < today() && expiresOn !== current?.expiresOn) throw new InputError("The expiry date cannot be in the past.")
      onError("")
      onSubmit({
        name: text(form, "name"), description: optional(text(form, "description")), actionLabel: optional(text(form, "actionLabel")),
        link: optional(link), sequence: Number(sequence), expiresOn: optional(expiresOn), status: text(form, "status") as PublicationStatus,
      }, image, current)
    } catch (caught) {
      if (!(caught instanceof InputError)) throw caught
      onError(caught.message)
    }
  }

  return <form className="feedback-panel feedback-grid" noValidate onSubmit={submit}>
    <h2 className="full">{current ? `Edit ${current.name}` : "Add banner"}</h2>
    <label>Banner name<input name="name" required maxLength={150} defaultValue={current?.name ?? ""} /></label>
    <label>Display order<input name="sequence" inputMode="numeric" required defaultValue={current?.sequence ?? 1} /></label>
    <label>Link<input name="link" maxLength={300} placeholder="#catalogue" defaultValue={current?.link ?? ""} /></label>
    <label>Button label<input name="actionLabel" maxLength={50} placeholder="Explore" defaultValue={current?.actionLabel ?? ""} /></label>
    <label>Expiry date<input name="expiresOn" type="date" min={today()} defaultValue={current?.expiresOn ?? ""} /></label>
    <label>Status<SelectControl Icon={Icon} name="status" defaultValue={current && current.status !== "Draft" ? "Published" : "Draft"}><option>Draft</option><option>Published</option></SelectControl></label>
    <label className="full">Description<textarea name="description" maxLength={500} rows={2} defaultValue={current?.description ?? ""} /></label>
    <label className="full">Banner image<FileUpload Icon={Icon} aria-label="Banner image" accept="image/jpeg,image/png,image/webp" placeholder={current ? "Keep the current image" : "Attach the image"}
      helper="JPG, PNG or WebP · up to 12 MB · wide, about 3:1" onChange={event => setImage(event.target.files?.[0] ?? null)} /></label>
    <div className="full feedback-actions">
      <button type="submit" className="catalogue-button" disabled={busy}><Icon name="Save" size={18} />{busy ? "Saving…" : "Save banner"}</button>
      <button type="button" onClick={onCancel}>Cancel</button>
    </div>
  </form>
}
