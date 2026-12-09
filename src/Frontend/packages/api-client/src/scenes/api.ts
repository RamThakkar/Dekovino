import type { HttpClient } from '../http';
import type { Hotspot } from '../designs/schemas';
import { pagedRoomScenesSchema, roomSceneSchema, sceneVocabularySchema, type RoomScene, type SearchScenesParams } from './schemas';

const base = '/api/designer/scenes';
const one = (id: string) => `${base}/${encodeURIComponent(id)}`;

/** The designer's scene library: sample rooms for the storefront visualizer. */
export function createSceneLibraryApi(http: HttpClient) {
  return {
    search: async (params: SearchScenesParams = {}) => pagedRoomScenesSchema.parse(await http.get<unknown>(base, { query: { ...params } })),
    get: async (id: string): Promise<RoomScene> => roomSceneSchema.parse(await http.get<unknown>(one(id))),
    vocabulary: async () => sceneVocabularySchema.parse(await http.get<unknown>(`${base}/vocabulary`)),
    create: async (input: { name: string; roomType: string; imageUploadKey: string }): Promise<RoomScene> =>
      roomSceneSchema.parse(await http.post<unknown>(base, input)),
    update: async (id: string, input: { name: string; roomType: string; imageUploadKey: string | null }): Promise<RoomScene> =>
      roomSceneSchema.parse(await http.put<unknown>(one(id), input)),
    saveHotspots: async (id: string, hotspots: Hotspot[]): Promise<RoomScene> => roomSceneSchema.parse(await http.put<unknown>(`${one(id)}/hotspots`, { hotspots })),
    /** Saves the hotspots and shows the scene to every storefront visitor. */
    publish: async (id: string, hotspots: Hotspot[]): Promise<RoomScene> => roomSceneSchema.parse(await http.post<unknown>(`${one(id)}/publish`, { hotspots })),
    unpublish: async (id: string): Promise<RoomScene> => roomSceneSchema.parse(await http.post<unknown>(`${one(id)}/unpublish`)),
    remove: (id: string) => http.delete<void>(one(id)),
  };
}
export type SceneLibraryApi = ReturnType<typeof createSceneLibraryApi>;
