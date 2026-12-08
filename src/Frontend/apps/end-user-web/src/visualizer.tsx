import { useStoreBrands, useStoreCategories, useStoreFilters, useStoreProduct, useStoreProducts, useWishlist } from "@dekovino/api-client"
import { useApi, useNotify, useSession, useTheme } from "@dekovino/app-shell"
import { useEffect, useRef, useState } from "react"
import { useCustomer } from "./customer"
import {
  composeRoom, readVisuals, roomById, roomTypeOf, roomTypes, surfaceStyle, writeVisuals, type Assignments, type RoomImage, type SavedVisual,
} from "./rooms"
import { Empty, Icon, Sheet, Title, type Place } from "./ui"

const safeReturn = (value: string | null) => (value && /^#[\w/?=&%:.,+-]*$/.test(value) && !value.startsWith("#visualizer") ? value : "#home")

/**
 * The room visualizer from the approved design: pick a room photograph, a surface, and a
 * design to paint on it. A concept preview in the browser; room designs are saved here.
 */
export function Visualizer({ place }: { place: Place }) {
  const api = useApi()
  const notify = useNotify()
  const customer = useCustomer()
  const { theme, setTheme } = useTheme()
  const signedIn = useSession().status === "signedIn"
  const productId = place.segments[0]
  const savedId = place.query.get("saved")
  const back = safeReturn(place.query.get("return"))
  const start = useStoreProduct(api.store, productId)
  const categories = useStoreCategories(api.store)
  const wishlist = useWishlist(api.customer, signedIn)

  const [room, setRoom] = useState<RoomImage>(() => roomById(place.query.get("room") ?? readVisuals().find(item => item.id === savedId)?.roomId))
  const [surfaceId, setSurfaceId] = useState("main")
  const [rooms, setRooms] = useState<Record<string, Assignments>>(() => {
    const saved = readVisuals().find(item => item.id === savedId)
    return saved ? { [saved.roomId]: saved.assignments } : {}
  })
  const [undo, setUndo] = useState<Record<string, Assignments>[]>([])
  const [categoryId, setCategoryId] = useState("")
  const [brandId, setBrandId] = useState("")
  const [group, setGroup] = useState("")
  const [finish, setFinish] = useState("")
  const [search, setSearch] = useState("")
  const [shortlist, setShortlist] = useState(false)
  const [roomsOpen, setRoomsOpen] = useState(() => matchMedia("(min-width: 900px)").matches)
  const [materialsOpen, setMaterialsOpen] = useState(true)
  const [panels, setPanels] = useState(true)
  const [help, setHelp] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const applied = useRef<string | null>(null)

  const category = categoryId || start.data?.product.category.id || categories.data?.find(item => item.slug === "laminates")?.id || categories.data?.[0]?.id || ""
  const brands = useStoreBrands(api.store, { categoryId: category }, !!category)
  const brand = brandId || (start.data?.product.category.id === category ? start.data.product.brand.id : "")
  const filters = useStoreFilters(api.store, { categoryId: category || undefined, brandId: brand || undefined })
  const products = useStoreProducts(api.store, { categoryId: category || undefined, brandId: brand || undefined, group: group || undefined, finish: finish || undefined, search: search.trim() || undefined, pageSize: 48 }, !!category && !shortlist)

  const assignments = rooms[room.id] ?? {}
  const surface = room.surfaces.find(item => item.id === surfaceId) ?? room.surfaces[0]!
  const active = assignments[surface.id]
  const hasDesign = Object.keys(assignments).length > 0

  // Open with the design the customer came from, painted on the room's main surface.
  useEffect(() => {
    const product = start.data?.product
    if (!product || applied.current === product.id || savedId) return
    applied.current = product.id
    setRooms(current => ({ ...current, [room.id]: { ...current[room.id], [room.surfaces[0]!.id]: { productId: product.id, name: product.name, imageUrl: product.imageUrl } } }))
  }, [start.data, room, savedId])

  useEffect(() => {
    const update = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener("fullscreenchange", update)
    return () => { document.removeEventListener("fullscreenchange", update); if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined) }
  }, [])

  const change = (next: Assignments) => { setUndo(history => [...history.slice(-19), rooms]); setRooms(current => ({ ...current, [room.id]: next })) }
  const paint = (item: { productId: string; name: string; imageUrl: string }) => change({ ...assignments, [surface.id]: item })
  const chooseRoom = (next: RoomImage) => { setRoom(next); setSurfaceId(next.surfaces[0]!.id) }
  const swatches = shortlist
    ? (wishlist.data ?? []).filter(item => item.isAvailable).map(item => ({ productId: item.productId, name: item.name, code: item.designCode, imageUrl: item.thumbnailUrl }))
    : (products.data?.items ?? []).map(item => ({ productId: item.id, name: item.name, code: item.designCode, imageUrl: item.imageUrl }))
  const filtered = !!(search || group || finish || shortlist)

  function saveRoom() {
    const visuals = readVisuals()
    const id = savedId ?? crypto.randomUUID()
    const entry: SavedVisual = { id, roomId: room.id, assignments, savedAt: new Date().toISOString() }
    writeVisuals([...visuals.filter(item => item.id !== id), entry])
    notify.success("Room design saved. Find it in Saved visualizations.")
  }

  async function download() {
    try {
      const blob = await composeRoom(room, assignments)
      const link = document.createElement("a")
      link.href = URL.createObjectURL(blob)
      link.download = `dekovino-${room.id}.jpg`
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    } catch (caught) {
      notify.error(caught)
    }
  }

  async function share() {
    const used = Object.values(assignments)[0]
    const url = `${location.href.split("#")[0]}#visualizer${used ? `/${used.productId}` : ""}?room=${room.id}`
    try {
      if (navigator.share) await navigator.share({ title: "My DEKOVINO room design", url })
      else { await navigator.clipboard.writeText(url); notify.success("Link copied.") }
    } catch { /* The customer closed the share sheet. */ }
  }

  const type = roomTypeOf(room)
  return <section className={`visualizer-studio ${materialsOpen ? "" : "materials-closed"} ${panels ? "" : "panels-hidden"}`} aria-label="Interactive room visualizer">
    <h1 className="sr-only">DEKOVINO room visualizer</h1>
    <div className="studio-stage"><div className="studio-scene">
      <img className="studio-room-image" src={room.image} alt={`${room.name} · Illustrative interior`} />
      <div className="studio-surface-layers">{room.surfaces.map(item => {
        const assigned = assignments[item.id]
        return assigned ? <img key={item.id} className="studio-surface-texture" style={surfaceStyle(item)} data-surface-id={item.id} src={assigned.imageUrl} alt={`${assigned.name} on ${item.name}`} /> : null
      })}</div>
      {room.surfaces.map((item, index) => <button key={item.id} type="button" className={`studio-hotspot ${item.id === surface.id ? "is-active" : ""}`} style={{ left: `${(item.x + item.w / 2) * 100}%`, top: `${(item.y + item.h / 2) * 100}%` }} aria-label={`Edit ${item.name}`} aria-pressed={item.id === surface.id} onClick={() => setSurfaceId(item.id)}><Icon name="Paintbrush" size={18} /><span>{index + 1}</span></button>)}
    </div></div>
    <div className="studio-vignette" aria-hidden="true" />
    <header className="studio-topbar">
      <a className="studio-brand" href="#home" aria-label="DEKOVINO home"><img src="./assets/logo.png" alt="DEKOVINO" /><span>Room visualizer</span></a>
      <div className="studio-room-title"><strong>{type.name}</strong><span>{room.name}</span></div>
      <div className="studio-tools">
        <button type="button" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}><Icon name={theme === "dark" ? "Sun" : "Moon"} /></button>
        <button type="button" aria-label="Share room design" onClick={() => void share()}><Icon name="Share2" /></button>
        <button type="button" aria-label="Download room design" disabled={!hasDesign} onClick={() => void download()}><Icon name="Download" /></button>
        <button type="button" aria-label={`${panels ? "Hide" : "Show"} controls`} aria-pressed={!panels} onClick={() => setPanels(value => !value)}><Icon name={panels ? "PanelsTopLeft" : "Eye"} /></button>
        <button type="button" aria-label={`${fullscreen ? "Exit" : "Enter"} fullscreen`} onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}><Icon name={fullscreen ? "Minimize" : "Maximize"} /></button>
        <a href={back} aria-label="Back from visualizer"><Icon name="X" /></a>
      </div>
    </header>
    <div className="studio-mobile-toggles">
      <button type="button" aria-expanded={roomsOpen} onClick={() => setRoomsOpen(value => !value)}><Icon name="LayoutGrid" size={18} /> Rooms</button>
      <button type="button" aria-expanded={materialsOpen} onClick={() => setMaterialsOpen(value => !value)}><Icon name="SwatchBook" size={18} /> Materials</button>
    </div>
    <div className="studio-room-picker" data-open={roomsOpen}>
      <nav className="studio-room-rail" aria-label="Room types">
        {roomTypes.map(item => <button key={item.id} type="button" aria-pressed={item.id === type.id} onClick={() => chooseRoom(item.images[0]!)}><Icon name={item.icon} size={28} /><span>{item.name}</span></button>)}
        <a className="studio-upload" href="#custom" aria-label="Get your own room designed"><Icon name="ImagePlus" size={24} /><span>Your room</span></a>
      </nav>
      <aside className="studio-room-list" aria-label={`${type.name} images`}>
        <div className="studio-panel-heading"><h2>{type.name} rooms</h2><span>{type.images.length}</span></div>
        <div className="studio-room-thumbnails">{type.images.map(item => <button key={item.id} type="button" aria-pressed={item.id === room.id} onClick={() => chooseRoom(item)}><img src={item.image} alt={item.name} /><span>{item.name}</span>{item.id === room.id && <Icon name="Check" size={14} />}</button>)}</div>
        <p>Choose a room, then select a surface to edit.</p>
      </aside>
    </div>
    <aside className="studio-materials" aria-label="Material library">
      <div className="studio-panel-heading"><div><span className="studio-kicker">Material library</span><h2>Find your finish</h2></div><button type="button" className="studio-info" aria-label="How the visualizer works" onClick={() => setHelp(true)}><Icon name="CircleHelp" size={20} /></button></div>
      <div className="studio-context">
        <div><label htmlFor="studio-category">Category</label><select id="studio-category" value={category} onChange={event => { setCategoryId(event.target.value); setBrandId(""); setGroup(""); setFinish("") }}>{categories.data?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
        <div><label htmlFor="studio-brand">Brand</label><select id="studio-brand" value={brand} onChange={event => { setBrandId(event.target.value); setGroup(""); setFinish("") }}><option value="">All brands</option>{brands.data?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
      </div>
      <div className="studio-style-tabs" aria-label="Surface style">
        <button type="button" aria-pressed={shortlist} onClick={() => customer.whenSignedIn(() => setShortlist(value => !value))}><span className="studio-style-orb"><Icon name="Heart" size={20} /></span><span>Shortlist</span></button>
        <button type="button" aria-pressed={!group && !shortlist} onClick={() => { setGroup(""); setShortlist(false) }}><span className="studio-style-orb"><Icon name="LayoutGrid" size={20} /></span><span>All</span></button>
        {filters.data?.groups.map(item => <button key={item} type="button" aria-pressed={group === item && !shortlist} onClick={() => { setGroup(item); setShortlist(false) }}><span className="studio-style-orb"><Icon name="Layers3" size={20} /></span><span>{item}</span></button>)}
      </div>
      <div className="studio-search-tools">
        <label className="studio-search-field" htmlFor="studio-search"><Icon name="Search" size={17} /><input type="search" id="studio-search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name or design ID" autoComplete="off" /></label>
        <div className="studio-finish-filter"><label className="sr-only" htmlFor="studio-finish">Filter by finish</label><select id="studio-finish" value={finish} onChange={event => setFinish(event.target.value)}><option value="">All finishes</option>{filters.data?.finishes.map(item => <option key={item}>{item}</option>)}</select></div>
      </div>
      <div className="studio-material-results">
        <div className="studio-results-summary"><span role="status">{swatches.length} {swatches.length === 1 ? "design" : "designs"}</span>{filtered ? <button type="button" onClick={() => { setSearch(""); setGroup(""); setFinish(""); setShortlist(false) }}>Clear filters</button> : <span>Choose a swatch to apply</span>}</div>
        {swatches.length ? <div className="studio-swatch-grid">{swatches.map(item => <article key={item.productId} className="studio-swatch">
          <button type="button" className="studio-paint" aria-label={`Apply ${item.name} to ${surface.name}`} aria-pressed={active?.productId === item.productId} onClick={() => paint(item)}><img src={item.imageUrl} alt={item.name} loading="lazy" /><strong>{item.code}</strong><span>{item.name}</span>{active?.productId === item.productId && <span className="swatch-selected"><Icon name="Check" size={14} /></span>}</button>
          <button type="button" className="studio-favourite" aria-label={`${customer.isSaved(item.productId) ? "Unshortlist" : "Shortlist"} ${item.name}`} aria-pressed={customer.isSaved(item.productId)} onClick={() => customer.toggleSaved(item.productId, item.name)}><Icon name="Heart" size={16} /></button>
        </article>)}</div>
          : <div className="studio-empty"><Icon name="SearchX" size={24} /><h3>{products.isPending && !shortlist ? "Loading designs…" : "No matching designs"}</h3><p>{shortlist ? "Shortlist designs with the heart to see them here." : "Try a different search or clear your filters."}</p></div>}
      </div>
      <p className="studio-library-note">Design photographs from each brand. Finish variations are not photographed separately.</p>
    </aside>
    <div className="studio-surface-dock">
      <div className="studio-editing"><span className="studio-editing-dot" /><div>
        <label className="sr-only" htmlFor="studio-surface">Surface to edit</label>
        <select id="studio-surface" aria-label="Surface to edit" value={surface.id} onChange={event => setSurfaceId(event.target.value)}>{room.surfaces.map(item => <option key={item.id} value={item.id}>Editing {item.name}</option>)}</select>
        {active ? <a className="studio-selection-details" href={`#product/${active.productId}`}>{active.name} <Icon name="Info" size={13} /></a> : <strong>Select a material swatch</strong>}
      </div></div>
      <div className="studio-dock-actions">
        <button type="button" aria-label="Undo last surface change" disabled={!undo.length} onClick={() => { setRooms(undo.at(-1) ?? {}); setUndo(history => history.slice(0, -1)) }}><Icon name="Undo2" size={18} /></button>
        <button type="button" aria-label="Clear selected surface" disabled={!active} onClick={() => { const next = { ...assignments }; delete next[surface.id]; change(next) }}><Icon name="Eraser" size={18} /></button>
        <button type="button" aria-label="Reset this room" disabled={!hasDesign} onClick={() => change({})}><Icon name="RotateCcw" size={18} /></button>
        <button type="button" className="studio-save" disabled={!hasDesign} onClick={saveRoom}><Icon name="Bookmark" size={17} /><span>Save room</span></button>
      </div>
    </div>
    <p className="studio-concept-note">Concept preview · Confirm colour, scale and finish with a physical sample.</p>
    {help && <Sheet title="How the visualizer works" onClose={() => setHelp(false)}>
      <p>Choose a room, tap a numbered surface, then pick a design to paint it. Save the room to come back to it, or download it as a picture.</p>
      <p>This is a concept preview on sample room photographs. For your own room, our designers can prepare a custom design. <a className="text-link" href="#custom">See design packages</a></p>
    </Sheet>}
  </section>
}

/** The room designs saved from the visualizer (kept in this browser). */
export function Visuals() {
  const [visuals, setVisuals] = useState(readVisuals)
  const remove = (id: string) => { const next = visuals.filter(item => item.id !== id); writeVisuals(next); setVisuals(next) }
  return <section className="wrap section">
    <div className="eyebrow">Saved room ideas</div><Title back="#account">Saved visualizations.</Title>
    {visuals.length ? <div className="grid">{[...visuals].reverse().map(visual => {
      const room = roomById(visual.roomId)
      const names = Object.values(visual.assignments).map(item => item.name)
      const first = Object.values(visual.assignments)[0]
      return <article key={visual.id} className="panel">
        <div className="room-stage saved-room-stage"><img src={room.image} alt={`${room.name} saved concept`} />{room.surfaces.map(surface => {
          const assigned = visual.assignments[surface.id]
          return assigned ? <img key={surface.id} className="room-overlay" style={surfaceStyle(surface)} src={assigned.imageUrl} alt={`${assigned.name} on ${surface.name}`} /> : null
        })}</div>
        <h3>{names.join(", ") || room.name}</h3><p>{room.name} · Concept preview</p>
        <div className="stack"><a className="btn-outline" href={`#visualizer${first ? `/${first.productId}` : ""}?room=${room.id}&saved=${visual.id}&return=%23visuals`}>Open saved preview</a><button type="button" className="text-link" onClick={() => remove(visual.id)}>Remove</button></div>
      </article>
    })}</div> : <Empty icon="ScanEye" title="No room ideas saved." body="Apply a design and save your room to see it here."><a className="btn" href="#visualizer">Open visualizer</a></Empty>}
  </section>
}
