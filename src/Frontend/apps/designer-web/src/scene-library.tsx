import { SCENE_IMAGE_PURPOSE, useScene, useSceneMutation, useScenes, useSceneVocabulary, type RoomScene } from "@dekovino/api-client"
import { FILE_RULES, QueryState, fileProblem, formError, useApi, useListPage, useNotify, useSession, useTransient, useClearOnChange } from "@dekovino/app-shell"
import { FileUpload } from "@dekovino/portal-kit/FileUpload"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { Pagination } from "@dekovino/portal-kit/Pagination"
import { useEffect, useId, useState, type FormEvent } from "react"
import { can } from "./access"
import { SceneEditor } from "./scene-editor"
import { Button, EmptyState, PageHeading, formatDate, statusClass } from "./ui"

/** Room types offered while typing; the designer can type anything else. */
const COMMON_ROOM_TYPES = ["Kitchen", "Bedroom", "Living room", "Bathroom", "Office", "Dining room", "Kids room"]

const sceneFromHash = () => new URLSearchParams(location.hash.split("?")[1]).get("scene") ?? ""
const openScene = (id: string) => history.pushState(null, "", id ? `#scenes?scene=${encodeURIComponent(id)}` : "#scenes")

/** Photo, name and room type: the first step of a new room (and "Edit details" later). */
function SceneDetailsForm({ scene, onDone, onCancel }: { scene?: RoomScene; onDone: (scene: RoomScene) => void; onCancel: () => void }) {
  const api = useApi()
  const listId = useId()
  const vocabulary = useSceneVocabulary(api.scenes)
  const [error, setError] = useTransient("", 10000)
  const [photo, setPhoto] = useState<File | null>(null)
  const save = useSceneMutation(async ({ form, photo }: { form: FormData; photo: File | null }) => {
    const input = { name: String(form.get("name") ?? "").trim(), roomType: String(form.get("roomType") ?? "").trim() }
    const imageUploadKey = photo ? await api.files.upload(SCENE_IMAGE_PURPOSE, photo) : null
    return scene ? api.scenes.update(scene.id, { ...input, imageUploadKey }) : api.scenes.create({ ...input, imageUploadKey: imageUploadKey! })
  })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (!String(form.get("name") ?? "").trim()) { setError("Give the room a name, like Kitchen 01."); return }
    if (!String(form.get("roomType") ?? "").trim()) { setError("Say what room it is, like Kitchen."); return }
    if (!scene && !photo) { setError("Choose the room photo."); return }
    const bad = photo && fileProblem(photo, FILE_RULES.image)
    if (bad) { setError(bad); return }
    setError("")
    try { onDone(await save.mutateAsync({ form, photo })) } catch (caught) { setError(formError(caught)) }
  }

  const roomTypes = [...new Set([...(vocabulary.data?.roomTypes ?? []), ...COMMON_ROOM_TYPES])]
  return <form className="panel scene-form" noValidate onSubmit={event => void submit(event)} aria-label={scene ? "Room details" : "New room"}>
    <h2>{scene ? "Room details" : "New room"}</h2>
    <label>Room name<input name="name" required maxLength={100} defaultValue={scene?.name ?? ""} placeholder="Kitchen 01" /></label>
    <label>Room type<input name="roomType" required maxLength={50} list={listId} defaultValue={scene?.roomType ?? ""} placeholder="Kitchen, Bedroom…" /></label>
    <datalist id={listId}>{roomTypes.map(type => <option key={type} value={type} />)}</datalist>
    <label>{scene ? "Replace photo (optional)" : "Room photo"}<FileUpload Icon={LocalIcon} name="photo" aria-label="Room photo" accept="image/jpeg,image/png,image/webp" aria-describedby={`${listId}-photo`} placeholder={scene ? "Keep the current photo" : "Attach the room photo"} onChange={event => setPhoto(event.target.files?.[0] ?? null)} /></label>
    <small id={`${listId}-photo`}>JPG, PNG or WebP, up to 12 MB. A straight, well-lit photo works best.</small>
    {error && <p className="feedback feedback-error" role="alert">{error}</p>}
    <div className="scene-form-actions">
      <Button icon={scene ? "Save" : "ArrowRight"} disabled={save.isPending}>{save.isPending ? "Saving…" : scene ? "Save details" : "Next: draw areas"}</Button>
      <Button kind="quiet" type="button" onClick={onCancel}>Cancel</Button>
    </div>
  </form>
}

