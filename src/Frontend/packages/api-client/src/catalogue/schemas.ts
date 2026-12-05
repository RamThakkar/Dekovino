import { z } from 'zod';

/** CategoryDto. */
export const categorySchema = z.object({ id: z.guid(), slug: z.string(), name: z.string(), sortOrder: z.number(), isActive: z.boolean() });
export type Category = z.infer<typeof categorySchema>;

/** ECatalogueDto: an uploaded catalogue PDF. */
export const eCatalogueSchema = z.object({
  id: z.guid(),
  code: z.string(),
  clientId: z.guid(),
  name: z.string(),
  category: categorySchema.nullable(),
  brand: z.object({ id: z.guid(), code: z.string(), name: z.string() }).nullable(),
  sizeBytes: z.number(),
  productCount: z.number(),
  downloadUrl: z.string(),
  uploadedAtUtc: z.string(),
});
export type ECatalogue = z.infer<typeof eCatalogueSchema>;

/** RegisterBrandRequest. */
export interface RegisterBrandInput {
  name: string;
  categoryIds: string[];
  onboardedOn: string;
  accessValidTill: string;
  thumbnailUploadKey: string | null;
}
