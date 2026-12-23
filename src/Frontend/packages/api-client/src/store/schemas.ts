import { z } from 'zod';
import { bannerSchema, discountTypeSchema } from '../catalogue/schemas';
import { packageSchema } from '../billing/schemas';

const namedRefSchema = z.object({ id: z.guid(), name: z.string() });

/** The public storefront (no sign-in): categories, brands, catalogues, products, banners, offers, packages. */
export const storeCategorySchema = z.object({ id: z.guid(), slug: z.string(), name: z.string(), brandCount: z.number(), productCount: z.number(), thumbnailUrl: z.string().nullish() });
export type StoreCategory = z.infer<typeof storeCategorySchema>;

export const storeBrandSchema = z.object({
  id: z.guid(), name: z.string(), categoryIds: z.array(z.guid()), thumbnailUrl: z.string().nullable(), productCount: z.number(), catalogueCount: z.number(),
});
export type StoreBrand = z.infer<typeof storeBrandSchema>;

export const storeCatalogueSchema = z.object({ id: z.guid(), name: z.string(), categoryId: z.guid(), brand: namedRefSchema, sizeBytes: z.number(), downloadUrl: z.string() });
export type StoreCatalogue = z.infer<typeof storeCatalogueSchema>;

export const storeProductSchema = z.object({
  id: z.guid(),
  name: z.string(),
  designCode: z.string(),
  group: z.string(),
  category: namedRefSchema,
  brand: namedRefSchema,
  catalogueId: z.guid().nullable(),
  dimensions: z.string().nullable(),
  finishes: z.array(z.string()),
  discountType: discountTypeSchema.nullable(),
  discountValue: z.number().nullable(),
  inStock: z.boolean(),
  /** The full sheet. */
  imageUrl: z.string(),
  /** A close-up. */
  thumbnailUrl: z.string(),
  /** The full-sheet picture shown in a pop-up, when one was uploaded. */
  fullSheetUrl: z.string().nullable().optional(),
});
export type StoreProduct = z.infer<typeof storeProductSchema>;

export const storeProductDetailSchema = z.object({
  product: storeProductSchema,
  description: z.string().nullable(),
  catalogue: storeCatalogueSchema.nullable(),
  related: z.array(storeProductSchema),
});
export type StoreProductDetail = z.infer<typeof storeProductDetailSchema>;

export const storeFiltersSchema = z.object({ groups: z.array(z.string()), finishes: z.array(z.string()) });
export type StoreFilters = z.infer<typeof storeFiltersSchema>;

export const storeOfferSchema = z.object({
  id: z.guid(),
  kind: z.enum(['PromoCode', 'DiscountedRange']),
  /** The promo code itself when kind is PromoCode. */
  name: z.string(),
  discountType: discountTypeSchema,
  discountValue: z.number(),
  validTill: z.string(),
  condition: z.string().nullable(),
  categoryId: z.guid(),
  brandId: z.guid(),
  brandName: z.string(),
  productId: z.guid(),
  productName: z.string(),
  catalogueId: z.guid().nullable(),
});
export type StoreOffer = z.infer<typeof storeOfferSchema>;

export const storePincodeSchema = z.object({ code: z.string(), isServiceable: z.boolean(), region: z.string().nullable() });
export type StorePincode = z.infer<typeof storePincodeSchema>;

export { bannerSchema as storeBannerSchema, packageSchema as storePackageSchema };

export interface StoreProductParams {
  categoryId?: string;
  brandId?: string;
  catalogueId?: string;
  group?: string;
  finish?: string;
  search?: string;
  discountedOnly?: boolean;
  sort?: 'Name' | 'NameDescending' | 'Newest';
  pageNumber?: number;
  pageSize?: number;
}
