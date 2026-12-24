import { catalogueKeys, useClients, type Brand } from "@dekovino/api-client"
import { useQueries } from "@tanstack/react-query"
import { QueryState, formError, useApi, useListPage, useNotify, type ListPage, useTransient } from "@dekovino/app-shell"
export { useClearOnChange } from "@dekovino/app-shell"
import { Pagination } from "@dekovino/portal-kit/Pagination"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import "@dekovino/portal-kit/catalogue-console.css"
import "@dekovino/portal-kit/feedback.css"
import "@dekovino/portal-kit/record-toolbar.css"
import { useEffect, useId, useState, type ComponentType, type CSSProperties, type ReactNode } from "react"
import "./admin-console.css"
import "./required-fields"

/** The icon component the apps pass in (LocalIcon). */
export type IconType = ComponentType<{ name: string; size?: number }>

export const today = () => new Date().toLocaleDateString("en-CA")
/** The date `days` from today, as yyyy-mm-dd. */
export const addDays = (days: number) => { const date = new Date(); date.setDate(date.getDate() + days); return date.toLocaleDateString("en-CA") }
/** An end date must be after today; a new record starts 10 days out. */
export const tomorrow = () => addDays(1)
export const defaultEndDate = () => addDays(10)
/** The earliest end date a form accepts: tomorrow, or the record's saved date when that is already earlier (so editing something else still saves). */
export const endDateMin = (saved?: string | null) => (saved && saved < tomorrow() ? saved : tomorrow())

/** A date typed in a CSV, as yyyy-mm-dd. Excel often rewrites 2030-12-31 as 31-12-2030 or 31/12/2030, so those are read as day-month-year too. */
export function csvDate(value: string, row: number, column: string): string | null {
  const raw = value.trim()
  if (!raw) return null
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw)
  const dmy = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(raw)
  const [year, month, day] = iso ? [iso[1], iso[2], iso[3]] : dmy ? [dmy[3], dmy[2], dmy[1]] : []
  const date = year ? new Date(Number(year), Number(month) - 1, Number(day)) : null
  if (!year || !date || date.getMonth() !== Number(month) - 1 || date.getDate() !== Number(day)) {
    throw new InputError(`Row ${row}: ${column} "${raw}" is not a date. Write it as 2030-12-31 or 31-12-2030.`)
  }
  return `${year}-${String(Number(month)).padStart(2, "0")}-${String(Number(day)).padStart(2, "0")}`
}
export const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim()
export const optional = (value: string) => value || null
export const list = (value: string, separators: RegExp) => value.split(separators).map(item => item.trim()).filter(Boolean)
export const hashParams = () => new URLSearchParams(location.hash.split("?")[1])
export const formatDate = (value: string) => new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
export const formatSize = (bytes: number) => bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`

/** A problem the screen found itself (a bad CSV, a missing file), shown to the user as is. */
export class InputError extends Error {}

/** "Product Oak created." / "Product Oak updated." / "Product Oak deleted.": the same wording on every screen. */
export const savedText = (noun: string, name: string, updated: boolean) => `${noun} ${name} ${updated ? "updated" : "created"}.`
export const deletedText = (noun: string, name: string) => `${noun} ${name} deleted.`

export type RunResult<T> = { ok: true; value: T } | { ok: false }

/**
 * Runs a change: a success notice when it works, the API's message inline (`error`) when it
 * doesn't. Every screen's saves and actions go through it.
 */
export function useRun() {
  const notify = useNotify()
  const [error, setError] = useTransient("", 10000)
  async function run<T>(work: () => Promise<T>, done: (result: T) => string): Promise<RunResult<T>> {
    setError("")
    try {
      const value = await work()
      notify.success(done(value))
      return { ok: true, value }
    } catch (caught) {
      setError(caught instanceof InputError ? caught.message : formError(caught))
      return { ok: false }
    }
  }
  return { run, error, setError }
}

/**
 * The screen's place, kept in the URL hash (`#<section>?client=…&record=…`) so back, reload
 * and links work. `go` adds a history entry; hash changes from outside re-read it.
 */
