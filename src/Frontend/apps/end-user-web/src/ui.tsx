import { SEARCH_DELAY_MS, SEARCH_MAX_LENGTH, describeError } from "@dekovino/app-shell"
import { ApiError } from "@dekovino/api-client"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { Pagination } from "@dekovino/portal-kit/Pagination"
import { useEffect, useRef, useState, type ChangeEvent, type ComponentProps, type FormEvent, type MouseEvent, type ReactNode } from "react"

/**
 * The storefront icon. The approved CSS styles icons as `.ui-icon` children (`.select-control >
 * .ui-icon` places the dropdown chevron inside the field, and so on); our icon is a span around
 * the svg, so the span carries `ui-icon` too and the svg inside it fills the span.
 */
export function Icon({ className, ...props }: ComponentProps<typeof LocalIcon>) {
  return <LocalIcon {...props} className={`ui-icon${className ? ` ${className}` : ""}`} />
}

/** The hash route: `#route/segment/segment?query`, like the approved storefront. */
export interface Place {
  route: string
  segments: string[]
  query: URLSearchParams
}

export function readPlace(): Place {
  const [path = "", search = ""] = location.hash.replace(/^#\/?/, "").split("?")
  const [route = "home", ...segments] = path.split("/").filter(Boolean)
  return { route: route || "home", segments, query: new URLSearchParams(search) }
}

/** The current place, following hash changes (links, back and forward). */
export function usePlace(): Place {
  const [place, setPlace] = useState(readPlace)
  useEffect(() => {
    const update = () => { setPlace(readPlace()); scrollTo({ top: 0 }) }
    // A live search rewrites the address without a new page: no scroll, no history entry.
    const refine = () => setPlace(readPlace())
    addEventListener("hashchange", update)
    addEventListener(PLACE_REFINED, refine)
    return () => { removeEventListener("hashchange", update); removeEventListener(PLACE_REFINED, refine) }
  }, [])
  return place
}

const PLACE_REFINED = "dekovino:place-refined"

/** Replaces the address (the same page, refined) without adding a history entry. */
export function replacePlace(hash: string) {
  history.replaceState(history.state, "", hash.startsWith("#") ? hash : `#${hash}`)
  dispatchEvent(new Event(PLACE_REFINED))
}

/**
 * A search box that searches as you type, like most shops: the address's `?q=` follows the
 * text once typing pauses (300 ms; at once on Enter or when cleared), starting from
 * `minLength` characters, and the results go back to page 1. Back and forward, or a link,
 * put their own text in the box.
 */
export function useLiveSearch(place: Place, { key = "q", minLength = 2 }: { key?: string; minLength?: number } = {}) {
  const term = place.query.get(key) ?? ""
  const [value, setValue] = useState(term)
  const [written, setWritten] = useState(term)
  const [seen, setSeen] = useState(term)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  // The address changed from outside (not by this box): show its text.
  if (term !== seen) {
    setSeen(term)
    if (term !== written) { setValue(term); setWritten(term) }
  }

  function apply(text: string) {
    const next = text.trim().slice(0, SEARCH_MAX_LENGTH)
    if (next && next.length < minLength) return
    const now = readPlace()
    if ((now.query.get(key) ?? "") === next) return
    setWritten(next)
    replacePlace(withQuery(now, { [key]: next || null, page: null }))
  }

  return {
    value,
    inputProps: {
      type: "search" as const,
      value,
      maxLength: SEARCH_MAX_LENGTH,
      autoComplete: "off",
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        const text = event.target.value
        setValue(text)
        clearTimeout(timer.current)
        timer.current = setTimeout(() => apply(text), text.trim() ? SEARCH_DELAY_MS : 0)
      },
    },
    /** Search now (Enter or the Search button). */
    submit: (event?: FormEvent) => { event?.preventDefault(); clearTimeout(timer.current); apply(value) },
  }
}

