import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

/**
 * Route guards. These are UX conveniences ONLY — they decide what the client
 * renders, never what the server authorizes. The backend enforces authorization
 * on every request regardless of these guards.
 */

export interface ProtectedRouteProps {
  children: ReactNode;
  /** Where to send unauthenticated users. Default: /login */
  loginPath?: string;
}

export function ProtectedRoute({ children, loginPath = '/login' }: ProtectedRouteProps): ReactNode {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to={loginPath} replace state={{ from: location }} />;
  }
  return children;
}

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
    return (
      fallback ?? (
        <div role="alert">
          You do not have permission to view this.
        </div>
      )
    );
  }
  return children;
}