export function useHashPlace(section: string, onChange?: () => void) {
  const read = () => { const params = hashParams(); return { client: params.get("client") ?? "", record: params.get("record") ?? "" } }
  const [place, setPlace] = useState(read)
  useEffect(() => {
    const sync = () => { setPlace(read()); onChange?.() }
    addEventListener("hashchange", sync)
    addEventListener("popstate", sync)
    return () => { removeEventListener("hashchange", sync); removeEventListener("popstate", sync) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  function go(client = "", record = "") {
    const params = new URLSearchParams()
    if (client) params.set("client", client)
    if (record) params.set("record", record)
    history.pushState(null, "", `#${section}${params.size ? `?${params}` : ""}`)
    setPlace({ client, record })
    onChange?.()
  }
  return { ...place, go }
}

export function AccessRestricted() {
  return <section className="shared-catalogue feedback-console"><h1>Access restricted</h1><p>This module is not granted to your account.</p></section>
}

/** Pick a client first (products, dealers and e-catalogues belong to one client). */
export function ClientDirectory({ Icon, onOpen, detail }: { Icon: IconType; onOpen: (id: string) => void; detail?: (client: { dealerCount: number }) => string }) {
  const api = useApi()
  const listPage = useListPage()
  const clients = useClients(api.partners, { search: listPage.search, ...listPage.page })
  return <>
    <label className="partner-directory-search">Search clients<input {...listPage.searchProps} placeholder="Client name, Client ID or email" /></label>
    <QueryState query={clients} label="the clients">{page => page.items.length
      ? <>
          <div className="catalogue-directory" aria-label="Choose client">{page.items.map(client => <button type="button" key={client.id} onClick={() => onOpen(client.id)}>
            <Icon name="Building2" size={24} /><span><strong>{client.name}</strong><small>{client.code}{detail ? ` · ${detail(client)}` : ""}</small></span><Icon name="ChevronRight" size={18} />
          </button>)}</div>
          <ListPager list={listPage} total={page.totalCount} label="clients" busy={clients.isPlaceholderData} />
        </>
      : <p>No matching clients.</p>}</QueryState>
  </>
}

/** The paging controls under a console's list, wired to its `useListPage` state. */
export function ListPager({ list, total, label, busy }: { list: ListPage; total: number; label: string; busy?: boolean }) {
  const always = false // shown only when there are more records than the smallest page size
  return <Pagination always={always} label={label} pageNumber={list.pageNumber} pageSize={list.pageSize} totalCount={total}
    onPage={list.setPage} onPageSize={list.setPageSize} busy={busy} />
}

/** "Remove X?" with Confirm and Cancel. */
export function ConfirmRemove({ name, note, busy, onConfirm, onCancel }: { name: string; note?: ReactNode; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  return <div className="feedback-confirm" role="group" aria-label="Confirm removal">
    <p>Remove {name}? {note}</p>
    <button type="button" disabled={busy} aria-busy={busy} onClick={onConfirm}>Confirm removal</button>
    <button type="button" onClick={onCancel}>Cancel</button>
  </div>
}

/** Label/value pairs for a record's detail panel. */
export function Facts({ label, facts }: { label: string; facts: [string, ReactNode][] }) {
  return <dl className="feedback-facts" aria-label={label}>{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
}

/** The filter bar above a list. */
export function Filters({ label, children }: { label: string; children: ReactNode }) {
  return <section className="record-toolbar" aria-label={label}><div className="record-toolbar-main catalogue-filters">{children}</div></section>
}

/** A status badge in a table or detail panel. */
export function Status({ value }: { value: string }) {
  return <span className="table-status" data-status={value}>{value}</span>
}

/** Splits "InProgress" into "In progress" for display. */
export const words = (value: string) => value.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/ (\w)/g, (_, letter: string) => ` ${letter.toLowerCase()}`)

export const money = (value: number | null, currency = "INR") =>
  value === null ? "Quote pending" : value.toLocaleString("en-IN", { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: 2 })

/** The screen heading: eyebrow, title with a back button, description and an optional action. */
export function Heading({ Icon, eyebrow, title, description, back, backLabel, action }: {
  Icon: IconType; eyebrow: string; title: string; description: string; back: () => void; backLabel: string; action?: ReactNode
}) {
  return <header className="catalogue-heading">
    <div>
      <p className="eyebrow">{eyebrow}</p>
      <ModuleTitle Icon={Icon} onBack={back} label={backLabel}>{title}</ModuleTitle>
      <p>{description}</p>
    </div>
    {action}
  </header>
}

/**
 * Each listed client's brands (one request per client on the page, shared with the brand
 * screens' cache): the Brand(s) column and the brand counts. Undefined while loading.
 */
export function useClientBrands(clientIds: readonly string[]): Map<string, { items: Brand[]; total: number } | undefined> {
  const api = useApi()
  const results = useQueries({
    queries: clientIds.map(id => ({
      queryKey: catalogueKeys.brands(id, "", {}),
      queryFn: () => api.catalogue.brands(id, { pageSize: 100 }),
      staleTime: 60_000,
    })),
  })
  return new Map(clientIds.map((id, i) => {
    const data = results[i]?.data
    return [id, data ? { items: data.items, total: data.totalCount } : undefined]
  }))
}

/** "Nordic Living · Brand ID: BRD-007; Arbor Studio · Brand ID: BRD-008", as in the design. */
export const brandSummary = (brands: { items: Brand[] } | undefined) =>
  brands === undefined ? "…" : brands.items.map(b => `${b.name} · Brand ID: ${b.code}`).join("; ") || "No brands assigned"

/**
 * Brands in a table cell: the first two as small chips and "+N more" for the rest. Hovering or
 * focusing "+N more" opens the full list with each Brand ID.
 */
export function BrandChips({ brands, loading = false, noun = "brands", empty = "No brands assigned" }: { brands: readonly { id: string; name: string; code?: string }[] | undefined; loading?: boolean; noun?: string; empty?: string }) {
  const [pos, setPos] = useState<CSSProperties>({})
  const [open, setOpen] = useState(false)
  const id = useId()
  // Only one "+N more" list may be open: opening one closes every other (they also close on leave, blur, Escape).
  useEffect(() => {
    const other = (event: Event) => { if ((event as CustomEvent<string>).detail !== id) setOpen(false) }
    window.addEventListener("brand-more-open", other)
    return () => window.removeEventListener("brand-more-open", other)
  }, [id])
  if (!brands) return <span className="table-missing">{loading ? "…" : empty}</span>
  if (!brands.length) return <span className="table-missing">{empty}</span>
  const shown = brands.slice(0, 2)
  const rest = brands.slice(2)
  // The table scrolls sideways, which would clip an absolute popover: place it on screen instead.
  const place = (event: { currentTarget: HTMLElement }) => {
    const box = event.currentTarget.getBoundingClientRect()
    const below = window.innerHeight - box.bottom > 280
    window.dispatchEvent(new CustomEvent("brand-more-open", { detail: id }))
    setOpen(true)
    setPos({ left: Math.min(box.left, window.innerWidth - 250), ...(below ? { top: box.bottom + 4 } : { bottom: window.innerHeight - box.top + 4 }) })
  }
  return <div className="brand-chips">
    {shown.map(brand => <span key={brand.id} className="brand-chip" title={brand.code ? `Brand ID: ${brand.code}` : brand.name}>{brand.name}</span>)}
    {rest.length > 0 && <span className={open ? "brand-more is-open" : "brand-more"} onMouseEnter={place} onFocus={place} onMouseLeave={() => setOpen(false)}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false) }}
      onKeyDown={event => { if (event.key === "Escape") setOpen(false) }}>
      <button type="button" className="brand-chip brand-chip-more" aria-label={`Show all ${brands.length} ${noun}`} onClick={event => event.stopPropagation()}>+{rest.length} more</button>
      <ul className="brand-popover" style={pos} aria-label={`All ${noun}`}>{brands.map(brand => <li key={brand.id}>{brand.name}{brand.code && <small>{brand.code}</small>}</li>)}</ul>
    </span>}
  </div>
}
