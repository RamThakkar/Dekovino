import { afterEach, describe, expect, it, fireEvent, http, HttpResponse, screen, setupMockServer, vi, waitFor, within } from "@dekovino/testing"
import { fixtures, renderInApp, testApiBaseUrl as api } from "@dekovino/app-shell/testing"
import type { RoomScene } from "@dekovino/api-client"
import { SceneLibrary } from "./scene-library"

const designer = fixtures.user({ fullName: "Meera Iyer", roles: ["Designer"], permissions: ["Designer.Workspace.View", "Designer.Designs.Edit", "Designer.Scenes.Edit"] })
const server = setupMockServer()
afterEach(() => { history.replaceState(null, "", "/"); vi.restoreAllMocks(); vi.unstubAllGlobals() })

const sceneId = "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f61"

/** The scene library API for one new room that moves draft → published → draft. */
function backend() {
  const calls: string[] = []
  let scenes: RoomScene[] = []
  const paged = () => ({ items: scenes, totalCount: scenes.length, pageNumber: 1, pageSize: 12, totalPages: 1 })
  const update = (next: Partial<RoomScene>) => { scenes = scenes.map(item => ({ ...item, ...next })); return HttpResponse.json(scenes[0]) }
  server.use(
    http.get(`${api}/api/auth/me`, () => HttpResponse.json(designer)),
    http.get(`${api}/api/designer/scenes`, () => HttpResponse.json(paged())),
    http.get(`${api}/api/designer/scenes/vocabulary`, () => HttpResponse.json({ roomTypes: ["Kitchen"], surfaceTypes: ["Upper cabinet"] })),
    http.get(`${api}/api/designer/scenes/:id`, () => HttpResponse.json(scenes[0])),
    http.post(`${api}/api/files/uploads`, async ({ request }) => {
      calls.push(`ticket ${(await request.json() as { purpose: string }).purpose}`)
      return HttpResponse.json({ uploadKey: "tmp/room-1", url: `${api}/api/files/local/token-1`, method: "PUT", headers: { "Content-Type": "image/jpeg" }, expiresAtUtc: "2026-12-02T10:00:00Z", maxBytes: 12582912 })
    }),
    http.put(`${api}/api/files/local/token-1`, () => new HttpResponse(null, { status: 204 })),
    http.post(`${api}/api/designer/scenes`, async ({ request }) => {
      const body = await request.json() as { name: string; roomType: string; imageUploadKey: string }
      calls.push(`create ${JSON.stringify(body)}`)
      scenes = [{ id: sceneId, code: "SCN-0001", name: body.name, roomType: body.roomType, imageUrl: `${api}/api/files/public/kitchen.jpg`, isPublished: false, publishedAtUtc: null, hotspots: [], updatedAtUtc: "2026-12-04T09:00:00Z" }]
      return HttpResponse.json(scenes[0], { status: 201 })
    }),
    http.post(`${api}/api/designer/scenes/:id/publish`, async ({ request }) => {
      const body = await request.json() as { hotspots: RoomScene["hotspots"] }
      calls.push(`publish ${JSON.stringify(body.hotspots.map(h => ({ name: h.name, type: h.surfaceType, corners: h.points.length })))}`)
      return update({ hotspots: body.hotspots, isPublished: true, publishedAtUtc: "2026-12-04T10:00:00Z" })
    }),
    http.post(`${api}/api/designer/scenes/:id/unpublish`, () => { calls.push("unpublish"); return update({ isPublished: false }) }),
  )
  return calls
}

describe("Scene library", () => {
  it("adds a room (photo, name, type), draws an area with a surface type and publishes it", async () => {
    if (!("PointerEvent" in window)) vi.stubGlobal("PointerEvent", class extends MouseEvent { pointerId = 1 })
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => ({}) })
    const calls = backend()
    const { user } = renderInApp(<SceneLibrary />, { accessToken: fixtures.tokens().accessToken })

    expect(await screen.findByText("No rooms yet")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "New room" }))
    const form = screen.getByRole("form", { name: "New room" })
    await user.click(within(form).getByRole("button", { name: "Next: draw areas" }))
    expect(within(form).getByRole("alert")).toHaveTextContent("Give the room a name")

    await user.type(within(form).getByLabelText("Room name"), "Kitchen 01")
    await user.type(within(form).getByLabelText("Room type"), "Kitchen")
    await user.upload(within(form).getByLabelText("Room photo"), new File([new Uint8Array([255, 216, 255])], "kitchen.jpg", { type: "image/jpeg" }))
    await user.click(within(form).getByRole("button", { name: "Next: draw areas" }))

    const editor = await screen.findByRole("region", { name: "Room hotspots" })
    expect(calls).toEqual(["ticket scene-image", `create ${JSON.stringify({ name: "Kitchen 01", roomType: "Kitchen", imageUploadKey: "tmp/room-1" })}`])
    expect(location.hash).toBe(`#scenes?scene=${sceneId}`)
    expect(screen.getByText("Draft")).toBeInTheDocument()
    expect(within(editor).getByRole("button", { name: "Publish" })).toBeDisabled()

    await user.click(within(editor).getByRole("button", { name: "Draw polygon" }))
    const stage = within(editor).getByAltText("Kitchen 01 room photo").parentElement!
    for (const [x, y] of [[20, 10], [180, 10], [180, 40], [20, 40]]) fireEvent.pointerUp(stage, { clientX: x, clientY: y })
    fireEvent.pointerUp(stage, { clientX: 21, clientY: 11 })
    await user.clear(within(editor).getByLabelText("Name"))
    await user.type(within(editor).getByLabelText("Name"), "Upper cabinet 1")
    await user.type(within(editor).getByLabelText("Surface type (optional)"), "Upper cabinet")

    await user.click(within(editor).getByRole("button", { name: "Publish" }))
    await waitFor(() => expect(calls).toContain(`publish ${JSON.stringify([{ name: "Upper cabinet 1", type: "Upper cabinet", corners: 4 }])}`))
    expect(await screen.findByText("Kitchen 01 is published: customers can try designs on it now.")).toBeInTheDocument()
    expect(await screen.findByText("Published")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Unpublish" }))
    expect(await screen.findByText("Kitchen 01 is no longer on the storefront.")).toBeInTheDocument()
    expect(calls.at(-1)).toBe("unpublish")
  })

  it("refuses a file that isn't a JPG, PNG or WebP image without calling the API", async () => {
    const calls = backend()
    const { user } = renderInApp(<SceneLibrary />, { accessToken: fixtures.tokens().accessToken })
    await user.click(await screen.findByRole("button", { name: "New room" }))
    const form = screen.getByRole("form", { name: "New room" })
    await user.type(within(form).getByLabelText("Room name"), "Bedroom 01")
    await user.type(within(form).getByLabelText("Room type"), "Bedroom")
    // Past the picker's filter (for example dragged in): the form checks the type itself.
    fireEvent.change(within(form).getByLabelText("Room photo"), { target: { files: [new File(["x"], "room.gif", { type: "image/gif" })] } })
    await user.click(within(form).getByRole("button", { name: "Next: draw areas" }))
    expect(within(form).getByRole("alert")).toHaveTextContent("Choose a JPG, PNG or WebP image")
    expect(calls).toEqual([])
  })
})
