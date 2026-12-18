import { useStoreProduct, useStoreProducts, useStoreProductsById, type Hotspot } from "@dekovino/api-client"
import { fieldError, formError, useApi, useDebouncedValue, useTransient } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { isValidPlane, planeFromOutline, DEFAULT_TEXTURE_WIDTH_CM } from "@dekovino/portal-kit/perspective"
import { surfaceFromHotspot, type ScenePoint } from "@dekovino/portal-kit/room-scene"
import { SurfaceTexture } from "@dekovino/portal-kit/SurfaceTexture"
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react"
import { Button } from "./ui"

const MAX_HOTSPOTS = 20
const MAX_POINTS = 40
const MAX_SUGGESTIONS = 8
const MAX_HOLES = 8
const EDGE_RADIUS = 7
const EDGE_STRENGTH = 60
const LOUPE_ZOOM = 4

/** The photo's edge strength (Sobel) at a reduced size, so points can be pulled onto the wall's real edges. */
type EdgeMap = { w: number; h: number; mag: Float32Array }
function edgeMapOf(image: HTMLImageElement): EdgeMap | null {
  try {
    const w = 800, h = Math.max(1, Math.round(w * image.naturalHeight / image.naturalWidth))
    const canvas = document.createElement("canvas")
    canvas.width = w; canvas.height = h
    const context = canvas.getContext("2d", { willReadFrequently: true })
    if (!context) return null
    context.drawImage(image, 0, 0, w, h)
    const { data } = context.getImageData(0, 0, w, h)
    const gray = new Float32Array(w * h)
    for (let i = 0; i < gray.length; i++) gray[i] = data[i * 4]! * 0.299 + data[i * 4 + 1]! * 0.587 + data[i * 4 + 2]! * 0.114
    const mag = new Float32Array(w * h)
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const gx = -gray[i - w - 1]! - 2 * gray[i - 1]! - gray[i + w - 1]! + gray[i - w + 1]! + 2 * gray[i + 1]! + gray[i + w + 1]!
      const gy = -gray[i - w - 1]! - 2 * gray[i - w]! - gray[i - w + 1]! + gray[i + w - 1]! + 2 * gray[i + w]! + gray[i + w + 1]!
      mag[i] = Math.hypot(gx, gy) / 4
    }
    return { w, h, mag }
  } catch { return null }  // a picture the browser won't let us read: no edge snapping
}

