import { useEffect } from "react";
import "./pagination.css";

/** Page sizes offered to the user (as in the approved design); the API accepts at most 100 rows a page. */
export const PAGE_SIZES = [12, 24, 48] as const;

/**
 * The page numbers to show: always the first and the last, the current page with one
 * neighbour on each side, and "…" for the gaps (1 … 4 5 6 … 20).
 */
export function pageItems(page: number, totalPages: number): (number | "gap")[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const pages = new Set([1, totalPages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= totalPages));
  // Keep the run at an edge long enough that a single hidden page shows as a number, not "…".
  if (page <= 4) [2, 3, 4, 5].forEach((p) => pages.add(p));
  if (page >= totalPages - 3) [totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1].forEach((p) => pages.add(p));
  const sorted = [...pages].sort((a, b) => a - b);
  const items: (number | "gap")[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1]! > 1) items.push("gap");
    items.push(p);
  });
  return items;
}

export type PaginationProps = {
  /** What the rows are, for screen readers and the summary ("clients"). */
  label: string;
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  onPage: (page: number) => void;
  /** Shows the rows-per-page choice when given. */
  onPageSize?: (size: number) => void;
  pageSizes?: readonly number[];
  /** True while the next page is loading (the current rows stay on screen). */
  busy?: boolean;
  /** Shows the controls even when everything fits on one page (the Designer look). */
  always?: boolean;
};

/**
 * Server-side paging controls under a list, as in the approved design: "13–24 of 134",
 * "Per page", Previous, the page numbers and Next. Shown only when there are more records than
 * the smallest page size, so a short list has no pager.
 */
export function Pagination({ label, pageNumber, pageSize, totalCount, onPage, onPageSize, pageSizes = PAGE_SIZES, busy, always }: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const page = Math.min(Math.max(1, pageNumber), totalPages);
  // After rows are removed the current page may no longer exist: show the last one.
  useEffect(() => {
    if (pageNumber > totalPages && totalCount > 0) onPage(totalPages);
  }, [pageNumber, totalPages, totalCount, onPage]);
  const sizes = pageSizes.includes(pageSize) ? pageSizes : [...pageSizes, pageSize].sort((a, b) => a - b);
  // Nothing to page through: everything fits even at the smallest page size, so the controls
  // would only be noise (the list already says how many rows it holds).
  if ((!always && totalCount === 0) || (!always && ((!onPageSize && totalPages === 1) || totalCount <= sizes[0]!))) return null;

  const from = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, totalCount);
  const go = (next: number) => { if (next !== page && next >= 1 && next <= totalPages) onPage(next); };

  return (
    <nav className="list-pagination" aria-label={`${label} pages`} aria-busy={busy || undefined}>
      <p className="list-pagination-summary" aria-live="polite">
        <strong>{from.toLocaleString("en-IN")}–{to.toLocaleString("en-IN")}</strong> of{" "}
        <strong>{totalCount.toLocaleString("en-IN")}</strong><span className="sr-only"> {label}</span>
      </p>
      <div className="list-pagination-controls">
        {onPageSize && (
          <label className="list-pagination-size">
            Per page
            <select value={pageSize} onChange={(event) => onPageSize(Number(event.target.value))}>
              {sizes.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
        )}
        <div className="list-pagination-nav">
        <button type="button" className="list-pagination-step" onClick={() => go(page - 1)} disabled={page <= 1} aria-label="Previous page">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg> Previous
        </button>
        <ol className="list-pagination-pages">
          {pageItems(page, totalPages).map((item, i) => item === "gap"
            ? <li key={`gap-${i}`} className="list-pagination-gap" aria-hidden="true">…</li>
            : <li key={item}>
                <button type="button" onClick={() => go(item)} aria-current={item === page ? "page" : undefined} aria-label={`Page ${item}`}>
                  {item}
                </button>
              </li>)}
        </ol>
        <button type="button" className="list-pagination-step" onClick={() => go(page + 1)} disabled={page >= totalPages} aria-label="Next page">
          Next <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>
        </button>
        </div>
      </div>
    </nav>
  );
}
