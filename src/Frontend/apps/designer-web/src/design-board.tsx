import { myNotificationKeys, overviewKeys, useDesignRequestActions, useMyDesignRequest, useMyDesignRequests, type DesignRequest } from "@dekovino/api-client"
import { QueryState, useApi, useNotify, useSession, useListPage } from "@dekovino/app-shell"
import { Pagination } from "@dekovino/portal-kit/Pagination"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useEffect, useState, type ChangeEvent } from "react"
import { can } from "./access"
import { designStage, isOpen } from "./design-status"
import { HotspotEditor } from "./hotspot-editor"
import { Button, EmptyState, PageHeading, formatDate, statusClass } from "./ui"

// The design-result upload policy (Storage:UploadPolicies): checked here for a quick answer; the API checks again.
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"]
const MAX_BYTES = 12 * 1024 * 1024

const hashParams = () => new URLSearchParams(location.hash.split("?")[1])
const requestFromHash = () => hashParams().get("request") ?? ""
const hotspotsFromHash = () => hashParams().get("hotspots") === "1"

function RequestDetail({ request, onHotspots }: { request: DesignRequest; onHotspots: () => void }) {
  const api = useApi()
  const notify = useNotify()
  const { user } = useSession()
  const actions = useDesignRequestActions(api.designerRequests, api.files, [overviewKeys.all, myNotificationKeys.all])
  const canEdit = can(user, "designs", "edit")
  const stage = designStage(request)
  const open = isOpen(request)
  const hotspotsAvailable = !!request.referenceImageUrl && (request.status === "Assigned" || request.status === "InProgress" || request.status === "Delivered")
  const busy = actions.start.isPending || actions.attachImage.isPending || actions.returnToCustomer.isPending || actions.nudgeCustomer.isPending

  async function attach(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target
    const file = input.files?.[0]
    input.value = ""
    if (!file) return
    if (!IMAGE_TYPES.includes(file.type)) { notify.error("Choose a PNG, JPG or WebP image for the final visualisation."); return }
    if (file.size > MAX_BYTES) { notify.error("The image is larger than 12 MB. Choose a smaller file."); return }
    await actions.attachImage.mutateAsync({ id: request.id, file })
    notify.success(`${file.name} attached. Select Return to customer when it is final.`)
  }

  const run = (action: Promise<unknown>, done: string) => { void action.then(() => notify.success(done), () => undefined) }

  return <section className="request-board" aria-label={`Request ${request.code}`}>
    <header className="request-head">
      <div><span className={statusClass(stage)}>{stage}</span><h2>{request.title}</h2><p>{request.code} · {request.customerName}</p>
        <div className="request-head-actions">
          {hotspotsAvailable && <button type="button" className="button button-hotspot" disabled={request.status === "Assigned"} title={request.status === "Assigned" ? "Start the design first" : undefined} onClick={onHotspots}><LocalIcon name="PencilRuler" size={18} />{request.status === "Delivered" ? "View hotspots" : "Create Hotspot"}</button>}
          <Button kind="quiet" icon="Bell" disabled={!canEdit || !open || busy} onClick={() => run(actions.nudgeCustomer.mutateAsync(request.id), `${request.customerName} was reminded about ${request.code}.`)}>Nudge end user</Button>
        </div>
      </div>
    </header>
    <div className="handoff-rail" aria-label="Design handoff stages">
      <div data-done="true"><span><LocalIcon name="Image" size={20} /></span><b>Original received</b><small>{formatDate(request.raisedAtUtc)}</small></div><i></i>
      <div data-done={!!request.startedAtUtc}><span><LocalIcon name="PencilRuler" size={20} /></span><b>Design in progress</b><small>{formatDate(request.startedAtUtc, "Not started")}</small></div><i></i>
      <div data-done={request.status === "Delivered"}><span><LocalIcon name="Send" size={20} /></span><b>Returned</b><small>{formatDate(request.deliveredAtUtc, "Pending")}</small></div>
    </div>
    <div className="brief-grid">
      <section className="image-placeholder">
        <div className="room-art">{request.referenceImageUrl
          ? <img src={request.referenceImageUrl} alt={`The customer's room photo for ${request.code}`} />
          : <LocalIcon name="ImageOff" size={34} />}</div>
        <div><p className="eyebrow">Original room image</p><strong>{request.hasReferenceImage ? "Customer's room photo" : "No photo was uploaded"}</strong><small>Visible only to you and the customer.</small></div>
      </section>
      <section className="brief-copy"><p className="eyebrow">Customer brief</p><h3>{request.brief || "No brief was given."}</h3>
        <dl><div><dt>Raised on</dt><dd>{formatDate(request.raisedAtUtc)}</dd></div>{request.customerMobile && <div><dt>Customer mobile</dt><dd>{request.customerMobile}</dd></div>}</dl>
      </section>
    </div>
    {request.status === "Assigned" && <section className="upload-panel"><div><p className="eyebrow">Next step</p><h3>Start this design</h3><p>Starting tells the platform you are working on it.</p></div><span /><Button icon="PencilRuler" disabled={!canEdit || busy} onClick={() => run(actions.start.mutateAsync(request.id), `${request.code} is in progress.`)}>Start design</Button></section>}
    {request.status === "InProgress" && request.isReadyToReturn && !request.hotspots.length && <p className="feedback">Final image attached. Select Return to customer to complete this request.</p>}
    {(request.status === "InProgress" || request.status === "Delivered") && (request.referenceImageUrl
      ? <p className="hotspot-summary"><LocalIcon name="PencilRuler" size={16} /> {request.hotspots.length ? `${request.hotspots.length} area${request.hotspots.length === 1 ? "" : "s"} marked on the customer's photo.` : "No areas marked yet. Select Create Hotspot to outline the surfaces customers can change."}</p>
      : <HotspotEditor request={request} canEdit={canEdit} />)}
    {(request.status === "InProgress" || (request.status === "Delivered" && request.hasResultImage)) && <section className="upload-panel">
      <div><p className="eyebrow">Final image (optional)</p><h3>{request.hasResultImage ? "Final image attached" : request.hotspots.length ? "Add a finished picture too" : "Or attach a finished image"}</h3>
        {request.resultImageUrl ? <a href={request.resultImageUrl} target="_blank" rel="noreferrer">Open the attached image</a> : <p>{request.referenceImageUrl ? "Not needed: Publish to customer sends the room with your areas and picks." : "For a request without a room photo. PNG, JPG or WebP, up to 12 MB."}</p>}</div>
      {request.status === "InProgress" ? <>
        <label className="button button-quiet" aria-disabled={!canEdit || busy}><LocalIcon name="Paperclip" size={18} /><span>{actions.attachImage.isPending ? "Uploading…" : request.hasResultImage ? "Replace image" : "Choose image"}</span><input aria-label="Final image" disabled={!canEdit || busy} type="file" accept={IMAGE_TYPES.join(",")} onChange={event => void attach(event).catch(() => undefined)} /></label>
        <Button icon="Send" disabled={!canEdit || busy || !request.isReadyToReturn} onClick={() => run(actions.returnToCustomer.mutateAsync(request.id), `${request.code} was returned to ${request.customerName}.`)}>Return to customer</Button>
      </> : <><span /><span className="status success">Returned {formatDate(request.deliveredAtUtc)}</span></>}
    </section>}
  </section>
}

