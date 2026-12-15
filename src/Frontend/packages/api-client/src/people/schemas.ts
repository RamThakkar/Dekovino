import { z } from 'zod';
import { pagedSchema } from '../paging';

const choiceSchema = z.object({ key: z.string(), label: z.string() });
export type Choice = z.infer<typeof choiceSchema>;

export const userKindSchema = z.enum(['Client', 'Dealer', 'Employee', 'Designer']);
export type UserKind = z.infer<typeof userKindSchema>;
export const moduleAccessSchema = z.object({ key: z.string(), label: z.string(), view: z.boolean(), add: z.boolean(), edit: z.boolean() });
export type ModuleAccess = z.infer<typeof moduleAccessSchema>;

/** UserDto (User Management). */
export const managedUserSchema = z.object({
  id: z.guid(),
  name: z.string(),
  role: z.string().nullable(),
  roleKind: userKindSchema.nullable(),
  referenceId: z.string().nullable(),
  email: z.string().nullable(),
  whatsApp: z.string().nullable(),
  isActive: z.boolean(),
  clientId: z.guid().nullable(),
  modules: z.array(moduleAccessSchema),
  createdAtUtc: z.string(),
  userCode: z.string().optional(),
});
export type ManagedUser = z.infer<typeof managedUserSchema>;
export const pagedManagedUsersSchema = pagedSchema(managedUserSchema);
export const userFormOptionsSchema = z.object({
  roles: z.array(z.object({ name: z.string(), kind: userKindSchema })),
  modules: z.array(choiceSchema.extend({ canAdd: z.boolean(), canEdit: z.boolean() })),
});
export type UserFormOptions = z.infer<typeof userFormOptionsSchema>;
export type ModuleAccessInput = Omit<ModuleAccess, 'label'>;
export interface UpdateUserInput {
  name: string;
  role: string;
  referenceId: string;
  email: string;
  whatsApp: string;
  modules: ModuleAccessInput[];
}
export interface CreateUserInput extends UpdateUserInput {
  password: string;
}

/** DesignerDto (Designer access). */
export const designerSchema = z.object({
  id: z.guid(),
  name: z.string(),
  employeeId: z.string().nullable(),
  whatsApp: z.string().nullable(),
  email: z.string().nullable(),
  workAreas: z.array(choiceSchema),
  status: z.enum(['Active', 'Revoked']),
  createdAtUtc: z.string(),
});
export type Designer = z.infer<typeof designerSchema>;
export const pagedDesignersSchema = pagedSchema(designerSchema);
export const workAreasSchema = z.array(choiceSchema);
export interface DesignerInput {
  name: string;
  employeeId: string;
  whatsApp: string | null;
  email: string | null;
  workAreas: string[];
  /** Create only; needs an email to sign in with. */
  password: string | null;
}

/** DashboardGrantDto (Dashboard access). */
export const dashboardGrantSchema = z.object({
  id: z.guid(),
  code: z.string(),
  dashboard: choiceSchema,
  user: z.object({ id: z.guid(), name: z.string(), email: z.string().nullable() }).nullable(),
  client: z.object({ id: z.guid(), code: z.string().nullable(), name: z.string().nullable() }),
  validTill: z.string(),
  status: z.enum(['Active', 'Expired']),
  updatedAtUtc: z.string(),
});
export type DashboardGrant = z.infer<typeof dashboardGrantSchema>;
export const pagedDashboardGrantsSchema = pagedSchema(dashboardGrantSchema);
export const dashboardChoicesSchema = z.array(choiceSchema);
