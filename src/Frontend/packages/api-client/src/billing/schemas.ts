import { z } from 'zod';

/** PackageDto: a custom-design package customers can buy. */
export const packageSchema = z.object({
  id: z.guid(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  price: z.number(),
  currency: z.string(),
  validityDays: z.number(),
  isActive: z.boolean(),
});
export type Package = z.infer<typeof packageSchema>;

/** SavePackageRequest. */
export interface PackageInput {
  name: string;
  description: string | null;
  price: number;
  validityDays: number;
  isActive: boolean;
}