/** The request board: the designer's assigned requests, and the work on the selected one. */
export function DesignBoard() {
  const api = useApi()
  const { user } = useSession()
  const [sort, setSort] = useState<"desc" | "asc">("desc")
  const [selectedId, setSelectedId] = useState(requestFromHash)
  const [hotspotPage, setHotspotPage] = useState(hotspotsFromHash)
  const list = useListPage({ resetOn: [sort] })
  const query = useMyDesignRequests(api.designerRequests, { oldestFirst: sort === "asc", ...list.page })
  // A request opened by link may be on another page: load it on its own.
  const opened = useMyDesignRequest(api.designerRequests, selectedId || undefined)
  useEffect(() => {
    const sync = () => { setSelectedId(requestFromHash()); setHotspotPage(hotspotsFromHash()) }
    addEventListener("hashchange", sync); addEventListener("popstate", sync)
    return () => { removeEventListener("hashchange", sync); removeEventListener("popstate", sync) }
  }, [])

  function select(id: string) {
    history.pushState(null, "", "#designs?request=" + encodeURIComponent(id))
    setSelectedId(id); setHotspotPage(false)
  }
  function openHotspots(id: string, on: boolean) {
    history.pushState(null, "", "#designs?request=" + encodeURIComponent(id) + (on ? "&hotspots=1" : ""))
    setSelectedId(id); setHotspotPage(on)
    document.getElementById("main-content")?.scrollTo({ top: 0 })
  }

  return <>
    {!hotspotPage && <PageHeading eyebrow="Custom design console" title="Request board" text="Keep the customer brief, final image and handoff state in one working view." />}
    <QueryState query={query} label="your design requests">{page => {
      const selected = page.items.find(item => item.id === selectedId) ?? (selectedId ? opened.data : undefined) ?? page.items[0]
      if (!selected) return <EmptyState icon="Inbox" title="No design requests" text="Requests assigned to you will appear here." />
      if (hotspotPage && selected.referenceImageUrl) return <div className="hotspot-page">
        <button type="button" className="pill hotspot-back" onClick={() => openHotspots(selected.id, false)}><LocalIcon name="ArrowLeft" size={16} />Back to request</button>
        <p className="hotspot-page-for">{selected.code} · {selected.customerName} · {selected.title}</p>
        <HotspotEditor key={`${selected.id}-${selected.hotspots.length}`} request={selected} canEdit={can(user, "designs", "edit")} />
      </div>
      return <div className="request-layout">
        <aside className="request-list" aria-label="Design requests">
          <label>Sort Raised on<SelectControl Icon={LocalIcon} aria-label="Sort Raised on" value={sort} onChange={event => setSort(event.target.value as "desc" | "asc")}><option value="desc">Newest first</option><option value="asc">Oldest first</option></SelectControl></label>
          {page.items.map(request => { const stage = designStage(request); return <button key={request.id} aria-current={request.id === selected.id ? "true" : undefined} onClick={() => select(request.id)}><span className={statusClass(stage)}>{stage}</span><strong>{request.title}</strong><small>{request.code} · {request.customerName}</small><small>Raised on: {formatDate(request.raisedAtUtc)}</small></button> })}
          <Pagination label="requests" pageNumber={list.pageNumber} pageSize={list.pageSize} totalCount={page.totalCount} onPage={list.setPage} onPageSize={list.setPageSize} busy={query.isPlaceholderData} />
        </aside>
        <RequestDetail key={selected.id} request={selected} onHotspots={() => openHotspots(selected.id, true)} />
      </div>
    }}</QueryState>
  </>
}
