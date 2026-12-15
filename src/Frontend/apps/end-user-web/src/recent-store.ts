/** The last designs the customer opened, newest first, kept in this browser. */
const KEY = "dk-recently-viewed"
const LIMIT = 12

export function readViewed(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]")
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string").slice(0, LIMIT) : []
  } catch { return [] }
}

export function recordViewed(id: string) {
  localStorage.setItem(KEY, JSON.stringify([id, ...readViewed().filter(item => item !== id)].slice(0, LIMIT)))
}

export function clearViewed() { localStorage.removeItem(KEY) }
