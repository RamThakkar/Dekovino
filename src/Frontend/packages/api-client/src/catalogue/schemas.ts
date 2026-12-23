import { z } from 'zod';

/** CategoryDto. */
export const categorySchema = z.object({ id: z.guid(), slug: z.string(), name: z.string(), sortOrder: z.number(), isActive: z.boolean(), thumbnailUrl: z.string().nullish() });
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

const refSchema = z.object({ id: z.guid(), code: z.string(), name: z.string() });

export const publicationStatusSchema = z.enum(['Draft', 'Published']);
export type PublicationStatus = z.infer<typeof publicationStatusSchema>;
export const discountTypeSchema = z.enum(['Percentage', 'Amount']);
export type DiscountType = z.infer<typeof discountTypeSchema>;

/** ProductDto: a design in a client's catalogue. Image URLs may expire; don't keep them. */
export const productSchema = z.object({
  id: z.guid(),
  code: z.string(),
  clientId: z.guid(),
  category: categorySchema.nullable(),
  brand: refSchema.nullable(),
  catalogue: refSchema.nullable(),
  name: z.string(),
  designCode: z.string(),
  group: z.string(),
  description: z.string().nullable(),
  dimensions: z.string().nullable(),
  finishes: z.array(z.string()),
  quantity: z.number().nullable(),
  discountType: discountTypeSchema.nullable(),
  discountValue: z.number().nullable(),
  status: publicationStatusSchema,
  imageUrl: z.string(),
  thumbnailUrl: z.string().nullable(),
  fullSheetUrl: z.string().nullable().optional(),
  updatedAtUtc: z.string(),
});
export type Product = z.infer<typeof productSchema>;

/** SaveProductRequest (create and update). The image is required on create. */
export interface ProductInput {
  categoryId: string;
  brandId: string;
  catalogueId: string | null;
  name: string;
  designCode: string;
  group: string | null;
  description: string | null;
  dimensions: string | null;
  finishes: string[];
  quantity: number | null;
  discountType: DiscountType | null;
  discountValue: number | null;
  status: PublicationStatus;
  imageUploadKey: string | null;
  thumbnailUploadKey: string | null;
  fullSheetUploadKey?: string | null;
}

export interface ProductSearchParams {
  search?: string;
  status?: PublicationStatus;
  categoryId?: string;
  brandId?: string;
  catalogueId?: string;
  group?: string;
  sort?: 'Name' | 'Newest' | 'DesignCode';
  pageNumber?: number;
  pageSize?: number;
}

export const bannerStateSchema = z.enum(['Draft', 'Published', 'Expired']);
export type BannerState = z.infer<typeof bannerStateSchema>;

/** BannerDto: a storefront banner (platform-wide). */
export const bannerSchema = z.object({
  id: z.guid(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  actionLabel: z.string(),
  link: z.string().nullable(),
  sequence: z.number(),
  expiresOn: z.string().nullable(),
  status: bannerStateSchema,
  imageUrl: z.string(),
  updatedAtUtc: z.string(),
});
export type Banner = z.infer<typeof bannerSchema>;

/** SaveBannerRequest. The image is required on create. */
export interface BannerInput {
  name: string;
  description: string | null;
  actionLabel: string | null;
  link: string | null;
  sequence: number;
  expiresOn: string | null;
  status: PublicationStatus;
  imageUploadKey: string | null;
}

/** UploadECatalogueRequest. A blank name means the file's name. */
export interface ECatalogueInput {
  categoryId: string;
  brandId: string;
  uploadKey: string;
  name: string | null;
}

/** CreateCategoryRequest / UpdateCategoryRequest (the slug can't change). */
export interface CreateCategoryInput {
  name: string;
  slug: string | null;
  sortOrder: number;
  thumbnailUploadKey?: string | null;
}
export interface UpdateCategoryInput {
  name: string;
  sortOrder: number;
  isActive: boolean;
  /** A new picture for the category; leave out to keep the current one. */
  thumbnailUploadKey?: string | null;
}
