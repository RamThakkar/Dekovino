import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import type { ReactNode } from "react"

export type Section = "overview" | "dealers" | "enquiries" | "dealer-orders" | "direct-orders" | "notices"

export const sections: { id: Section; label: string; short: string; icon: string }[] = [
  { id: "overview", label: "Operations overview", short: "Overview", icon: "LayoutDashboard" },
  { id: "dealers", label: "Dealer activation", short: "Dealers", icon: "Store" },
  { id: "enquiries", label: "Customer enquiries", short: "Enquiries", icon: "MessagesSquare" },
  { id: "dealer-orders", label: "Dealer orders", short: "Dealer orders", icon: "ClipboardList" },
  { id: "direct-orders", label: "Direct orders", short: "Direct", icon: "PackageCheck" },
  { id: "notices", label: "Notifications", short: "Notifications", icon: "Bell" },
]

export function currentSection(): Section {
  const value = location.hash.replace(/^#\/?/, "").split("?")[0] as Section
  return sections.some(item => item.id === value) ? value : "overview"
}
export const recordFromHash = () => new URLSearchParams(location.hash.split("?")[1]).get("record")

/** Opens a section, optionally on one record (#enquiries?record=<id>). */
export function go(section: Section, id?: string | null) {
  if (section === "notices" && currentSection() !== "notices") sessionStorage.setItem("dk-client-notices-return", location.hash || "#overview")
  location.assign(`#${section}${id ? "?record=" + encodeURIComponent(id) : ""}`)
}

export function Status({ children, warning = false }: { children: ReactNode; warning?: boolean }) { return <span className={`status ${warning ? "warning" : ""}`}>{children}</span> }
export function Empty({ icon, title, body }: { icon: string; title: string; body: string }) { return <div className="empty"><LocalIcon name={icon} size={28} /><h3>{title}</h3><p>{body}</p></div> }
export function Boundary({ icon = "Info", children }: { icon?: string; children: ReactNode }) { return <div className="boundary"><LocalIcon name={icon} size={18} /><p>{children}</p></div> }
export function Facts({ values }: { values: [string, string][] }) { return <dl className="facts">{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> }
export function RecordList({ children }: { children: ReactNode }) { return <div className="record-list">{children}</div> }

export function PageHead({ eyebrow, title, body }: { eyebrow?: string; title: string; body: string }) {
  const back = () => {
    const previous = sessionStorage.getItem("dk-client-notices-return")
    location.hash = currentSection() === "notices" && /^#(?:overview|dealers|enquiries|dealer-orders|direct-orders)(?:\?|$)/.test(previous || "") ? previous! : "overview"
  }
  return <header className="page-heading"><div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<ModuleTitle Icon={LocalIcon} onBack={back}>{title}</ModuleTitle><p>{body}</p></div></header>
}

export function DetailShell({ onBack, title, id, children }: { onBack: () => void; title: string; id: string; children: ReactNode }) {
  return <div className="detail-shell"><header className="detail-header"><div><p className="eyebrow">{id}</p><ModuleTitle Icon={LocalIcon} onBack={onBack} label="Back to list">{title}</ModuleTitle></div></header><section className="detail-card">{children}</section></div>
}

const dateTime = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })
const dateOnly = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })

/** "17 Nov 2026, 10:14 am" in India time. */
export const when = (value: string | null | undefined, fallback = "Not yet") => value ? dateTime.format(new Date(value)) : fallback
/** A calendar date from the API ("2026-12-31"). */
export const day = (value: string | null | undefined, fallback = "Not set") => value ? dateOnly.format(new Date(`${value}T00:00:00Z`)) : fallback
export const money = (value: number | null | undefined, currency = "INR") =>
  value == null ? "Not quoted yet" : new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(value)