/** One room: its details, the area editor, publish and unpublish. */
function SceneWorkspace({ id, canEdit, onBack }: { id: string; canEdit: boolean; onBack: () => void }) {
  const api = useApi()
  const notify = useNotify()
  const scene = useScene(api.scenes, id)
  const vocabulary = useSceneVocabulary(api.scenes)
  const [editingDetails, setEditingDetails] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useTransient("", 10000)
  useClearOnChange(setError, editingDetails, removing)
  const saveAreas = useSceneMutation(({ hotspots }: { hotspots: RoomScene["hotspots"] }) => api.scenes.saveHotspots(id, hotspots))
  const publish = useSceneMutation(({ hotspots }: { hotspots: RoomScene["hotspots"] }) => api.scenes.publish(id, hotspots))
  const unpublish = useSceneMutation(() => api.scenes.unpublish(id))
  const remove = useSceneMutation(() => api.scenes.remove(id))

  return <QueryState query={scene} label="the room">{room => <section className="scene-workspace" aria-label={`Room ${room.name}`}>
    <PageHeading eyebrow={`Scene library · ${room.code}`} title={room.name} text={`${room.roomType} · ${room.hotspots.length} ${room.hotspots.length === 1 ? "area" : "areas"}`} onBack={onBack} backLabel="Back to the scene library"
      action={<span className={statusClass(room.isPublished ? "Published" : "Draft")}>{room.isPublished ? "Published" : "Draft"}</span>} />
    {canEdit && <div className="scene-actions">
      <Button kind="quiet" icon="Pencil" onClick={() => { setEditingDetails(value => !value); setError("") }}>Edit details</Button>
      {room.isPublished && <Button kind="quiet" icon="EyeOff" disabled={unpublish.isPending} onClick={() => void unpublish.mutateAsync(undefined).then(() => notify.success(`${room.name} is no longer on the storefront.`), caught => setError(formError(caught)))}>Unpublish</Button>}
      <Button kind="danger" icon="Trash2" onClick={() => setRemoving(true)}>Delete room</Button>
    </div>}
    {removing && <div className="feedback-confirm" role="group" aria-label="Confirm removal">
      <p>Delete {room.name}? {room.isPublished ? "It disappears from the storefront at once." : ""}</p>
      <Button kind="danger" disabled={remove.isPending} onClick={() => void remove.mutateAsync(undefined).then(() => { notify.success(`${room.name} deleted.`); onBack() }, caught => setError(formError(caught)))}>Confirm delete</Button>
      <Button kind="quiet" onClick={() => setRemoving(false)}>Cancel</Button>
    </div>}
    {error && <p className="feedback feedback-error" role="alert">{error}</p>}
    {editingDetails && <SceneDetailsForm scene={room} onCancel={() => setEditingDetails(false)} onDone={saved => { setEditingDetails(false); notify.success(`${saved.name} saved.`) }} />}
    <SceneEditor
      key={room.imageUrl}
      imageUrl={room.imageUrl}
      imageAlt={`${room.name} room photo`}
      initialHotspots={room.hotspots}
      editable={canEdit}
      surfaceTypes={vocabulary.data?.surfaceTypes}
      help={room.isPublished
        ? "This room is on the storefront: every customer can try designs on it. Saving updates it at once."
        : "Draw each area customers can change, then Publish: the room appears in the storefront visualizer for every customer."}
      savedNote={room.isPublished ? `Published ${formatDate(room.publishedAtUtc)}` : room.hotspots.length ? "Draft saved" : undefined}
      onSave={async hotspots => {
        await saveAreas.mutateAsync({ hotspots })
        notify.success(room.isPublished ? `${room.name} updated on the storefront.` : `Draft saved: ${hotspots.length} area${hotspots.length === 1 ? "" : "s"}.`)
      }}
      publishLabel={room.isPublished ? "Save and keep published" : "Publish"}
      onPublish={async hotspots => {
        await publish.mutateAsync({ hotspots })
        notify.success(`${room.name} is published: customers can try designs on it now.`)
      }}
    />
  </section>}</QueryState>
}

