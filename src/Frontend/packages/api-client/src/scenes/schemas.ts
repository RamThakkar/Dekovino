import { z } from 'zod';
import { hotspotSchema } from '../designs/schemas';
import { pagedSchema, type PageParams } from '../paging';

/** A sample room of the scene library (the designer's view: drafts included). */
export const roomSceneSchema = z.object({
  id: z.guid(),
  code: z.string(),
  name: z.string(),
  roomType: z.string(),
  imageUrl: z.string(),
  isPublished: z.boolean(),
  publishedAtUtc: z.string().nullable(),
  hotspots: z.array(hotspotSchema).default([]),
  updatedAtUtc: z.string(),
});
export type RoomScene = z.infer<typeof roomSceneSchema>;
export const pagedRoomScenesSchema = pagedSchema(roomSceneSchema);

/** A published sample room as the storefront shows it. */
export const storeSceneSchema = z.object({
  id: z.guid(),
  name: z.string(),
  roomType: z.string(),
  imageUrl: z.string(),
  hotspots: z.array(hotspotSchema).default([]),
});
export type StoreScene = z.infer<typeof storeSceneSchema>;

/** Room and surface types already used (suggestions while typing). */
export const sceneVocabularySchema = z.object({ roomTypes: z.array(z.string()), surfaceTypes: z.array(z.string()) });
export type SceneVocabulary = z.infer<typeof sceneVocabularySchema>;

export interface SearchScenesParams extends PageParams {
  search?: string;
  published?: boolean;
}

/** Upload purpose of a scene photo (public once the scene is published). */
export const SCENE_IMAGE_PURPOSE = 'scene-image';
