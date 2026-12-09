import { overviewKeys, useDesignRequestActions, useStoreProduct, useStoreProducts, useStoreProductsById, type DesignRequest, type Hotspot } from "@dekovino/api-client"
import { fieldError, formError, useApi, useNotify, useDebouncedValue } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { surfaceCentre, surfaceFromPoints, surfaceStyle, type ScenePoint } from "@dekovino/portal-kit/room-scene"
import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react"
import { Button } from "./ui"

const MAX_HOTSPOTS = 20
const MAX_POINTS = 40
const MAX_SUGGESTIONS = 8
const round = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 100000) / 100000
const newId = () => `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** A suggested design: its picture and name, from the storefront. */
function ProductChip({ id, pick, onPick, onRemove, disabled }: { id: string; pick: boolean; onPick: () => void; onRemove: () => void; disabled: boolean }) {
  const product = useStoreProduct(useApi().store, id).data?.product
  return <li className="hotspot-product" data-pick={pick}>
    {product ? <img src={product.thumbnailUrl} alt="" /> : <span className="hotspot-product-blank" />}
    <span><strong>{product?.name ?? "Loading…"}</strong><small>{product ? `${product.brand.name} · ${product.designCode}` : ""}</small></span>
    <button type="button" className="button button-quiet" aria-pressed={pick} disabled={disabled} onClick={onPick}>{pick ? "Designer's pick" : "Make pick"}</button>
    <button type="button" className="icon-button" aria-label={`Remove ${product?.name ?? "design"}`} disabled={disabled} onClick={onRemove}><LocalIcon name="X" size={16} /></button>
  </li>
}

/** Finds storefront designs to suggest for a hotspot. */
function ProductSearch({ onAdd, exclude }: { onAdd: (id: string) => void; exclude: string[] }) {
  const api = useApi()
  const [term, setTerm] = useState("")
  // Search as you type, once typing pauses, from 2 characters.
  const search = useDebouncedValue(term.trim())
  const results = useStoreProducts(api.store, { search: search || undefined, pageSize: 8 }, search.length >= 2)
  return <div className="hotspot-search">
    <label>Suggest a design<input type="search" value={term} maxLength={256} autoComplete="off" onChange={event => setTerm(event.target.value)} placeholder="Search name or design code" /></label>
    {search.length >= 2 && term.trim().length >= 2 && <ul aria-label="Designs found" aria-busy={results.isFetching || undefined}>{(results.data?.items ?? []).filter(item => !exclude.includes(item.id)).map(item => <li key={item.id}>
      <button type="button" onClick={() => { onAdd(item.id); setTerm("") }}><img src={item.thumbnailUrl} alt="" /><span><strong>{item.name}</strong><small>{item.brand.name} · {item.designCode}</small></span><LocalIcon name="Plus" size={16} /></button>
    </li>)}{results.data?.items.length === 0 && <li className="hotspot-search-empty">No designs found.</li>}</ul>}
  </div>
}

/**
 * The hotspot editor: the designer outlines the changeable areas of the customer's room
 * photo (click the corners, drag them to adjust), names them, and suggests designs with a
 * pick for each. The customer then tries any design on them in the visualizer.
 */
export function HotspotEditor({ request, canEdit }: { request: DesignRequest; canEdit: boolean }) {
  const api = useApi()
  const notify = useNotify()
  const actions = useDesignRequestActions(api.designerRequests, api.files, [overviewKeys.all])
  const [hotspots, setHotspots] = useState<Hotspot[]>(request.hotspots)
  const [selected, setSelected] = useState<string | null>(request.hotspots[0]?.id ?? null)
  const [drawing, setDrawing] = useState<ScenePoint[] | null>(null)
  const [preview, setPreview] = useState(true)
  const [error, setError] = useState("")
  const [dirty, setDirty] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const dragging = useRef<{ hotspot: string; point: number } | null>(null)
  const editable = canEdit && request.status === "InProgress"
  const current = hotspots.find(item => item.id === selected)
  const picks = useStoreProductsById(api.store, hotspots.map(item => item.pickProductId).filter((id): id is string => !!id))

  const change = (next: Hotspot[]) => { setHotspots(next); setDirty(true); setError("") }
  const update = (id: string, patch: Partial<Hotspot>) => change(hotspots.map(item => (item.id === id ? { ...item, ...patch } : item)))
  const pointAt = (event: { clientX: number; clientY: number }): ScenePoint => {
    const box = stage.current!.getBoundingClientRect()
    return { x: round((event.clientX - box.left) / box.width), y: round((event.clientY - box.top) / box.height) }
  }

  function finishDrawing(points: ScenePoint[]) {
    if (points.length < 3) { setError("Click at least 3 corners to outline the area."); return }
    const hotspot: Hotspot = { id: newId(), name: `Area ${hotspots.length + 1}`, points, suggestedProductIds: [], pickProductId: null }
    change([...hotspots, hotspot])
    setSelected(hotspot.id)
    setDrawing(null)
  }

  function stageClick(event: ReactPointerEvent<HTMLDivElement>) {
    if (!drawing || !editable || (event.target as Element).closest("button")) return
    const point = pointAt(event)
    const first = drawing[0]
    const box = stage.current!.getBoundingClientRect()
    // Clicking near the first corner closes the outline.
    if (first && drawing.length >= 3 && Math.hypot((point.x - first.x) * box.width, (point.y - first.y) * box.height) < 14) { finishDrawing(drawing); return }
    if (drawing.length >= MAX_POINTS) { setError(`An outline can have at most ${MAX_POINTS} corners.`); return }
    setDrawing([...drawing, point])
  }

  function moveCorner(event: ReactPointerEvent<SVGSVGElement>) {
    const drag = dragging.current
    if (!drag) return
    const point = pointAt(event)
    setHotspots(list => list.map(item => (item.id === drag.hotspot ? { ...item, points: item.points.map((p, i) => (i === drag.point ? point : p)) } : item)))
    setDirty(true)
  }

  async function save() {
    try {
      await actions.saveHotspots.mutateAsync({ id: request.id, hotspots })
      setDirty(false)
      notify.success(hotspots.length ? `${hotspots.length} hotspot${hotspots.length === 1 ? "" : "s"} saved. Select Return to customer when the room is ready.` : "Hotspots removed.")
    } catch (caught) {
      setError(fieldError(caught, "hotspots") ?? formError(caught))
    }
  }

  if (!request.referenceImageUrl) {
    return <section className="upload-panel"><div><p className="eyebrow">Room hotspots</p><h3>No room photo</h3><p>The customer didn't upload a photo, so there is nothing to mark. Attach a final image instead.</p></div></section>
  }

  return <section className="hotspot-editor" aria-label="Room hotspots">
    <header className="hotspot-head">
      <div><p className="eyebrow">Room hotspots</p><h3>Mark the areas the customer can change</h3>
        <p>{editable ? "Select Add hotspot, click the corners of a wall, door or panel, then click the first corner (or Finish) to close it. Drag a corner to adjust it." : request.status === "Delivered" ? "Returned to the customer: they try designs on these areas in the visualizer." : "Start the design to mark hotspots."}</p></div>
      <div className="hotspot-tools">
        <label className="hotspot-toggle"><input type="checkbox" checked={preview} onChange={event => setPreview(event.target.checked)} /> Show picks</label>
        {editable && !drawing && <Button kind="quiet" icon="Plus" disabled={hotspots.length >= MAX_HOTSPOTS} onClick={() => { setDrawing([]); setSelected(null); setError("") }}>Add hotspot</Button>}
        {drawing && <><Button kind="quiet" icon="Check" disabled={drawing.length < 3} onClick={() => finishDrawing(drawing)}>Finish</Button><Button kind="quiet" icon="Undo2" disabled={!drawing.length} onClick={() => setDrawing(drawing.slice(0, -1))}>Undo corner</Button><Button kind="quiet" icon="X" onClick={() => setDrawing(null)}>Cancel</Button></>}
      </div>
    </header>
    <div className="hotspot-workspace">
      <div ref={stage} className={`hotspot-stage ${drawing ? "is-drawing" : ""} ${preview ? "shows-picks" : ""}`} onPointerUp={stageClick}>
        <img src={request.referenceImageUrl} alt={`The customer's room photo for ${request.code}`} draggable={false} />
        {preview && hotspots.map(item => {
          const pick = item.pickProductId ? picks[item.pickProductId] : undefined
          return pick ? <img key={`tex-${item.id}`} className="hotspot-texture" style={surfaceStyle(surfaceFromPoints(item.id, item.name, item.points))} src={pick.imageUrl} alt="" draggable={false} /> : null
        })}
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true" onPointerMove={moveCorner} onPointerUp={() => { dragging.current = null }} onPointerLeave={() => { dragging.current = null }}>
          {hotspots.map(item => <polygon key={item.id} className={item.id === selected ? "is-selected" : ""} points={item.points.map(p => `${p.x},${p.y}`).join(" ")} onPointerDown={() => !drawing && setSelected(item.id)} />)}
          {drawing && drawing.length > 0 && <polyline className="is-drawing" points={drawing.map(p => `${p.x},${p.y}`).join(" ")} />}
          {editable && current && !drawing && current.points.map((p, index) => <circle key={index} cx={p.x} cy={p.y} r={0.009} className="hotspot-corner" onPointerDown={event => { event.stopPropagation(); (event.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(event.pointerId); dragging.current = { hotspot: current.id, point: index } }} />)}
          {drawing?.map((p, index) => <circle key={`d${index}`} cx={p.x} cy={p.y} r={0.007} className="hotspot-corner" />)}
        </svg>
        {hotspots.map((item, index) => <button key={`n-${item.id}`} type="button" className="hotspot-number" style={surfaceCentre(surfaceFromPoints(item.id, item.name, item.points))} aria-pressed={item.id === selected} aria-label={`Select ${item.name}`} onClick={() => setSelected(item.id)}>{index + 1}</button>)}
      </div>
      <aside className="hotspot-panel">
        <ol className="hotspot-list" aria-label="Hotspots">{hotspots.map((item, index) => <li key={item.id}><button type="button" aria-current={item.id === selected ? "true" : undefined} onClick={() => setSelected(item.id)}><b>{index + 1}</b>{item.name}<small>{item.suggestedProductIds.length} suggested</small></button></li>)}</ol>
        {!hotspots.length && !drawing && <p className="hotspot-empty">No hotspots yet.</p>}
        {current && <div className="hotspot-details">
          <label>Name<input value={current.name} maxLength={80} disabled={!editable} onChange={event => update(current.id, { name: event.target.value })} placeholder="Feature wall, wardrobe door…" /></label>
          <p className="eyebrow">Suggested designs</p>
          <ul className="hotspot-products">{current.suggestedProductIds.map(id => <ProductChip key={id} id={id} pick={current.pickProductId === id} disabled={!editable}
            onPick={() => update(current.id, { pickProductId: current.pickProductId === id ? null : id })}
            onRemove={() => update(current.id, { suggestedProductIds: current.suggestedProductIds.filter(item => item !== id), pickProductId: current.pickProductId === id ? null : current.pickProductId })} />)}</ul>
          {!current.suggestedProductIds.length && <p className="hotspot-empty">The customer can try any design; suggestions show first.</p>}
          {editable && current.suggestedProductIds.length < MAX_SUGGESTIONS && <ProductSearch exclude={current.suggestedProductIds} onAdd={id => update(current.id, { suggestedProductIds: [...current.suggestedProductIds, id], pickProductId: current.pickProductId ?? id })} />}
          {editable && <Button kind="danger" icon="Trash2" onClick={() => { change(hotspots.filter(item => item.id !== current.id)); setSelected(null) }}>Remove hotspot</Button>}
        </div>}
      </aside>
    </div>
    {error && <p className="feedback feedback-error" role="alert">{error}</p>}
    {editable && <footer className="hotspot-foot"><span>{dirty ? "Unsaved changes" : request.hotspots.length ? "All changes saved" : ""}</span><Button icon="Save" disabled={!dirty || actions.saveHotspots.isPending || !!drawing} onClick={() => void save()}>{actions.saveHotspots.isPending ? "Saving…" : "Save hotspots"}</Button></footer>}
  </section>
}