/**
 * The scene library: sample rooms for the storefront visualizer. New room (photo, name,
 * room type) → draw the areas → Publish. Published rooms show for every customer, guests
 * included. A customer's own room is published from their design request instead.
 */
export function SceneLibrary() {
  const api = useApi()
  const { user } = useSession()
  const canEdit = can(user, "scenes", "edit")
  const [selected, setSelected] = useState(sceneFromHash)
  const [adding, setAdding] = useState(false)
  const [shown, setShown] = useState<"all" | "published" | "draft">("all")
  const listPage = useListPage({ pageSize: 12, resetOn: [shown] })
  const scenes = useScenes(api.scenes, { search: listPage.search, ...listPage.page, ...(shown === "all" ? {} : { published: shown === "published" }) })

  useEffect(() => {
    const sync = () => { setSelected(sceneFromHash()); setAdding(false) }
    addEventListener("hashchange", sync); addEventListener("popstate", sync)
    return () => { removeEventListener("hashchange", sync); removeEventListener("popstate", sync) }
  }, [])
  const open = (id: string) => { openScene(id); setSelected(id); setAdding(false) }

  if (selected) return <SceneWorkspace id={selected} canEdit={canEdit} onBack={() => open("")} />

  return <>
    <PageHeading eyebrow="Visualizer" title="Scene library" text="Sample rooms for the storefront visualizer. Upload a room photo, draw the areas customers can change, and publish."
      action={canEdit && !adding ? <Button icon="Plus" onClick={() => setAdding(true)}>New room</Button> : undefined} />
    {adding && <SceneDetailsForm onCancel={() => setAdding(false)} onDone={scene => open(scene.id)} />}
    <section className="panel list-panel">
      <div className="scene-filters">
        <label>Search rooms<input {...listPage.searchProps} placeholder="Name, type or ID" /></label>
        <div className="scene-tabs" role="group" aria-label="Show">{(["all", "published", "draft"] as const).map(value =>
          <button key={value} type="button" aria-pressed={shown === value} onClick={() => setShown(value)}>{value === "all" ? "All" : value === "published" ? "Published" : "Drafts"}</button>)}</div>
      </div>
      <QueryState query={scenes} label="the scene library">{page => page.items.length
        ? <>
            <ul className="scene-grid" aria-label="Rooms">{page.items.map(scene => <li key={scene.id}><button type="button" className="scene-card" onClick={() => open(scene.id)}>
              <img src={scene.imageUrl} alt="" loading="lazy" />
              <span className="scene-card-copy"><strong>{scene.name}</strong><small>{scene.roomType} · {scene.hotspots.length} {scene.hotspots.length === 1 ? "area" : "areas"}</small></span>
              <span className={statusClass(scene.isPublished ? "Published" : "Draft")}>{scene.isPublished ? "Published" : "Draft"}</span>
            </button></li>)}</ul>
            <Pagination label="rooms" pageNumber={listPage.pageNumber} pageSize={listPage.pageSize} totalCount={page.totalCount} onPage={listPage.setPage} busy={scenes.isPlaceholderData} />
          </>
        : <EmptyState icon="Images" title={listPage.search || shown !== "all" ? "No matching rooms" : "No rooms yet"} text={listPage.search || shown !== "all" ? "Try another search or show all rooms." : "Select New room to upload the first sample room."} />}
      </QueryState>
    </section>
    {!canEdit && <p className="feedback"><LocalIcon name="Lock" size={16} /> You can view the library. Ask an administrator for Scene library access to add rooms.</p>}
  </>
}
