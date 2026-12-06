import { useClients } from "@dekovino/api-client"
import { QueryState, formError, useApi, useNotify } from "@dekovino/app-shell"
import { useEffect, useState, type ComponentType, type ReactNode } from "react"

/** The icon component the apps pass in (LocalIcon). */
export type IconType = ComponentType<{ name: string; size?: number }>

export const today = () => new Date().toLocaleDateString("en-CA")
export const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim()
export const optional = (value: string) => value || null
export const list = (value: string, separators: RegExp) => value.split(separators).map(item => item.trim()).filter(Boolean)
export const hashParams = () => new URLSearchParams(location.hash.split("?")[1])
export const formatDate = (value: string) => new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
export const formatSize = (bytes: number) => bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`

/** A problem the screen found itself (a bad CSV, a missing file), shown to the user as is. */
export class InputError extends Error {}

export type RunResult<T> = { ok: true; value: T } | { ok: false }

/**
 * Runs a change: a success notice when it works, the API's message inline (`error`) when it
 * doesn't. Every screen's saves and actions go through it.
 */
export function useRun() {
  const notify = useNotify()
  const [error, setError] = useState("")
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
  const [query, setQuery] = useState("")
  const clients = useClients(api.partners, { ...(query.trim() ? { search: query.trim() } : {}), pageSize: 100 })
  return <>
    <label className="partner-directory-search">Search clients<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Client name, Client ID or email" /></label>
    <QueryState query={clients} label="the clients">{page => page.items.length
      ? <div className="catalogue-directory" aria-label="Choose client">{page.items.map(client => <button type="button" key={client.id} onClick={() => onOpen(client.id)}>
          <Icon name="Building2" size={24} /><span><strong>{client.name}</strong><small>{client.code}{detail ? ` · ${detail(client)}` : ""}</small></span><Icon name="ChevronRight" size={18} />
        </button>)}</div>
      : <p>No matching clients.</p>}</QueryState>
  </>
}

/** "Remove X?" with Confirm and Cancel. */
export function ConfirmRemove({ name, note, busy, onConfirm, onCancel }: { name: string; note?: ReactNode; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  return <div className="feedback-confirm" role="group" aria-label="Confirm removal">
    <p>Remove {name}? {note}</p>
    <button type="button" disabled={busy} onClick={onConfirm}>Confirm removal</button>
    <button type="button" onClick={onCancel}>Cancel</button>
  </div>
}

/** Label/value pairs for a record's detail panel. */
export function Facts({ label, facts }: { label: string; facts: [string, ReactNode][] }) {
  return <dl className="feedback-facts" aria-label={label}>{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
}