export const go = (hash: string) => { location.hash = hash.replace(/^#/, "") }

/** Sets query values on the current route (empty values are removed). */
export function withQuery(place: Place, changes: Record<string, string | null>) {
  const query = new URLSearchParams(place.query)
  for (const [key, value] of Object.entries(changes)) {
    if (value) query.set(key, value)
    else query.delete(key)
  }
  const path = [place.route, ...place.segments].join("/")
  return `#${path}${query.size ? `?${query}` : ""}`
}

export const money = (value: number | null | undefined, currency = "INR") =>
  value === null || value === undefined ? "Price on request" : value.toLocaleString("en-IN", { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: 2 })
export const day = (value: string) => new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
export const discountLabel = (type: "Percentage" | "Amount" | null, value: number | null) =>
  type && value !== null ? (type === "Percentage" ? `${value}% off` : `${money(value)} off`) : null

export function FlowPath({ steps }: { steps: { label: string; href?: string }[] }) {
  const all = steps[0]?.label === "Home" ? steps : [{ label: "Home", href: "#home" }, ...steps]
  return <nav className="flow-path" aria-label="Discovery path">{all.map((step, index) => <span key={`${step.label}-${index}`} style={{ display: "contents" }}>
    {index > 0 && <Icon name="ChevronRight" size={14} />}
    {step.href ? <a href={step.href}>{step.label}</a> : <span aria-current={index === all.length - 1 ? "page" : undefined}>{step.label}</span>}
  </span>)}</nav>
}

export function PageBack({ href }: { href: string }) {
  return <nav className="wrap page-back" aria-label="Return navigation"><a className="text-link" href={href}><Icon name="ArrowLeft" size={18} /> Back</a></nav>
}

/** Pages visited in this tab, so a back arrow can return to the screen the customer came from. */
const visited: string[] = []
if (typeof window !== "undefined") {
  visited.push(window.location.hash)
  window.addEventListener("hashchange", () => { visited.push(window.location.hash); if (visited.length > 50) visited.shift() })
}

/**
 * A page heading with the approved back arrow beside it. With `previous`, the arrow returns to the
 * screen the customer came from (when it was inside the app) and falls back to `back` otherwise.
 */
export function Title({ back, previous = true, children }: { back?: string; previous?: boolean; children: ReactNode }) {
  function goBack(event: MouseEvent<HTMLAnchorElement>) {
    if (!previous || visited.length < 2) return
    event.preventDefault()
    window.history.back()
  }
  return back
    ? <div className="customer-title-row"><a className="customer-title-back" href={back} aria-label="Back" onClick={goBack}><Icon name="ArrowLeft" size={22} /></a><h1>{children}</h1></div>
    : <h1>{children}</h1>
}

/** Waits for a list or record, with the storefront's loading shimmer. */
export function Loading({ label }: { label: string }) {
  return <div className="loading" role="status" aria-label={`Loading ${label}`} />
}

export function SectionTitle({ kicker, title, body, action }: { kicker: string; title: string; body?: string; action?: ReactNode }) {
  return <div className="section-head"><div><div className="eyebrow">{kicker}</div><h2>{title}</h2>{body && <p>{body}</p>}</div>{action}</div>
}

export function EmptyPage({ title, body, href, action = "Continue" }: { title: string; body: string; href: string; action?: string }) {
  return <section className="wrap section"><div className="empty"><h1>{title}</h1><p>{body}</p><a className="btn" href={href}>{action}</a></div></section>
}

/** A page whose data failed to load: the reason and a way to try again. */
export function LoadError({ error, retry }: { error: unknown; retry: () => void }) {
  const { message, reference } = describeError(error)
  const status = error instanceof ApiError ? error.status : 0
  const heading = status === 404 ? "We couldn't find that." : status === 409 || status === 422 ? "Not available right now." : "Something went wrong."
  return <div className="empty" role="alert"><Icon name="CircleAlert" size={30} /><h2>{heading}</h2><p>{message}{reference ? ` Reference: ${reference}` : ""}</p><button type="button" className="btn-outline" onClick={retry}>Try again</button></div>
}

export function Empty({ icon, title, body, children }: { icon: string; title: string; body: string; children?: ReactNode }) {
  return <div className="empty"><Icon name={icon} size={30} /><h2>{title}</h2><p>{body}</p>{children}</div>
}

export function Stepper({ label, value, min = 1, max = 999, onChange, busy }: { label: string; value: number; min?: number; max?: number; onChange: (value: number) => void; busy?: boolean }) {
  return <div className="quantity" aria-label={`Quantity for ${label}`}>
    <button type="button" aria-label="Decrease quantity" disabled={busy || value <= min} onClick={() => onChange(value - 1)}><Icon name="Minus" size={17} /></button>
    <span>{value}</span>
    <button type="button" aria-label="Increase quantity" disabled={busy || value >= max} onClick={() => onChange(value + 1)}><Icon name="Plus" size={17} /></button>
  </div>
}

/** A labelled select in the storefront's chevron wrapper. */
export function Select({ id, label, hidden, value, onChange, children }: { id: string; label: string; hidden?: boolean; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return <>
    <label className={hidden ? "sr-only" : undefined} htmlFor={id}>{label}</label>
    <span className="select-control"><select id={id} value={value} onChange={event => onChange(event.target.value)}>{children}</select><Icon name="ChevronDown" size={18} /></span>
  </>
}

/** The storefront's dialog sheet: modal, closes on Escape, keeps focus inside. */
export function Sheet({ title, className, onClose, children }: { title: string; className?: string; onClose: () => void; children: ReactNode }) {
  const sheet = useRef<HTMLElement>(null)
  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null
    document.body.classList.add("has-sheet")
    ;(sheet.current?.querySelector<HTMLElement>("input,select,textarea") ?? sheet.current?.querySelector<HTMLElement>("button"))?.focus({ preventScroll: true })
    const keys = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return }
      if (event.key !== "Tab" || !sheet.current) return
      const items = [...sheet.current.querySelectorAll<HTMLElement>("button,input,select,textarea,a[href]")].filter(item => !item.hasAttribute("disabled") && item.getClientRects().length)
      const first = items[0], last = items.at(-1)
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    document.addEventListener("keydown", keys)
    return () => { document.removeEventListener("keydown", keys); document.body.classList.remove("has-sheet"); trigger?.focus?.({ preventScroll: true }) }
  }, [onClose])
  return <div className="sheet-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section ref={sheet} className={`sheet ${className ?? ""}`} role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <div className="sheet-head"><h2 id="sheet-title">{title}</h2><button type="button" className="icon-button" aria-label="Close" onClick={onClose}><Icon name="X" /></button></div>
      {children}
    </section>
  </div>
}

export function FormError({ message }: { message: string }) {
  return message ? <p className="form-error" role="alert">{message}</p> : null
}

/**
 * Pages a list the API returns whole (wishlist, enquiries, packages...): shows one page of rows and the same
 * "1–12 of 40 · Per page · Previous / Next" controls as the other lists. Controls appear only once there is more than one page.
 */
export function usePagedRows<T>(rows: readonly T[], label: string) {
  const [pageNumber, setPageNumber] = useState(1)
  const [pageSize, setPageSize] = useState(12)
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const page = Math.min(pageNumber, pages)
  return {
    rows: rows.slice((page - 1) * pageSize, page * pageSize),
    pager: <Pagination label={label} pageNumber={page} pageSize={pageSize} totalCount={rows.length}
      onPage={next => { setPageNumber(next); scrollTo({ top: 0 }) }} onPageSize={size => { setPageSize(size); setPageNumber(1) }} />,
  }
}
