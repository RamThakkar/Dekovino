import { SurfaceTexture } from "@dekovino/portal-kit/SurfaceTexture"
import { useCustomerMutation, useStoreBrands, useStoreCategories, useStoreFilters, useStoreProduct, useStoreProducts, useStoreProductsById, useWishlist, type DesignLook } from "@dekovino/api-client"
import { formError, useApi, useNotify, useSession, useTheme, useDebouncedValue, useListPage } from "@dekovino/app-shell"
import { Pagination } from "@dekovino/portal-kit/Pagination"
import { downloadBlob } from "@dekovino/portal-kit/room-scene"
import { useEffect, useRef, useState } from "react"
import { useCustomer } from "./customer"
import {
  allRooms, composeRoom, readVisuals, writeVisuals, type Assignments, type RoomImage, type RoomType, type SavedVisual,
} from "./rooms"
import { hotspotProductIds, lookAssignments, mergeRoomTypes, myRoomId, picksOf, useMyRooms, useRoomLookup, useRoomProducts, useSceneRooms } from "./my-rooms"
import { Empty, Icon, Sheet, Title, usePagedRows, type Place } from "./ui"

const safeReturn = (value: string | null) => (value && /^#[\w/?=&%:.,+-]*$/.test(value) && !value.startsWith("#visualizer") ? value : "#home")

/**
 * The room visualizer from the approved design: pick a room photograph, a surface, and a
 * design to paint on it. The rooms are the designer's published scenes (first), the built-in
 * sample rooms, and "My rooms": the customer's own room photos a designer returned with
 * hotspots. On designer rooms the designer's suggestions show first (Suggested), and the
 * customer can switch to All designs. A customer's own room's versions are saved to the
 * account; other rooms' designs are saved in this browser.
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

  const designId = place.query.get("design")
  const lookId = place.query.get("look")
  const myRooms = useMyRooms()
  const sceneRooms = useSceneRooms()
  // null: no room asked for, so the first designer room (or the first sample room) opens.
  const [roomId, setRoomId] = useState<string | null>(() => (designId ? myRoomId(designId) : place.query.get("room") ?? readVisuals().find(item => item.id === savedId)?.roomId ?? null))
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
  const { folded, fold, openForEditing, tuckAfterHotspot } = useFoldablePanels()
  const [help, setHelp] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [suggestedOnly, setSuggestedOnly] = useState(true)
  const applied = useRef<string | null>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const dockRef = useRef<HTMLDivElement>(null)
  const [dockAtTop, setDockAtTop] = useState(false)
  const [aspects, setAspects] = useState<Record<string, number>>({})

  const mine = myRooms.rooms.find(item => item.room.id === roomId)
  const sceneRoom = sceneRooms.rooms.find(item => item.room.id === (roomId ?? sceneRooms.rooms[0]?.room.id))
  const room: RoomImage = mine?.room ?? sceneRoom?.room ?? allRooms.find(item => item.id === roomId) ?? allRooms[0]!
  const designed = mine?.request ?? sceneRoom?.scene
  const mergedTypes = mergeRoomTypes(sceneRooms.rooms)
  const types: RoomType[] = myRooms.rooms.length ? [{ id: "my-rooms", name: "My rooms", icon: "House", images: myRooms.rooms.map(item => item.room) }, ...mergedTypes] : mergedTypes
  const requestProducts = useRoomProducts(mine ? [mine.request] : [])
  const sceneProducts = useStoreProductsById(api.store, sceneRoom ? hotspotProductIds(sceneRoom.scene.hotspots) : [])
  const roomProducts = { ...sceneProducts, ...requestProducts }
  const saveLooks = useCustomerMutation(({ id, looks }: { id: string; looks: DesignLook[] }) => api.customer.saveLooks(id, looks))

  const category = categoryId || start.data?.product.category.id || categories.data?.find(item => item.slug === "laminates")?.id || categories.data?.[0]?.id || ""
  const brands = useStoreBrands(api.store, { categoryId: category }, !!category)
  const brand = brandId || (start.data?.product.category.id === category ? start.data.product.brand.id : "")
  const filters = useStoreFilters(api.store, { categoryId: category || undefined, brandId: brand || undefined })
  // Search as you type, once typing pauses.
  const searchTerm = useDebouncedValue(search.trim())
  const pages = useListPage({ pageSize: 48, resetOn: [category, brand, group, finish, searchTerm] })
  const products = useStoreProducts(api.store, { categoryId: category || undefined, brandId: brand || undefined, group: group || undefined, finish: finish || undefined, search: searchTerm || undefined, ...pages.page }, !!category && !shortlist)

  // A returned room starts with the saved version asked for, or the designer's picks.
  const look = mine?.request.looks.find(item => item.id === lookId)
  const starting: Assignments = mine ? (look ? lookAssignments(look, roomProducts) : picksOf(mine.request, roomProducts)) : sceneRoom ? picksOf(sceneRoom.scene, roomProducts) : {}
  const assignments = rooms[room.id] ?? starting
  // The editing bar sits at the bottom of the picture. If a numbered area is under it, move it to the top
  // (below the room name) so every area stays clickable; it moves back when the room or window changes.
  useEffect(() => {
    const dock = dockRef.current
    const stage = dock?.offsetParent as HTMLElement | null
    if (!dock || !stage) return
    const place = () => {
      const box = stage.getBoundingClientRect(), width = dock.offsetWidth, height = dock.offsetHeight
      const left = box.left + (box.width - width) / 2
      const spots = [...stage.querySelectorAll<HTMLElement>(".studio-hotspot")].map(item => item.getBoundingClientRect())
      const hits = (top: number) => spots.filter(spot => spot.right > left - 8 && spot.left < left + width + 8 && spot.bottom > top - 8 && spot.top < top + height + 8).length
      const atBottom = hits(box.bottom - 48 - height), atTop = hits(box.top + 164)
      setDockAtTop(atBottom > 0 && atTop < atBottom)
    }
    place()
    const watch = new ResizeObserver(place)
    watch.observe(stage); watch.observe(dock)
    return () => watch.disconnect()
  }, [room.id, aspects])
  const surface = room.surfaces.find(item => item.id === surfaceId) ?? room.surfaces[0]!
  const active = assignments[surface.id]
  const hasDesign = Object.keys(assignments).length > 0

  // Open with the design the customer came from, painted on the room's main surface.
  useEffect(() => {
    const product = start.data?.product
    if (!product || applied.current === product.id || savedId || designId) return
    applied.current = product.id
    setRooms(current => ({ ...current, [room.id]: { ...current[room.id], [room.surfaces[0]!.id]: { productId: product.id, name: product.name, imageUrl: product.imageUrl } } }))
  }, [start.data, room, savedId, designId])

  // The photo covers the stage at its own proportions (the approved studio's fit): the scene
  // is sized in pixels so the surfaces, which are fractions of the photo, stay on the photo.
  const aspect = aspects[room.image] ?? 4 / 3
  // The rooms may still be loading on the first render (no stage yet): size the stage once it
  // is on screen, not only when the photo's shape changes (the sample living rooms are 4:3,
  // the default, so that alone never happened and the stage stayed 0 × 0).
  const loadingRooms = (roomId === null || roomId.startsWith("scene-")) && !sceneRoom && sceneRooms.pending
  useEffect(() => {
    const stage = stageRef.current, scene = sceneRef.current
    if (!stage || !scene) return
    const fit = () => {
      const { width, height } = stage.getBoundingClientRect()
      const w = Math.max(width, height * aspect)
      scene.style.width = `${w}px`
      scene.style.height = `${w / aspect}px`
    }
    fit()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(fit)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [aspect, loadingRooms])

  useEffect(() => {
    const update = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener("fullscreenchange", update)
    return () => { document.removeEventListener("fullscreenchange", update); if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined) }
  }, [])

  const change = (next: Assignments) => { setUndo(history => [...history.slice(-19), rooms]); setRooms(current => ({ ...current, [room.id]: next })) }
  const paint = (item: { productId: string; name: string; imageUrl: string }) => change({ ...assignments, [surface.id]: item })
  const chooseRoom = (next: RoomImage) => { setRoomId(next.id); setSurfaceId(next.surfaces[0]!.id); setSuggestedOnly(true) }
  const hotspot = designed?.hotspots.find(item => item.id === surface.id)
  const suggestions = (hotspot?.suggestedProductIds ?? []).flatMap(id => (roomProducts[id] ? [roomProducts[id]] : []))
  const showSuggested = suggestedOnly && suggestions.length > 0 && !shortlist
  const swatches = showSuggested
    ? suggestions.map(item => ({ productId: item.id, name: item.name, code: item.designCode, imageUrl: item.imageUrl }))
    : shortlist
    ? (wishlist.data ?? []).filter(item => item.isAvailable).map(item => ({ productId: item.productId, name: item.name, code: item.designCode, imageUrl: item.thumbnailUrl }))
    : (products.data?.items ?? []).map(item => ({ productId: item.id, name: item.name, code: item.designCode, imageUrl: item.imageUrl }))
  const filtered = !!(search || group || finish || shortlist)
  const fromCatalogue = !showSuggested && !shortlist
  const designCount = fromCatalogue ? products.data?.totalCount ?? 0 : swatches.length

  function saveRoom() {
    if (mine) {
      const looks = mine.request.looks
      const existing = looks.find(item => item.id === lookId)
      const look: DesignLook = {
        id: existing?.id ?? `v${crypto.randomUUID().slice(0, 8)}`,
        name: existing?.name ?? `Version ${looks.length + 1}`,
        assignments: Object.fromEntries(Object.entries(assignments).map(([hotspotId, item]) => [hotspotId, item.productId])),
        savedAtUtc: new Date().toISOString(),
      }
      void saveLooks.mutateAsync({ id: mine.request.id, looks: existing ? looks.map(item => (item.id === look.id ? look : item)) : [...looks, look] })
        .then(() => notify.success(`${look.name} of ${mine.request.title} saved to your account.`), caught => notify.error(formError(caught)))
      return
    }
    const visuals = readVisuals()
    const id = savedId ?? crypto.randomUUID()
    const entry: SavedVisual = { id, roomId: room.id, assignments, savedAt: new Date().toISOString() }
    writeVisuals([...visuals.filter(item => item.id !== id), entry])
    notify.success("Room design saved. Find it in Saved visualizations.")
  }

  async function download() {
    try {
      downloadBlob(await composeRoom(room, assignments), `dekovino-${room.id}.jpg`)
    } catch (caught) {
      notify.error(caught)
    }
  }

  async function share() {
    const used = Object.values(assignments)[0]
    const url = mine ? `${location.href.split("#")[0]}#visualizer?design=${mine.request.id}` : `${location.href.split("#")[0]}#visualizer${used ? `/${used.productId}` : ""}?room=${room.id}`
    try {
      if (navigator.share) await navigator.share({ title: "My DEKOVINO room design", url })
      else { await navigator.clipboard.writeText(url); notify.success("Link copied.") }
    } catch { /* The customer closed the share sheet. */ }
  }

  const type = types.find(item => item.images.some(image => image.id === room.id)) ?? types[0]!
  if (designId && !mine && myRooms.pending) return <section className="wrap section"><div className="loading" role="status" aria-label="Loading your room" /></section>
  if (loadingRooms) return <section className="wrap section"><div className="loading" role="status" aria-label="Loading the rooms" /></section>
  return <section className={`visualizer-studio ${materialsOpen ? "" : "materials-closed"} ${panels ? "" : "panels-hidden"}${folded.rooms ? " fold-rooms" : ""}${folded.materials ? " fold-materials" : ""}${folded.dock ? " fold-dock" : ""}`} aria-label="Interactive room visualizer">
    <h1 className="sr-only">DEKOVINO room visualizer</h1>
    <div ref={stageRef} className="studio-stage" onClick={event => { if (!(event.target as HTMLElement).closest(".studio-hotspot")) tuckAfterHotspot() }}><div ref={sceneRef} className="studio-scene">
      <img className="studio-room-image" src={room.image} alt={`${room.name} · Illustrative interior`}
        onLoad={event => { const { naturalWidth: w, naturalHeight: h } = event.currentTarget; if (w && h) setAspects(current => ({ ...current, [room.image]: w / h })) }} />
      <div className="studio-surface-layers">{room.surfaces.map(item => {
        const assigned = assignments[item.id]
        return assigned ? <SurfaceTexture key={item.id} surface={item} className="studio-surface-texture" imageUrl={assigned.imageUrl} alt={`${assigned.name} on ${item.name}`} /> : null
      })}</div>
      {room.surfaces.map((item, index) => <button key={item.id} type="button" className={`studio-hotspot ${item.id === surface.id ? "is-active" : ""}`} style={{ left: `${(item.x + item.w / 2) * 100}%`, top: `${(item.y + item.h / 2) * 100}%` }} aria-label={`Edit ${item.name}`} aria-pressed={item.id === surface.id} onClick={() => { setSurfaceId(item.id); openForEditing() }}><Icon name="Paintbrush" size={18} /><span>{index + 1}</span></button>)}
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
      <button type="button" className="studio-fold studio-fold-rooms" aria-expanded={!folded.rooms} aria-label={folded.rooms ? "Show rooms" : "Hide rooms"} title={folded.rooms ? "Show rooms" : "Hide rooms"} onClick={() => fold("rooms")}><Icon name={folded.rooms ? "ChevronRight" : "ChevronLeft"} size={18} /></button>
      <nav className="studio-room-rail" aria-label="Room types">
        {types.map(item => <button key={item.id} type="button" aria-pressed={item.id === type.id} onClick={() => chooseRoom(item.images[0]!)}><Icon name={item.icon} size={24} /><span>{item.name}</span></button>)}
        <a className="studio-upload" href="#custom" aria-label="Get your own room designed"><Icon name="ImagePlus" size={24} /><span>Your room</span></a>
      </nav>
      <aside className="studio-room-list" aria-label={`${type.name} images`}>
        <div className="studio-panel-heading"><h2>{type.id === "my-rooms" ? "My rooms" : `${type.name} rooms`}</h2><span>{type.images.length}</span></div>
        <div className="studio-room-thumbnails">{type.images.map(item => <button key={item.id} type="button" title={item.name} aria-pressed={item.id === room.id} onClick={() => chooseRoom(item)}><img src={item.image} alt={item.name} /><span className="studio-room-name">{item.name}</span>{item.id === room.id && <Icon name="Check" size={16} />}</button>)}</div>
        <p>{type.id === "my-rooms" ? "Your room photos, marked by your designer. Select a numbered area to try designs." : sceneRoom ? "Marked by our designers. Select a numbered area, then a design." : "Choose a room, then select a surface to edit."}</p>
      </aside>
    </div>
    <aside className="studio-materials" aria-label="Material library">
      <button type="button" className="studio-fold studio-fold-materials" aria-expanded={!folded.materials} aria-label={folded.materials ? "Show materials" : "Hide materials"} title={folded.materials ? "Show materials" : "Hide materials"} onClick={() => fold("materials")}><Icon name={folded.materials ? "ChevronLeft" : "ChevronRight"} size={18} /></button>
      <div className="studio-panel-heading"><div><span className="studio-kicker">Material library</span><h2>Find your finish</h2></div><button type="button" className="studio-info" aria-label="How the visualizer works" onClick={() => setHelp(true)}><Icon name="CircleHelp" size={20} /></button></div>
      <div className="studio-context">
        <div><label htmlFor="studio-category">Category</label><select id="studio-category" title={categories.data?.find(item => item.id === category)?.name} value={category} onChange={event => { setCategoryId(event.target.value); setBrandId(""); setGroup(""); setFinish("") }}>{categories.data?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
        <div><label htmlFor="studio-brand">Brand</label><select id="studio-brand" title={brands.data?.find(item => item.id === brand)?.name ?? "All brands"} value={brand} onChange={event => { setBrandId(event.target.value); setGroup(""); setFinish("") }}><option value="">All brands</option>{brands.data?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
      </div>
      <div className="studio-style-tabs" aria-label="Surface style">
        {suggestions.length > 0 && <button type="button" aria-pressed={showSuggested} onClick={() => { setSuggestedOnly(true); setShortlist(false) }}><span className="studio-style-orb"><Icon name="Sparkles" size={20} /></span><span>Suggested</span></button>}
        <button type="button" aria-pressed={shortlist} onClick={() => customer.whenSignedIn(() => setShortlist(value => !value))}><span className="studio-style-orb"><Icon name="Heart" size={20} /></span><span>Shortlist</span></button>
        <button type="button" aria-pressed={!group && !shortlist && !showSuggested} onClick={() => { setGroup(""); setShortlist(false); setSuggestedOnly(false) }}><span className="studio-style-orb"><Icon name="LayoutGrid" size={20} /></span><span>All</span></button>
        {filters.data?.groups.map(item => <button key={item} type="button" aria-pressed={group === item && !shortlist && !showSuggested} onClick={() => { setGroup(item); setShortlist(false); setSuggestedOnly(false) }}><span className="studio-style-orb"><Icon name="Layers3" size={20} /></span><span>{item}</span></button>)}
      </div>
      <div className="studio-search-tools">
        <label className="studio-search-field" htmlFor="studio-search"><Icon name="Search" size={17} /><input type="search" id="studio-search" maxLength={256} value={search} onChange={event => { setSearch(event.target.value); setSuggestedOnly(false) }} placeholder="Search name or design ID" autoComplete="off" /></label>
        <div className="studio-finish-filter"><label className="sr-only" htmlFor="studio-finish">Filter by finish</label><select id="studio-finish" value={finish} onChange={event => setFinish(event.target.value)}><option value="">All finishes</option>{filters.data?.finishes.map(item => <option key={item}>{item}</option>)}</select></div>
      </div>
      <div className="studio-material-results">
        <div className="studio-results-summary"><span role="status">{designCount} {designCount === 1 ? "design" : "designs"}{showSuggested ? " suggested by your designer" : ""}</span>{filtered ? <button type="button" onClick={() => { setSearch(""); setGroup(""); setFinish(""); setShortlist(false) }}>Clear filters</button> : <span>Choose a swatch to apply</span>}</div>
        {swatches.length ? <div className="studio-swatch-grid">{swatches.map(item => <article key={item.productId} className="studio-swatch">
          <button type="button" className="studio-paint" aria-label={`Apply ${item.name} to ${surface.name}`} aria-pressed={active?.productId === item.productId} onClick={() => paint(item)}><img src={item.imageUrl} alt={item.name} loading="lazy" /><strong>{item.code}</strong><span>{item.name}</span>{active?.productId === item.productId && <span className="swatch-selected"><Icon name="Check" size={14} /></span>}</button>
          <button type="button" className="studio-favourite" aria-label={`${customer.isSaved(item.productId) ? "Unshortlist" : "Shortlist"} ${item.name}`} aria-pressed={customer.isSaved(item.productId)} onClick={() => customer.toggleSaved(item.productId, item.name)}><Icon name="Heart" size={16} /></button>
        </article>)}</div>
          : null}
        {swatches.length > 0 && fromCatalogue && products.data && <Pagination label="designs" pageNumber={pages.pageNumber} pageSize={pages.pageSize} totalCount={products.data.totalCount} onPage={pages.setPage} pageSizes={[48]} busy={products.isPlaceholderData} />}
        {!swatches.length && <div className="studio-empty"><Icon name="SearchX" size={24} /><h3>{products.isPending && !shortlist ? "Loading designs…" : "No matching designs"}</h3><p>{shortlist ? "Shortlist designs with the heart to see them here." : "Try a different search or clear your filters."}</p></div>}
      </div>
      <p className="studio-library-note">Design photographs from each brand. Finish variations are not photographed separately.</p>
    </aside>
    <div className={`studio-surface-dock${dockAtTop ? " is-top" : ""}`} ref={dockRef}>
      <button type="button" className="studio-fold studio-fold-dock" aria-expanded={!folded.dock} aria-label={folded.dock ? "Show editing tools" : "Hide editing tools"} title={folded.dock ? "Show editing tools" : "Hide editing tools"} onClick={() => fold("dock")}><Icon name={folded.dock ? "ChevronUp" : "ChevronDown"} size={18} /></button>
      <div className="studio-editing"><span className="studio-editing-dot" /><div>
        <label className="sr-only" htmlFor="studio-surface">Surface to edit</label>
        <span className="select-control"><select id="studio-surface" aria-label="Surface to edit" value={surface.id} onChange={event => setSurfaceId(event.target.value)}>{room.surfaces.map(item => <option key={item.id} value={item.id}>Editing {item.name}</option>)}</select><Icon name="ChevronDown" size={20} /></span>
        {active ? <a className="studio-selection-details" href={`#product/${active.productId}`}>{active.name} <Icon name="Info" size={13} /></a> : <strong>Select a material swatch</strong>}
      </div></div>
      <div className="studio-dock-actions">
        <button type="button" aria-label="Undo last surface change" disabled={!undo.length} onClick={() => { setRooms(undo.at(-1) ?? {}); setUndo(history => history.slice(0, -1)) }}><Icon name="Undo2" size={20} /></button>
        <button type="button" aria-label="Clear selected surface" disabled={!active} onClick={() => { const next = { ...assignments }; delete next[surface.id]; change(next) }}><Icon name="Eraser" size={20} /></button>
        <button type="button" aria-label="Reset this room" disabled={!hasDesign} onClick={() => change({})}><Icon name="RotateCcw" size={20} /></button>
        <button type="button" className="studio-save" disabled={!hasDesign} onClick={saveRoom}><Icon name="Bookmark" size={20} /><span>Save room</span></button>
      </div>
    </div>
    <p className="studio-concept-note">Concept preview · Confirm colour, scale and finish with a physical sample.</p>
    {help && <Sheet title="How the visualizer works" onClose={() => setHelp(false)}>
      <p>Choose a room, tap a numbered surface, then pick a design to paint it. Save the room to come back to it, or download it as a picture.</p>
      <p>This is a concept preview on sample room photographs. For your own room, our designers can prepare a custom design. <a className="text-link" href="#custom">See design packages</a></p>
    </Sheet>}
  </section>
}

const FOLD_KEY = "dk-visualizer-panels"
const AUTO_TUCK_MS = 5000
function remember(next: object) { try { localStorage.setItem(FOLD_KEY, JSON.stringify(next)) } catch { /* private mode */ } }

/**
 * The desktop tool panels (rooms, materials, editing bar): all open when the visualizer first
 * opens, they slide away by themselves after a few seconds unless the customer is using them,
 * and each folds or opens with its arrow. The choice is remembered. A hotspot tap brings the
 * materials and the editing bar back; Esc or a tap on the photo tucks away what it opened.
 */
export function useFoldablePanels() {
  type Folded = { rooms: boolean; materials: boolean; dock: boolean }
  const [folded, setFolded] = useState<Folded>(() => {
    try { const stored = localStorage.getItem(FOLD_KEY); if (stored) return { rooms: false, materials: false, dock: false, ...JSON.parse(stored) as Partial<Folded> } } catch { /* nothing remembered */ }
    return { rooms: false, materials: false, dock: false }
  })
  const touched = useRef(localStorage.getItem(FOLD_KEY) !== null)
  const openedByHotspot = useRef<Array<keyof Folded>>([])
  useEffect(() => {
    if (touched.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const stop = (event: Event) => { if ((event.target as HTMLElement | null)?.closest?.(".studio-room-picker, .studio-materials, .studio-surface-dock")) touched.current = true }
    document.addEventListener("pointerover", stop); document.addEventListener("focusin", stop)
    let timer = 0
    const tuck = () => {
      if (touched.current) return
      if (!document.querySelector(".studio-room-picker")) { timer = window.setTimeout(tuck, 1000); return }
      touched.current = true
      const next = { rooms: true, materials: true, dock: true }
      setFolded(next); remember(next)
    }
    timer = window.setTimeout(tuck, AUTO_TUCK_MS)
    return () => { window.clearTimeout(timer); document.removeEventListener("pointerover", stop); document.removeEventListener("focusin", stop) }
  }, [])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") tuckAfterHotspot() }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  })
  function fold(which: keyof Folded) {
    touched.current = true; openedByHotspot.current = []
    setFolded(current => { const next = { ...current, [which]: !current[which] }; remember(next); return next })
  }
  function openForEditing() {
    touched.current = true
    setFolded(current => {
      const opened = (["materials", "dock"] as const).filter(key => current[key])
      if (opened.length) openedByHotspot.current = opened
      return { ...current, materials: false, dock: false }
    })
  }
  function tuckAfterHotspot() {
    const keys = openedByHotspot.current
    if (!keys.length) return
    openedByHotspot.current = []
    setFolded(current => { const next = { ...current }; for (const key of keys) next[key] = true; remember(next); return next })
  }
  return { folded, fold, openForEditing, tuckAfterHotspot }
}

/** A room painted with designs (a saved card's picture). */
function RoomPreview({ room, assignments }: { room: RoomImage; assignments: Assignments }) {
  return <div className="room-stage saved-room-stage"><img src={room.image} alt={`${room.name} saved concept`} />{room.surfaces.map(surface => {
    const assigned = assignments[surface.id]
    return assigned ? <SurfaceTexture key={surface.id} surface={surface} className="room-overlay" imageUrl={assigned.imageUrl} alt={`${assigned.name} on ${surface.name}`} /> : null
  })}</div>
}

/** The customer's returned rooms: the designer's picks and every saved version. */
function MyRoomVersions() {
  const { rooms } = useMyRooms()
  const products = useRoomProducts(rooms.map(item => item.request))
  if (!rooms.length) return null
  return <>
    <h2 style={{ marginTop: 12 }}>Your rooms</h2>
    <div className="grid">{rooms.flatMap(({ room, request }) => [
      <article key={`${request.id}-pick`} className="panel">
        <RoomPreview room={room} assignments={picksOf(request, products)} />
        <h3>{request.title}</h3><p>Your designer's picks · {request.hotspots.length} {request.hotspots.length === 1 ? "area" : "areas"}</p>
        <a className="btn-outline" href={`#visualizer?design=${request.id}&return=%23visuals`}>Try designs</a>
      </article>,
      ...request.looks.map(look => <article key={`${request.id}-${look.id}`} className="panel">
        <RoomPreview room={room} assignments={lookAssignments(look, products)} />
        <h3>{look.name}</h3><p>{request.title} · saved to your account</p>
        <a className="btn-outline" href={`#visualizer?design=${request.id}&look=${look.id}&return=%23visuals`}>Open version</a>
      </article>),
    ])}</div>
    <h2 style={{ marginTop: 32 }}>Sample rooms</h2>
  </>
}

/** Saved room designs: the customer's own rooms (in the account) and sample rooms (in this browser). */
export function Visuals() {
  const [visuals, setVisuals] = useState(readVisuals)
  const rooms = useRoomLookup()
  const paged = usePagedRows([...visuals].reverse(), "saved visualizations")
  const remove = (id: string) => { const next = visuals.filter(item => item.id !== id); writeVisuals(next); setVisuals(next) }
  return <section className="wrap section">
    <div className="eyebrow">Saved room ideas</div><Title back="#account">Saved visualizations</Title>
    <MyRoomVersions />
    {visuals.length ? <><div className="grid">{paged.rows.map(visual => {
      const room = rooms.find(visual.roomId)
      if (!room) return rooms.pending ? null : <article key={visual.id} className="panel">
        <h3>Room no longer available</h3><p>This sample room was taken off the visualizer.</p>
        <button type="button" className="text-link" onClick={() => remove(visual.id)}>Remove</button>
      </article>
      const names = Object.values(visual.assignments).map(item => item.name)
      const first = Object.values(visual.assignments)[0]
      return <article key={visual.id} className="panel">
        <RoomPreview room={room} assignments={visual.assignments} />
        <h3>{names.join(", ") || room.name}</h3><p>{room.name} · Concept preview</p>
        <div className="stack"><a className="btn-outline" href={`#visualizer${first ? `/${first.productId}` : ""}?room=${room.id}&saved=${visual.id}&return=%23visuals`}>Open saved preview</a><button type="button" className="text-link" onClick={() => remove(visual.id)}>Remove</button></div>
      </article>
    })}</div>{paged.pager}</> : <Empty icon="ScanEye" title="No room ideas saved." body="Apply a design and save your room to see it here."><a className="btn" href="#visualizer">Open visualizer</a></Empty>}
  </section>
}
