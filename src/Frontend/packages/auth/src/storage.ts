/**
 * Token storage seam. Default is in-memory (safest against XSS token theft, lost
 * on reload). Apps that need persistence across reloads can supply a custom
 * TokenStorage (e.g. backed by a secure, httpOnly-cookie session refreshed via
 * the backend). Deliberately NOT defaulting to localStorage.
 */
export interface TokenStorage {
  get(): string | null;
  set(token: string | null): void;
}

export function createMemoryStorage(): TokenStorage {
  let value: string | null = null;
  return {
    get: () => value,
    set: (token) => {
      value = token;
    },
  };
}
