import type { HttpClient } from '../http';
import {
  authResponseSchema,
  currentUserSchema,
  pagedUsersSchema,
  roleSummarySchema,
  userAccessViewSchema,
  type AuthResponse,
  type CurrentUser,
  type PagedUsers,
  type RoleSummary,
  type UpdateUserAccessInput,
  type UserAccessView,
} from './schemas';

/** Authentication API (sign-in, refresh, sign-out, current user, password change). */
export function createAuthApi(http: HttpClient) {
  return {
    /** Signs in with an email, or with `{ mobile }` (dealers sign in with their mobile number). */
    async login(identity: string | { mobile: string }, password: string): Promise<AuthResponse> {
      const data = await http.post<unknown>('/api/auth/login', typeof identity === 'string' ? { email: identity, password } : { mobile: identity.mobile, password });
      return authResponseSchema.parse(data);
    },
    async refresh(refreshToken: string): Promise<AuthResponse> {
      const data = await http.post<unknown>('/api/auth/refresh', { refreshToken });
      return authResponseSchema.parse(data);
    },
    async logout(refreshToken: string): Promise<void> {
      await http.post<void>('/api/auth/logout', { refreshToken });
    },
    async me(): Promise<CurrentUser> {
      return currentUserSchema.parse(await http.get<unknown>('/api/auth/me'));
    },
    /** Emails a link to choose a new password. The answer is the same whether or not the email has an account. */
    async forgotPassword(email: string, appUrl: string): Promise<void> {
      await http.post<void>('/api/auth/forgot-password', { email, appUrl });
    },
    /** Sets a new password with the token from the emailed link; every session ends. */
    async resetPassword(email: string, token: string, newPassword: string): Promise<void> {
      await http.post<void>('/api/auth/reset-password', { email, token, newPassword });
    },
    /** Returns a new token pair; the old session ends. */
    async changePassword(currentPassword: string, newPassword: string): Promise<AuthResponse> {
      const data = await http.post<unknown>('/api/auth/change-password', { currentPassword, newPassword });
      return authResponseSchema.parse(data);
    },
  };
}
export type AuthApi = ReturnType<typeof createAuthApi>;

/** Access-management API (users, roles, per-user permission matrix). */
export function createAccessApi(http: HttpClient) {
  return {
    async listUsers(search: string | undefined, pageNumber = 1, pageSize = 20): Promise<PagedUsers> {
      const data = await http.get<unknown>('/api/access/users', {
        query: { search, pageNumber, pageSize },
      });
      return pagedUsersSchema.parse(data);
    },
    async listRoles(): Promise<RoleSummary[]> {
      const data = await http.get<unknown>('/api/access/roles');
      return roleSummarySchema.array().parse(data);
    },
    async getUserAccess(userId: string): Promise<UserAccessView> {
      const data = await http.get<unknown>(`/api/access/users/${encodeURIComponent(userId)}/access`);
      return userAccessViewSchema.parse(data);
    },
    async updateUserAccess(userId: string, input: UpdateUserAccessInput): Promise<void> {
      await http.put<void>(`/api/access/users/${encodeURIComponent(userId)}/access`, input);
    },
  };
}
export type AccessApi = ReturnType<typeof createAccessApi>;