/** The strongest nearby edge (within a few pixels), or the point itself when there is none. */
function snapToEdge(map: EdgeMap | null, point: { x: number; y: number }): { x: number; y: number } {
  if (!map) return point
  const cx = Math.round(point.x * (map.w - 1)), cy = Math.round(point.y * (map.h - 1))
  let best = -1, bx = cx, by = cy
  for (let y = Math.max(1, cy - EDGE_RADIUS); y <= Math.min(map.h - 2, cy + EDGE_RADIUS); y++) {
    for (let x = Math.max(1, cx - EDGE_RADIUS); x <= Math.min(map.w - 2, cx + EDGE_RADIUS); x++) {
      const distance = Math.hypot(x - cx, y - cy)
      if (distance > EDGE_RADIUS) continue
      const score = map.mag[y * map.w + x]! * (1 - distance / (EDGE_RADIUS * 1.6))
      if (score > best) { best = score; bx = x; by = y }
    }
  }
  if (best < EDGE_STRENGTH) return point
  return { x: Math.round((bx / (map.w - 1)) * 100000) / 100000, y: Math.round((by / (map.h - 1)) * 100000) / 100000 }
}
const round = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 100000) / 100000
const MAX_HISTORY = 100
const ZOOMS = [1, 1.5, 2, 3, 4]
const SNAP_PIXELS = 10
/** Sample colours for the visualizer when no design is picked (view only, never saved). */
const SAMPLE_COLOURS = ["#d2a679", "#8fae8b", "#9bb7d4", "#c98f8f", "#d9d3c7"]
const newId = () => `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** Offered while typing a surface type; the designer can type anything else. */
export const COMMON_SURFACE_TYPES = ["Wall", "Wall panel", "Upper cabinet", "Lower cabinet", "Backsplash", "Wardrobe", "Door", "Bed back", "Table top", "TV unit"]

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

export type SceneEditorProps = {
  imageUrl: string
  imageAlt: string
  initialHotspots: Hotspot[]
  editable: boolean
  /** One line under the heading: what happens to this room. */
  help: ReactNode
  /** Earlier surface types, offered while typing. */
  surfaceTypes?: string[]
  /** Saves without publishing ("Save draft"). Throws the API's error. */
  onSave: (hotspots: Hotspot[]) => Promise<unknown>
  /** Saves and publishes in one step. Throws the API's error. */
  onPublish?: (hotspots: Hotspot[]) => Promise<unknown>
  publishLabel?: string
  /** Shown next to the buttons when nothing is unsaved (e.g. "Published on 4 Dec"). */
  savedNote?: string
  busy?: boolean
}

/**
 * Draws the changeable areas on a room photo: Add area, click the corners, click the first
 * corner (or Finish) to close; drag a corner to adjust. Each area has a name, an optional
 * surface type and suggested designs with a pick. Used for the scene library's sample rooms
 * and for a customer's own room.
 */
export function SceneEditor({ imageUrl, imageAlt, initialHotspots, editable, help, surfaceTypes = [], onSave, onPublish, publishLabel = "Publish", savedNote, busy }: SceneEditorProps) {
  const api = useApi()
  const listId = useId()
  const [hotspots, setHotspots] = useState<Hotspot[]>(initialHotspots)
  const [selected, setSelected] = useState<string | null>(initialHotspots[0]?.id ?? null)
  const [drawing, setDrawing] = useState<ScenePoint[] | null>(null)
  /** Drawing an excluded area (a hole) inside the selected polygon instead of a new polygon. */
  const [excluding, setExcluding] = useState(false)
  const [edgeSnap, setEdgeSnap] = useState(true)
  const [loupe, setLoupe] = useState<ScenePoint | null>(null)
  const edges = useRef<EdgeMap | null>(null)
  useEffect(() => {
    edges.current = null
    const image = new Image()
    image.crossOrigin = "anonymous"
    image.onload = () => { edges.current = edgeMapOf(image) }
    image.src = imageUrl
  }, [imageUrl])
  const [preview, setPreview] = useState(false)
  const [editing, setEditing] = useState(false)
  const [sample, setSample] = useState<Record<string, string>>({})
  const [ratio, setRatio] = useState(0.625)
  const [error, setError] = useTransient("", 10000)
  const [dirty, setDirty] = useState(false)
  const [working, setWorking] = useState<"save" | "publish" | null>(null)
  const [zoom, setZoom] = useState(1)
  const [corner, setCorner] = useState<number | null>(null)
  const [past, setPast] = useState<Hotspot[][]>([])
  const [future, setFuture] = useState<Hotspot[][]>([])
  const stage = useRef<HTMLDivElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const dragging = useRef<{ hotspot: string; point: number; plane: boolean; moved: boolean; link: number } | null>(null)
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  const latest = useRef(hotspots)
  useEffect(() => { latest.current = hotspots }, [hotspots])
  const current = hotspots.find(item => item.id === selected)
  const picks = useStoreProductsById(api.store, hotspots.map(item => item.pickProductId).filter((id): id is string => !!id))
  const typeChoices = [...new Set([...surfaceTypes, ...COMMON_SURFACE_TYPES])]

  const remember = () => { setPast(list => [...list.slice(-(MAX_HISTORY - 1)), latest.current]); setFuture([]) }
  const change = (next: Hotspot[]) => { remember(); setHotspots(next); setDirty(true); setError("") }
  const undo = () => {
    const before = past[past.length - 1]
    if (!before) return
    setPast(past.slice(0, -1)); setFuture([...future, hotspots]); setHotspots(before); setDirty(true); setCorner(null)
    if (selected && !before.some(item => item.id === selected)) setSelected(null)
  }
  const redo = () => {
    const after = future[future.length - 1]
    if (!after) return
    setFuture(future.slice(0, -1)); setPast([...past, hotspots]); setHotspots(after); setDirty(true); setCorner(null)
  }
  const update = (id: string, patch: Partial<Hotspot>) => change(hotspots.map(item => (item.id === id ? { ...item, ...patch } : item)))
  const pointAt = (event: { clientX: number; clientY: number }): ScenePoint => {
    const box = stage.current!.getBoundingClientRect()
    return { x: round((event.clientX - box.left) / box.width), y: round((event.clientY - box.top) / box.height) }
  }

  /** Pulls a point onto a nearby corner or edge of another area, so neighbouring surfaces meet exactly. */
  function snap(point: ScenePoint, skip: string, skipIndex: number, usePlane: boolean): ScenePoint {
    const box = stage.current!.getBoundingClientRect()
    const near = (a: ScenePoint, b: ScenePoint) => Math.hypot((a.x - b.x) * box.width, (a.y - b.y) * box.height)
    let best = point
    let bestDistance = SNAP_PIXELS
    for (const item of latest.current) {
      const targets = [...item.points, ...(item.plane ?? [])]
      targets.forEach((target, index) => {
        if (item.id === skip && index === skipIndex && (usePlane ? index >= item.points.length : index < item.points.length)) return
        const distance = near(point, target)
        if (distance < bestDistance) { best = target; bestDistance = distance }
      })
    }
    return best
  }

  function finishDrawing(points: ScenePoint[]) {
    if (points.length < 3) { setError("Click at least 3 corners to outline the area."); return }
    if (excluding && current) {
      update(current.id, { holes: [...(current.holes ?? []), points] })
      setDrawing(null); setExcluding(false)
      return
    }
    // A new area follows the wall's perspective from the start (its four extreme corners), so a design looks stuck on the wall
    // instead of floating flat on the photo. Drag the four square handles in Edit polygon to fit the real corners, or untick "Angled surface".
    const guess = points.length >= 4 ? planeFromOutline(points) : null
    const angled = guess && isValidPlane(guess) ? { plane: guess, textureRotation: 0 } : {}
    const hotspot: Hotspot = { id: newId(), name: `Area ${hotspots.length + 1}`, points, suggestedProductIds: [], pickProductId: null, surfaceType: null, ...angled }
    change([...hotspots, hotspot])
    setSelected(hotspot.id)
    setDrawing(null)
  }

  function stageClick(event: ReactPointerEvent<HTMLDivElement>) {
    if (!drawing || !editable || (event.target as Element).closest("button")) return
    const raw = pointAt(event)
    const vertex = snap(raw, "", -1, false)
    const point = vertex === raw && edgeSnap && !event.altKey ? snapToEdge(edges.current, raw) : vertex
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
    const raw = pointAt(event)
    const vertex = event.altKey ? raw : snap(raw, drag.hotspot, drag.point, drag.plane)
    const point = vertex === raw && edgeSnap && !event.altKey ? snapToEdge(edges.current, raw) : vertex
    setLoupe(raw)
    if (!drag.moved) { remember(); drag.moved = true }
    // One update per screen frame, so dragging a corner never queues more renders than the screen can show.
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      // A corner of the outline that sits on a corner of the angled plane moves with it, so fitting a wall stays one drag.
      setHotspots(list => list.map(item => {
        if (item.id !== drag.hotspot) return item
        const plane = item.plane ?? []
        if (drag.plane) return { ...item, plane: plane.map((p, i) => (i === drag.point ? point : p)), points: drag.link >= 0 ? item.points.map((p, i) => (i === drag.link ? point : p)) : item.points }
        return { ...item, points: item.points.map((p, i) => (i === drag.point ? point : p)), ...(drag.link >= 0 && item.plane ? { plane: plane.map((p, i) => (i === drag.link ? point : p)) } : {}) }
      }))
      setDirty(true)
    })
  }

  /** Adds a corner on the nearest edge of the selected outline (double-click the outline). */
  function addCorner(event: ReactMouseEvent) {
    if (!editable || drawing || !current || current.points.length >= MAX_POINTS) return
    const box = stage.current!.getBoundingClientRect()
    const at = pointAt(event)
    let best = -1
    let bestDistance = 12
    current.points.forEach((a, index) => {
      const b = current.points[(index + 1) % current.points.length]!
      const ax = a.x * box.width, ay = a.y * box.height, bx = b.x * box.width, by = b.y * box.height
      const px = at.x * box.width, py = at.y * box.height
      const lengthSquared = (bx - ax) ** 2 + (by - ay) ** 2 || 1
      const t = Math.min(1, Math.max(0, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / lengthSquared))
      const distance = Math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)))
      if (distance < bestDistance) { best = index; bestDistance = distance }
    })
    if (best < 0) return
    const points = [...current.points]
    points.splice(best + 1, 0, at)
    update(current.id, { points })
    setCorner(best + 1)
  }

  function removeCorner() {
    if (!current || corner === null || current.points.length <= 3) { setError("An area needs at least 3 corners."); return }
    update(current.id, { points: current.points.filter((_, index) => index !== corner) })
    setCorner(null)
  }

  /** Turns the selected area into an angled surface (four corners to drag onto the real edges), or back to a flat cut. */
  function setAngled(on: boolean) {
    if (!current) return
    if (!on) { update(current.id, { plane: null, realWidthCm: null, realHeightCm: null, textureWidthCm: null, textureRotation: null }); return }
    update(current.id, { plane: planeFromOutline(current.points), textureRotation: current.textureRotation ?? 0 }); setEditing(true)
  }

  function setCm(field: "realWidthCm" | "realHeightCm" | "textureWidthCm", text: string) {
    if (!current) return
    const value = text === "" ? null : Number(text)
    update(current.id, { [field]: value !== null && Number.isFinite(value) ? value : null })
  }

  function keyDown(event: ReactKeyboardEvent) {
    if ((event.target as HTMLElement).closest("input,select,textarea")) return
    if (drawing && editable) {
      // Keyboard while drawing, as in the approved design: Esc cancels, Backspace removes the last point, Enter completes.
      if (event.key === "Escape") { event.preventDefault(); setDrawing(null); setExcluding(false); return }
      if (event.key === "Backspace") { event.preventDefault(); setDrawing(drawing.slice(0, -1)); return }
      if (event.key === "Enter") { event.preventDefault(); finishDrawing(drawing); return }
    }
    if (editable && editing && !drawing && current && corner !== null && event.key.startsWith("Arrow")) {
      event.preventDefault()
      const box = stage.current!.getBoundingClientRect()
      const step = event.shiftKey ? 10 : 1
      const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0
      const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0
      const mover = current.points[corner]
      if (mover) update(current.id, { points: current.points.map((p, i) => i === corner ? { x: round(p.x + dx / box.width), y: round(p.y + dy / box.height) } : p) })
      return
    }
    const meta = event.ctrlKey || event.metaKey
    if (meta && event.key.toLowerCase() === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo() }
    else if (meta && event.key.toLowerCase() === "y") { event.preventDefault(); redo() }
    else if (event.key === "Delete" || event.key === "Backspace") { if (corner !== null && editable && !drawing) { event.preventDefault(); removeCorner() } }
  }

  async function run(kind: "save" | "publish") {
    const named = hotspots.map(item => ({ ...item, name: item.name.trim() || "Area", surfaceType: item.surfaceType?.trim() || null }))
    const flat = named.find(item => item.plane?.length && !isValidPlane(item.plane))
    if (flat) { setSelected(flat.id); setError(`The four angled corners of "${flat.name}" cross over. Drag them so they go round the surface in order.`); return }
    for (const item of named) for (const [label, value, min] of [["width", item.realWidthCm, 10], ["height", item.realHeightCm, 10], ["design width", item.textureWidthCm, 5]] as const) {
      if (value != null && (value < min || value > 5000)) { setSelected(item.id); setError(`The ${label} of "${item.name}" must be between ${min} and 5000 cm.`); return }
    }
    if (kind === "publish" && !named.length) { setError("Mark at least one area before publishing."); return }
    setWorking(kind)
    setError("")
    try {
      await (kind === "publish" ? onPublish! : onSave)(named)
      setHotspots(named)
      setDirty(false)
    } catch (caught) {
      setError(fieldError(caught, "hotspots") ?? formError(caught))
    } finally {
      setWorking(null)
    }
  }

  const locked = !!working || !!busy || !!drawing
  const W = 1000
  const H = Math.round(W * ratio)
  const pts = (list: ScenePoint[]) => list.map(p => `${Math.round(p.x * W * 10) / 10},${Math.round(p.y * H * 10) / 10}`).join(" ")
  const showHandles = editable && !drawing && !preview && editing
  const status = drawing ? `${excluding ? "Excluding" : "Drawing"} · ${drawing.length} point${drawing.length === 1 ? "" : "s"} placed${drawing.length >= 3 ? " · click the first point to close" : ""}${excluding ? " · this area stays as the photo" : ""}`
    : preview ? "Visualizer preview · designs you picked show on the room; other areas use the sample colour"
    : current ? (editing ? "Edit mode · drag or use arrow keys on a vertex (Shift for bigger steps)" : `${current.name} selected`)
    : "Select a polygon to inspect it."
  return <section className="hotspot-editor" aria-label="Room hotspots">
    <header className="hotspot-head">
      <div><h3>Create hotspots</h3><p>{help}</p></div>
    </header>
    <div className="hotspot-toolbar" role="toolbar" aria-label="Hotspot tools">
      <div className="hotspot-toolrow">
        {editable && <>
          <button type="button" className="pill pill-primary" disabled={!!drawing || preview || hotspots.length >= MAX_HOTSPOTS} onClick={() => { setExcluding(false); setDrawing([]); setSelected(null); setEditing(false); setError(""); viewport.current?.focus({ preventScroll: true }) }}>Draw polygon</button>
          <button type="button" className="pill" disabled={!current || !!drawing || preview || (current.holes?.length ?? 0) >= MAX_HOLES} title="Cut a clock, socket or window out of the selected polygon" onClick={() => { setExcluding(true); setDrawing([]); setEditing(false); setError(""); viewport.current?.focus({ preventScroll: true }) }}>Exclude area</button>
          <button type="button" className="pill" disabled={!drawing || drawing.length < 3} onClick={() => drawing && finishDrawing(drawing)}>Complete polygon</button>
          <button type="button" className="pill" aria-pressed={editing} disabled={!current || !!drawing || preview} onClick={() => setEditing(!editing)}>Edit polygon</button>
          <button type="button" className="pill pill-danger" disabled={!current || !!drawing || preview} onClick={() => { if (current) { change(hotspots.filter(item => item.id !== current.id)); setSelected(null); setEditing(false) } }}>Delete polygon</button>
          <button type="button" className="pill" aria-label="Undo" disabled={!past.length || !!drawing} onClick={undo}>Undo</button>
          <button type="button" className="pill" aria-label="Redo" disabled={!future.length || !!drawing} onClick={redo}>Redo</button>
        </>}
      </div>
      <div className="hotspot-toolrow">
        {editable && <>
          <button type="button" className="pill" disabled={!drawing?.length} onClick={() => drawing && setDrawing(drawing.slice(0, -1))}>Undo point</button>
          <button type="button" className="pill" disabled={!drawing} onClick={() => { setDrawing(null); setExcluding(false) }}>Cancel drawing</button>
        </>}
        <button type="button" className="pill pill-primary" aria-pressed={preview} disabled={!!drawing} onClick={() => setPreview(!preview)}>{preview ? "Back to editor" : "Open visualizer"}</button>
        {editable && <button type="button" className="pill" aria-pressed={edgeSnap} title="Pull points onto the nearest edge in the photo (hold Alt to place freely)" onClick={() => setEdgeSnap(!edgeSnap)}>Snap to edges</button>}
        <span className="hotspot-zoom" role="group" aria-label="Zoom">
          <button type="button" className="pill" aria-label="Zoom out" disabled={zoom <= ZOOMS[0]!} onClick={() => setZoom(ZOOMS[Math.max(0, ZOOMS.indexOf(zoom) - 1)]!)}>−</button>
          <span aria-live="polite">{Math.round(zoom * 100)}%</span>
          <button type="button" className="pill" aria-label="Zoom in" disabled={zoom >= ZOOMS[ZOOMS.length - 1]!} onClick={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + 1)]!)}>+</button>
        </span>
      </div>
    </div>
    <div className="hotspot-workspace" onKeyDown={keyDown}>
      <aside className="hotspot-card hotspot-left">
        <h4>Polygon list</h4>
        <ol className="hotspot-list" aria-label="Hotspots">{hotspots.map((item, index) => <li key={item.id}><button type="button" aria-current={item.id === selected ? "true" : undefined} onClick={() => { if (!drawing) setSelected(item.id) }}><b>{index + 1}</b>{item.name}<small>{[item.surfaceType ?? "Polygon", `${item.points.length} points`].join(" · ")}</small></button></li>)}</ol>
        {!hotspots.length && !drawing && <p className="hotspot-empty">No areas yet. Select Draw polygon to start.</p>}
      </aside>
      <div className="hotspot-card hotspot-centre">
        <p className="hotspot-status" role="status">{status}</p>
        <div ref={viewport} className="hotspot-viewport" tabIndex={0} aria-label="Room photo (scroll to move when zoomed in)">
        <div ref={stage} style={{ width: `${zoom * 100}%` }} className={`hotspot-stage ${drawing ? "is-drawing" : ""} ${preview ? "shows-picks" : ""}`} onPointerUp={stageClick} onPointerMove={event => { if (drawing && !dragging.current) setLoupe(pointAt(event)) }} onPointerLeave={() => { if (drawing) setLoupe(null) }} onDoubleClick={addCorner}>
          <img src={imageUrl} alt={imageAlt} draggable={false} onLoad={event => { const { naturalWidth: w, naturalHeight: h } = event.currentTarget; if (w && h) setRatio(h / w) }} />
          {preview && hotspots.map(item => {
            const pick = item.pickProductId ? picks[item.pickProductId] : undefined
            return pick ? <SurfaceTexture key={`tex-${item.id}`} className="hotspot-texture" surface={surfaceFromHotspot(item)} imageUrl={pick.imageUrl} lightUrl={imageUrl} alt="" /> : null
          })}
          <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" onPointerMove={moveCorner} onPointerUp={() => { dragging.current = null; setLoupe(null) }} onPointerLeave={() => { dragging.current = null; setLoupe(null) }}>
            {hotspots.map(item => {
              const style = preview ? (item.pickProductId && picks[item.pickProductId] ? { fill: "transparent" } : { fill: sample[item.id] ?? SAMPLE_COLOURS[0], fillOpacity: 0.68 }) : undefined
              const className = item.id === selected ? "is-selected" : ""
              const down = () => !drawing && setSelected(item.id)
              return item.holes?.length
                ? <path key={item.id} className={className} fillRule="evenodd" style={style} d={[item.points, ...item.holes].map(ring => `M${pts(ring).split(" ").join("L")}Z`).join("")} onPointerDown={down} />
                : <polygon key={item.id} className={className} style={style} points={pts(item.points)} onPointerDown={down} />
            })}
            {!preview && current?.holes?.map((hole, index) => <polygon key={`hole${index}`} className="hotspot-hole" points={pts(hole)} style={{ pointerEvents: "none" }} />)}
            {drawing && drawing.length > 0 && <polyline className="is-drawing" points={pts(drawing)} />}
            {current?.plane?.length === 4 && !drawing && !preview && editing && <g className="hotspot-grid" aria-hidden="true">
              {[1, 2, 3].map(step => { const t = step / 4; const [a, b, c, d] = current.plane!; const mix = (p: ScenePoint, q: ScenePoint) => ({ x: (p.x + (q.x - p.x) * t) * W, y: (p.y + (q.y - p.y) * t) * H })
                const l = mix(a!, d!), r = mix(b!, c!), top = mix(a!, b!), bottom = mix(d!, c!)
                return <g key={step}><line x1={l.x} y1={l.y} x2={r.x} y2={r.y} /><line x1={top.x} y1={top.y} x2={bottom.x} y2={bottom.y} /></g> })}
              <polygon className={`hotspot-plane ${isValidPlane(current.plane) ? "" : "is-invalid"}`} points={pts(current.plane)} style={{ pointerEvents: "none" }} />
            </g>}
            {showHandles && current && current.points.map((p, index) => <circle key={index} cx={p.x * W} cy={p.y * H} r={W * 0.009 / zoom} className={`hotspot-corner ${corner === index ? "is-chosen" : ""}`} onPointerDown={event => { event.stopPropagation(); setCorner(index); (event.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(event.pointerId); dragging.current = { hotspot: current.id, point: index, plane: false, moved: false, link: (current.plane ?? []).findIndex(q => Math.hypot(q.x - p.x, q.y - p.y) < 0.0005) } }} />)}
            {showHandles && current?.plane && current.plane.map((p, index) => <rect key={`pl${index}`} x={p.x * W - W * 0.01 / zoom} y={p.y * H - W * 0.01 / zoom} width={W * 0.02 / zoom} height={W * 0.02 / zoom} className="hotspot-corner hotspot-plane-corner" data-corner={["TL", "TR", "BR", "BL"][index]} onPointerDown={event => { event.stopPropagation(); (event.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(event.pointerId); dragging.current = { hotspot: current.id, point: index, plane: true, moved: false, link: current.points.findIndex(q => Math.hypot(q.x - p.x, q.y - p.y) < 0.0005) } }} />)}
            {drawing?.map((p, index) => <circle key={`d${index}`} cx={p.x * W} cy={p.y * H} r={W * 0.006 / zoom} className="hotspot-corner is-point" />)}
          </svg>
        </div>
        </div>
        {loupe && <div className="hotspot-loupe" aria-hidden="true" style={{ backgroundImage: `url("${imageUrl}")`, backgroundSize: `${LOUPE_ZOOM * 100}% auto`, backgroundPosition: `${(loupe.x * LOUPE_ZOOM * 100) / (LOUPE_ZOOM - 1)}% ${(loupe.y * LOUPE_ZOOM * 100) / (LOUPE_ZOOM - 1)}%` }}><i /></div>}
        <p className="hotspot-empty">Click the corners of a surface on the photo. Click the first corner again to close it. Drag the photo with the scroll bars when zoomed in.</p>
      </div>
      <aside className="hotspot-card hotspot-panel">
        <h4>Selected surface</h4>
        {!current && <p className="hotspot-empty">Select a polygon to edit its name, type and suggested designs.</p>}
        {current && <div className="hotspot-details">
          <label>Name<input value={current.name} maxLength={80} disabled={!editable} onChange={event => update(current.id, { name: event.target.value })} placeholder="Upper cabinet 1, feature wall…" /></label>
          <label>Surface type (optional)<input value={current.surfaceType ?? ""} maxLength={50} disabled={!editable} list={listId} onChange={event => update(current.id, { surfaceType: event.target.value })} placeholder="Upper cabinet, wall panel…" /></label>
          <div className="hotspot-sample" role="group" aria-label="Sample colour in preview"><span>Sample colour in preview</span><span>{SAMPLE_COLOURS.map(colour => <button key={colour} type="button" className="hotspot-swatch" aria-label={`Sample colour ${colour}`} aria-pressed={(sample[current.id] ?? SAMPLE_COLOURS[0]) === colour} style={{ background: colour }} onClick={() => setSample({ ...sample, [current.id]: colour })} />)}</span></div>
          <p className="hotspot-empty">{current.points.length} points · Selected polygon.</p>
          {!!current.holes?.length && <ul className="hotspot-holes" aria-label="Excluded areas">{current.holes.map((hole, index) => <li key={index}><span>Excluded area {index + 1} · {hole.length} points</span>
            {editable && <button type="button" className="icon-button" aria-label={`Remove excluded area ${index + 1}`} onClick={() => update(current.id, { holes: current.holes!.filter((_, i) => i !== index) })}><LocalIcon name="X" size={16} /></button>}</li>)}</ul>}
          {editable && editing && <div className="hotspot-corner-tools"><p className="hotspot-empty">Double-click an edge to add a corner. Select a corner and press Delete to remove it. Hold Alt to drag without snapping.</p>
            <Button kind="quiet" icon="Trash2" disabled={corner === null || current.points.length <= 3} onClick={removeCorner}>Delete selected corner</Button></div>}
          <fieldset className="hotspot-angle"><legend>Angle and size</legend>
            <label className="hotspot-toggle"><input type="checkbox" checked={!!current.plane} disabled={!editable} onChange={event => setAngled(event.target.checked)} /> Angled surface (follows the perspective)</label>
            {current.plane && <>
              <p className={isValidPlane(current.plane) ? "hotspot-empty" : "hotspot-empty hotspot-warn"}>{isValidPlane(current.plane)
                ? "Drag the four square handles onto the real corners of the surface: top-left, top-right, bottom-right, bottom-left."
                : "The four corners cross over. Drag them so they go round the surface in order."}</p>
              <div className="hotspot-size">
                <label>Real width (cm)<input type="number" inputMode="decimal" min={10} max={5000} value={current.realWidthCm ?? ""} disabled={!editable} onChange={event => setCm("realWidthCm", event.target.value)} placeholder="e.g. 300" /></label>
                <label>Real height (cm)<input type="number" inputMode="decimal" min={10} max={5000} value={current.realHeightCm ?? ""} disabled={!editable} onChange={event => setCm("realHeightCm", event.target.value)} placeholder="e.g. 240" /></label>
                <label>Design width (cm)<input type="number" inputMode="decimal" min={5} max={5000} value={current.textureWidthCm ?? ""} disabled={!editable} onChange={event => setCm("textureWidthCm", event.target.value)} placeholder={`${DEFAULT_TEXTURE_WIDTH_CM}`} /></label>
                <label>Turn design<select value={current.textureRotation ?? 0} disabled={!editable} onChange={event => update(current.id, { textureRotation: Number(event.target.value) })}>{[0, 90, 180, 270].map(angle => <option key={angle} value={angle}>{angle}°</option>)}</select></label>
              </div>
              <p className="hotspot-empty">{current.realWidthCm && current.realHeightCm ? "The design repeats at its real size, so tiles and planks look true to scale." : "Add the real width and height to show the design at its real size; without them it is stretched over the surface."}</p>
            </>}
          </fieldset>
          <datalist id={listId}>{typeChoices.map(type => <option key={type} value={type} />)}</datalist>
          <p className="eyebrow">Suggested designs</p>
          <ul className="hotspot-products">{current.suggestedProductIds.map(id => <ProductChip key={id} id={id} pick={current.pickProductId === id} disabled={!editable}
            onPick={() => update(current.id, { pickProductId: current.pickProductId === id ? null : id })}
            onRemove={() => update(current.id, { suggestedProductIds: current.suggestedProductIds.filter(item => item !== id), pickProductId: current.pickProductId === id ? null : current.pickProductId })} />)}</ul>
          {!current.suggestedProductIds.length && <p className="hotspot-empty">Optional. Customers can try any design; suggestions show first.</p>}
          {editable && current.suggestedProductIds.length < MAX_SUGGESTIONS && <ProductSearch exclude={current.suggestedProductIds} onAdd={id => update(current.id, { suggestedProductIds: [...current.suggestedProductIds, id], pickProductId: current.pickProductId ?? id })} />}
        </div>}
      </aside>
    </div>
    {error && <p className="feedback feedback-error" role="alert">{error}</p>}
    {editable && <footer className="hotspot-foot">
      <span>{dirty ? "Unsaved changes" : savedNote ?? ""}</span>
      <Button kind="quiet" icon="Save" disabled={!dirty || locked} onClick={() => void run("save")}>{working === "save" ? "Saving…" : "Save draft"}</Button>
      {onPublish && <Button icon="Send" disabled={!hotspots.length || locked} onClick={() => void run("publish")}>{working === "publish" ? "Publishing…" : publishLabel}</Button>}
    </footer>}
  </section>
}
