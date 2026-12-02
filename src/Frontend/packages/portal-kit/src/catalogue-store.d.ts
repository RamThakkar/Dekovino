export type CatalogueRecord = { id: string; name: string; image: string; thumbnail?: string; status: string; source?: string; categoryId?: string; brandId?: string; catalogueId?: string; group?: string; description?: string; dimensions?: string; finishes?: string[]; title?: string; body?: string; href?: string; action?: string; sequence?: number; expires?: string; updatedAt?: string; [key: string]: unknown }
export type CatalogueCategory = { id: string; name: string }
export type CatalogueBrand = { id: string; name: string; categoryIds: string[] }
export type CatalogueSnapshot = { categories: CatalogueCategory[]; brands: CatalogueBrand[]; version: number; products: CatalogueRecord[]; banners: CatalogueRecord[]; catalogues: Record<string, unknown>[] }
export function assetUrl(path: string): string
export function saveImage(file: File): Promise<string>
export function readCatalogue(): Promise<CatalogueSnapshot>
export function rawCatalogue(): CatalogueSnapshot
export function subscribe(callback: () => void): () => void
export function saveRecord(kind: 'products' | 'banners', record: CatalogueRecord): void
export function removeRecord(kind: 'products' | 'banners', id: string): void
export const ready: Promise<CatalogueSnapshot>
export function resolveAsset(value:string): Promise<string>
export function savePDF(file:File): Promise<string>
