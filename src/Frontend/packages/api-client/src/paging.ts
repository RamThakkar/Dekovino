import { z, type ZodType } from 'zod';

/** The API's paged list envelope (PagedResponse in BuildingBlocks.Contracts). */
export function pagedSchema<T extends ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    totalCount: z.number(),
    pageNumber: z.number(),
    pageSize: z.number(),
    totalPages: z.number(),
  });
}

/** The page a list request asks for (the API's PageRequest): 1-based, at most 100 rows. */
export interface PageParams {
  pageNumber?: number;
  pageSize?: number;
}

export interface Paged<T> {
  items: T[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
}
