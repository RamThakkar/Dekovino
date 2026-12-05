import { z } from 'zod';

/** Schemas mirroring the backend Access/Auth contracts. */

export const authResponseSchema = z.object({
  accessToken: z.string(),
  accessTokenExpiresAtUtc: z.string(),
  refreshToken: z.string(),
  refreshTokenExpiresAtUtc: z.string(),
  /** The password was set by someone else: change it before the token has any permissions. */
  passwordChangeRequired: z.boolean(),
});
export type AuthResponse = z.infer<typeof authResponseSchema>;

/** GET /api/auth/me: the signed-in user. */
export const currentUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().nullable(),
  fullName: z.string().nullable(),
  tenantId: z.string().uuid().nullable(),
  roles: z.array(z.string()),
  permissions: z.array(z.string()),
  passwordChangeRequired: z.boolean(),
});
export type CurrentUser = z.infer<typeof currentUserSchema>;

export const userSummarySchema = z.object({
  id: z.string().uuid(),
  email: z.string().nullable(),
  fullName: z.string().nullable(),
  tenantId: z.string().uuid().nullable(),
  isActive: z.boolean(),
  roles: z.array(z.string()),
});
export type UserSummary = z.infer<typeof userSummarySchema>;

export const pagedUsersSchema = z.object({
  items: z.array(userSummarySchema),
  totalCount: z.number(),
  pageNumber: z.number(),
  pageSize: z.number(),
  totalPages: z.number(),
});
export type PagedUsers = z.infer<typeof pagedUsersSchema>;

export const roleSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  moduleArea: z.string().nullable(),
  isSystemRole: z.boolean(),
});
export type RoleSummary = z.infer<typeof roleSummarySchema>;

export const permissionGrantViewSchema = z.object({
  name: z.string(),
  moduleArea: z.string(),
  grantedByRole: z.boolean(),
  userOverride: z.boolean().nullable(),
});
export type PermissionGrantView = z.infer<typeof permissionGrantViewSchema>;

export const userAccessViewSchema = z.object({
  userId: z.string().uuid(),
  roles: z.array(z.string()),
  permissions: z.array(permissionGrantViewSchema),
});
export type UserAccessView = z.infer<typeof userAccessViewSchema>;

export interface PermissionOverrideInput {
  permissionName: string;
  isGranted: boolean;
}

export interface UpdateUserAccessInput {
  roleIds: string[];
  overrides: PermissionOverrideInput[];
}
