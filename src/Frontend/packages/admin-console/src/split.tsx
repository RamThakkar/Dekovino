import { useSkin } from "./skin"
import type { ReactNode } from "react"
import type { IconType } from "./shared"

/**
 * The approved admin layout for work queues: a list card (title, count, search and status
 * filters, one row per record) with the selected record in a detail card beside it. Below
 * 1180px the detail card sits under the list.
 */
export function SplitLayout({ children, stacked = false }: { children: ReactNode; stacked?: boolean }) {
  return <div className="split-grid" data-stacked={stacked || undefined}>{children}</div>
}

/** The list card: title, "N records · Select a row to view details", filters, then the rows. */
export function SplitList({ label, title, count, noun, filters, children }: {
  label: string; title: string; count: number | undefined; noun: [string, string]; filters?: ReactNode; children: ReactNode
}) {
  const skin = useSkin()
  return <section className="split-card" aria-label={label}>
    <header className="split-card-header">
      <h2>{title}</h2>
      <p>{count === undefined ? "" : `${count} ${count === 1 ? noun[0] : noun[1]} · `}Select a row to view details</p>
    </header>
    {filters && <div className="split-filters" role="group" aria-label={`${label} filters`}>{filters}{skin === "designer" && count !== undefined && <span className="split-count">{count} {count === 1 ? "record" : "records"}</span>}</div>}
    {children}
  </section>
}

export type SplitRow = { id: string; title: string; summary: string; status: ReactNode }

/** One button per record: name, a one-line summary, the status and a chevron. */
export function RecordRows({ Icon, rows, selected, onOpen, empty, rowIcon }: { Icon: IconType; rows: SplitRow[]; selected: string; onOpen: (id: string) => void; empty: string; /** An icon tile before each row, in the Designer look only. */ rowIcon?: string }) {
  const skin = useSkin()
  if (!rows.length) return <p className="split-empty">{empty}</p>
  return <ul className="split-list">{rows.map(row => <li key={row.id}>
    <button type="button" className="split-row" data-selected={selected === row.id} aria-current={selected === row.id ? "true" : undefined} onClick={() => onOpen(row.id)}>
      {skin === "designer" && rowIcon && <span className="split-row-icon"><Icon name={rowIcon} size={18} /></span>}
      <span className="split-row-main"><strong>{row.title}</strong><small>{row.summary}</small></span>
      <span className="split-row-status">{row.status}</span>
      <Icon name="ChevronRight" size={18} />
    </button>
  </li>)}</ul>
}

/** The selected record: title, its ID, a close button, the body and the actions in the footer. */
export function SplitDetail({ Icon, label, title, subtitle, status, onClose, footer, children }: {
  Icon: IconType; label: string; title: string; subtitle: string; status?: ReactNode; onClose: () => void; footer?: ReactNode; children: ReactNode
}) {
  return <section className="split-card split-detail" aria-label={label}>
    <header className="split-card-header split-detail-header">
      <div><h2>{title}</h2><p>{subtitle}</p></div>
      <button type="button" className="split-close" aria-label="Close detail" onClick={onClose}><Icon name="X" size={18} /></button>
    </header>
    <div className="split-detail-body">
      {status}
      {status && <hr />}
      {children}
    </div>
    {footer && <footer className="split-detail-footer">{footer}</footer>}
  </section>
}

/** Label and value rows inside a detail card. */
export function InfoList({ label, rows }: { label: string; rows: [string, ReactNode][] }) {
  return <dl className="split-info-list" aria-label={label}>{rows.map(([name, value]) =>
    <div key={name} className="split-info-row"><dt>{name}</dt><dd>{value || "—"}</dd></div>)}</dl>
}

/** The detail card before a row is chosen. */
export function SplitPlaceholder({ Icon }: { Icon: IconType }) {
  if (useSkin() === "designer") return <section className="split-card split-detail split-placeholder" aria-label="Details">
    <div className="split-placeholder-body"><span className="split-placeholder-icon"><Icon name="PanelRight" size={20} /></span><strong>Select a record</strong><small>Choose a record on the left to inspect its context and available actions.</small></div>
  </section>
  return <section className="split-card split-detail split-placeholder" aria-label="Details">
    <header className="split-card-header"><h2>Details</h2><p>Choose a row to review its information and actions.</p></header>
    <div className="split-placeholder-body"><span className="split-placeholder-icon"><Icon name="MousePointerClick" size={18} /></span><strong>Select a row</strong><small>Its details will appear here.</small></div>
  </section>
}

/** The outlined status pill the approved list rows use. */
export function Pill({ value, tone }: { value: string; tone?: "danger" }) {
  return <span className="split-pill" data-tone={tone}>{value}</span>
}
