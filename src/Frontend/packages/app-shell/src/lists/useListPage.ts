import { useEffect, useState, type ChangeEvent, type KeyboardEvent } from 'react';

/** How long typing must pause before a search is sent. */
export const SEARCH_DELAY_MS = 300;
/** The API refuses longer query values (PageRequestValidation.MaxQueryValueLength). */
export const SEARCH_MAX_LENGTH = 256;
/** Rows per page unless the screen asks for another size. */
export const DEFAULT_PAGE_SIZE = 20;

/** `value`, updated only after it has stopped changing for `delayMs`. */
export function useDebouncedValue<T>(value: T, delayMs = SEARCH_DELAY_MS): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export type ListPageOptions = {
  pageSize?: number;
  /** Shorter search text is not sent (the whole list shows instead). */
  minSearchLength?: number;
  delayMs?: number;
  /** Filter values: when any changes, the list goes back to page 1. */
  resetOn?: readonly unknown[];
};

/**
 * The state behind a searchable, paged list, as most sites do it:
 * - search as you type: the request goes out 300 ms after typing stops, at once on Enter,
 *   and at once when the box is cleared;
 * - a new search, a filter change or a new page size goes back to page 1;
 * - `page` is what to send to the API ({ pageNumber, pageSize }).
 *
 * Bind the search box with `searchProps`; give `pageNumber`, `pageSize`, `setPage` and
 * `setPageSize` to <Pagination>.
 */
export function useListPage({ pageSize: initialSize = DEFAULT_PAGE_SIZE, minSearchLength = 1, delayMs = SEARCH_DELAY_MS, resetOn = [] }: ListPageOptions = {}) {
  const [query, setQueryState] = useState('');
  const [applied, setApplied] = useState('');
  const [pageNumber, setPage] = useState(1);
  const [pageSize, setSize] = useState(initialSize);

  useEffect(() => {
    if (query === applied) return;
    // Clearing the box shows the whole list straight away.
    const timer = setTimeout(() => setApplied(query), query.trim() ? delayMs : 0);
    return () => clearTimeout(timer);
  }, [query, applied, delayMs]);

  const term = applied.trim().slice(0, SEARCH_MAX_LENGTH);
  const search = term.length >= minSearchLength ? term : undefined;

  // Back to page 1 when the search or a filter changes (adjusting state while rendering, as
  // React recommends over an effect, so no request goes out for the old page).
  const resetKey = JSON.stringify([search ?? '', ...resetOn]);
  const [lastReset, setLastReset] = useState(resetKey);
  if (resetKey !== lastReset) {
    setLastReset(resetKey);
    setPage(1);
  }

  /** Sends the search now (Enter in the box). */
  const searchNow = () => setApplied(query);

  return {
    /** What is in the search box. */
    query,
    /** Sets the search box text (stable across renders, safe in effect dependencies). */
    setQuery: setQueryState,
    /** The search text to send: trimmed, or undefined when empty or too short. */
    search,
    /** True while typed text is waiting to be sent. */
    pending: query !== applied,
    searchNow,
    pageNumber,
    pageSize,
    setPage,
    setPageSize: (size: number) => { setSize(size); setPage(1); },
    /** The page to request. */
    page: { pageNumber, pageSize },
    /** Props for the search <input>. */
    searchProps: {
      type: 'search' as const,
      value: query,
      maxLength: SEARCH_MAX_LENGTH,
      autoComplete: 'off',
      onChange: (event: ChangeEvent<HTMLInputElement>) => setQueryState(event.target.value),
      onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          searchNow();
        }
      },
    },
  };
}

export type ListPage = ReturnType<typeof useListPage>;
