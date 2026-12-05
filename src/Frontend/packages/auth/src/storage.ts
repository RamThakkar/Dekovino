/**
 * Token storage seam. Access tokens stay in memory (safest against XSS token theft).
 * The refresh token may use {@link createSessionStorage}, so a page reload keeps the
 * user signed in until the tab closes. Deliberately never localStorage: that would
 * keep the session in every tab and after the browser closes.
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

/**
 * Keeps the value in sessionStorage under `key` (this tab only, cleared when it closes).
 * Falls back to memory when the browser blocks storage (private mode, policies).
 */
export function createSessionStorage(key: string): TokenStorage {
  const fallback = createMemoryStorage();
  return {
    get: () => {
      try {
        return window.sessionStorage.getItem(key);
      } catch {
        return fallback.get();
      }
    },
    set: (token) => {
      try {
        if (token === null) {
          window.sessionStorage.removeItem(key);
        } else {
          window.sessionStorage.setItem(key, token);
        }
      } catch {
        fallback.set(token);
      }
    },
  };
}
