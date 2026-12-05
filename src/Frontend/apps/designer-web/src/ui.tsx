import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import type { ReactNode } from "react"

export function Button({ icon, children, kind = "primary", ...props }: { icon?: string; kind?: "primary" | "quiet" | "danger"; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...props} className={`button button-${kind} ${props.className || ""}`}>{icon && <LocalIcon name={icon} size={18} />}{children}</button>
}

export function PageHeading({ eyebrow, title, text, action, onBack, backLabel }: { eyebrow: string; title: string; text: string; action?: ReactNode; onBack?: () => void; backLabel?: string }) {
  const atDesk = (location.hash.replace(/^#\/?/, "").split("?")[0] || "overview") === "overview"
  return <header className="page-heading"><div><p className="eyebrow">{eyebrow}</p><ModuleTitle Icon={LocalIcon} onBack={onBack || (atDesk ? undefined : () => { location.hash = "overview" })} label={backLabel || (onBack ? "Back to previous page" : "Back to work desk")}>{title}</ModuleTitle><p>{text}</p></div>{action}</header>
}

export function EmptyState({ icon, title, text }: { icon: string; title: string; text: string }) {
  return <div className="empty"><LocalIcon name={icon} size={26} /><h3>{title}</h3><p>{text}</p></div>
}

export function statusClass(status: string) {
  if (/overdue|expired|review|open/i.test(status)) return "status attention"
  if (/active|published|completed|granted/i.test(status)) return "status success"
  return "status"
}

const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })

/** "14 Nov 2026" in India time, or the fallback when there is no date. */
export function formatDate(value: string | null | undefined, fallback = ""): string {
  return value ? dateFormat.format(new Date(value)) : fallback
}

/** Opens a design request on the request board. */
export function openRequest(id: string) {
  location.assign("#designs?request=" + encodeURIComponent(id))
}
