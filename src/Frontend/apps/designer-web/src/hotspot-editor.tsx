import { myNotificationKeys, overviewKeys, useDesignRequestActions, useSceneVocabulary, type DesignRequest } from "@dekovino/api-client"
import { useApi, useNotify } from "@dekovino/app-shell"
import { SceneEditor } from "./scene-editor"
import { formatDate } from "./ui"

/**
 * The customer's own room: the designer marks the areas on the customer's photo and
 * publishes it to that customer only (they get WhatsApp and email). Nobody else sees it.
 */
export function HotspotEditor({ request, canEdit }: { request: DesignRequest; canEdit: boolean }) {
  const api = useApi()
  const notify = useNotify()
  const actions = useDesignRequestActions(api.designerRequests, api.files, [overviewKeys.all, myNotificationKeys.all])
  const vocabulary = useSceneVocabulary(api.scenes)
  const editable = canEdit && request.status === "InProgress"

  if (!request.referenceImageUrl) {
    return <section className="upload-panel"><div><p className="eyebrow">Room hotspots</p><h3>No room photo</h3><p>The customer didn't upload a photo, so there is nothing to mark. Attach a final image instead.</p></div></section>
  }

  return <SceneEditor
    imageUrl={request.referenceImageUrl}
    imageAlt={`The customer's room photo for ${request.code}`}
    initialHotspots={request.hotspots}
    editable={editable}
    surfaceTypes={vocabulary.data?.surfaceTypes}
    help={editable
      ? `Draw each area, then Publish to customer: only ${request.customerName} sees this room, and they get a WhatsApp message and an email.`
      : request.status === "Delivered" ? `Published to ${request.customerName} on ${formatDate(request.deliveredAtUtc)}. They try designs on these areas in the visualizer.` : "Start the design to mark the areas."}
    savedNote={request.hotspots.length ? "Draft saved" : undefined}
    onSave={async hotspots => {
      await actions.saveHotspots.mutateAsync({ id: request.id, hotspots })
      notify.success(hotspots.length ? `Draft saved: ${hotspots.length} area${hotspots.length === 1 ? "" : "s"}.` : "Areas removed.")
    }}
    publishLabel="Publish to customer"
    onPublish={async hotspots => {
      await actions.publishToCustomer.mutateAsync({ id: request.id, hotspots })
      notify.success(`Published to ${request.customerName}. They get a WhatsApp message and an email.`)
    }}
  />
}
