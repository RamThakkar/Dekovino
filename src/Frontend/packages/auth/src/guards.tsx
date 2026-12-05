import type { ReactNode } from 'react';
import { useAuth } from './AuthContext';

/**
 * Permission guard. A UX convenience ONLY: it decides what the client renders, never
 * what the server authorizes. The backend enforces authorization on every request.
 * Sign-in gating lives in @dekovino/app-shell (RequireSignIn).
 */
export interface RequirePermissionProps {
  children: ReactNode;
  /** The caller must hold at least one of these permissions. */
  anyOf: string[];
  /** Rendered when the permission check fails. Default: a 403 message. */
  fallback?: ReactNode;
}

export function RequirePermission({
  children,
  anyOf,
  fallback,
}: RequirePermissionProps): ReactNode {
  const { hasAnyPermission } = useAuth();

  if (!hasAnyPermission(...anyOf)) {
    return fallback ?? <div role="alert">You do not have permission to view this.</div>;
  }
  return children;
}
