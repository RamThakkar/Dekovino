/**
 * JWT claim decoding. Reads (does NOT verify — the backend verifies) the claims
 * needed for permission-aware UI: permissions, roles, tenant, subject and expiry.
 * Claim names mirror the backend (permission / role / tenant_id).
 */

export interface TokenClaims {
  sub?: string | undefined;
  name?: string | undefined;
  roles: string[];
  permissions: string[];
  tenantId?: string | undefined;
  /** Expiry as epoch seconds, if present. */
  exp?: number | undefined;
}

function base64UrlDecode(segment: string): string {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const withPad = padded + '='.repeat((4 - (padded.length % 4)) % 4);
  // atob exists in browsers, jsdom and Node >= 16 (no Node-only Buffer dependency).
  return decodeURIComponent(
    atob(withPad)
      .split('')
      .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
      .join(''),
  );
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((v): v is string => typeof v === 'string');
  }
  return typeof value === 'string' ? [value] : [];
}

/** Decodes claims from a JWT. Returns null if the token is malformed. */
export function decodeToken(token: string): TokenClaims | null {
  const parts = token.split('.');
  if (parts.length < 2 || !parts[1]) {
    return null;
  }
  try {
    const payload = JSON.parse(base64UrlDecode(parts[1])) as Record<string, unknown>;
    return {
      sub: typeof payload.sub === 'string' ? payload.sub : undefined,
      name: typeof payload.name === 'string' ? payload.name : undefined,
      roles: asStringArray(payload.role ?? payload.roles),
      permissions: asStringArray(payload.permission ?? payload.permissions),
      tenantId: typeof payload.tenant_id === 'string' ? payload.tenant_id : undefined,
      exp: typeof payload.exp === 'number' ? payload.exp : undefined,
    };
  } catch {
    return null;
  }
}

/** True when the token has an exp claim in the past. */
export function isTokenExpired(claims: TokenClaims, nowMs: number = Date.now()): boolean {
  return claims.exp !== undefined && claims.exp * 1000 <= nowMs;
}
