import { useAdminNotices, useLogRequest, useNoticeDeliveries, useRequestKinds, type Delivery, type RecipientKind } from "@dekovino/api-client"
import { QueryState, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useState, type FormEvent } from "react"
import { can } from "./permissions"
import { AccessRestricted, Facts, Heading, InputError, ListPager, optional, Status, text, useClearOnChange, useHashPlace, useRun, type IconType } from "./shared"
import { Pill } from "./split"

const recipients: RecipientKind[] = ["Admin", "Client", "Dealer", "Designer", "Customer"]
const channelLabels: Record<Delivery["channel"], string> = { Email: "Email", Sms: "SMS", WhatsApp: "WhatsApp", Push: "App notification" }
const when = (value: string) => new Date(value).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })

/**
 * Notifications on the API: every notice the platform sent (order alerts, reminders,
 * requests), filtered by recipient and kind, with each email, SMS, WhatsApp and app
 * delivery and its result; and logging a request, which notifies the recipient.
 * Follows SuperAdmin.Notifications.*.
 */
export function NotificationConsole({ Icon }: { Icon: IconType }) {
  const api = useApi()
  const { user } = useSession()
  const canAdd = can(user, "Notifications", "Add")
  const { run, error, setError } = useRun()
  const [adding, setAdding] = useState(false)
  useClearOnChange(setError, adding)
  const [recipient, setRecipient] = useState("")
  const [kind, setKind] = useState("")
  const place = useHashPlace("notifications", () => { setAdding(false); setError("") })
  const kinds = useRequestKinds(api.notifications)
  const listPage = useListPage({ resetOn: [recipient, kind] })
  const notices = useAdminNotices(api.notifications, { ...(recipient ? { recipient: recipient as RecipientKind } : {}), ...(kind ? { kind } : {}), search: listPage.search, ...listPage.page })
  const all = useAdminNotices(api.notifications)
  const deliveries = useNoticeDeliveries(api.notifications, place.record || undefined)
  const log = useLogRequest(api.notifications)

  if (!can(user, "Notifications")) return <AccessRestricted />
  const detail = place.record ? (all.data?.items.find(item => item.id === place.record) ?? notices.data?.items.find(item => item.id === place.record)) : undefined

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const saved = await run(async () => {
      if (!text(form, "kind") || !text(form, "subject")) throw new InputError("Choose the kind of request and what it is about.")
      return log.mutateAsync({
        kind: text(form, "kind"), subject: text(form, "subject"), recipientName: optional(text(form, "recipientName")), note: optional(text(form, "note")),
        relatedType: null, relatedId: null, clientId: null,
      })
    }, notice => `${notice.kindLabel} logged for ${notice.recipientName ?? notice.recipient}.`)
    if (saved.ok) { setAdding(false); place.go("", saved.value.id) }
  }

  return <section className="shared-catalogue feedback-console">
    <Heading Icon={Icon} eyebrow="Admin workspace" title="Notifications" description="Review order alerts and follow-up requests recorded in this workspace."
      back={() => { if (adding) { setAdding(false); setError("") } else if (place.record) place.go(); else location.hash = "overview" }} backLabel={adding || place.record ? "Back to notifications" : "Back to dashboard"}
      action={!adding && !place.record && canAdd ? <button type="button" className="catalogue-button" onClick={() => { setAdding(true); setError("") }}><Icon name="Plus" size={18} />Log a request</button> : undefined} />
    {error && <p role="alert" className="catalogue-error">{error}</p>}
    {adding ? <form className="feedback-panel feedback-grid" noValidate onSubmit={event => void submit(event)}>
        <h2 className="full">Log a request</h2>
        <label>Kind of request<SelectControl Icon={Icon} name="kind" required defaultValue=""><option value="">Choose the kind</option>
          {kinds.data?.map(item => <option key={item.key} value={item.key}>{item.label} (to {item.recipient.toLowerCase()})</option>)}</SelectControl></label>
        <label>About<input name="subject" maxLength={200} required placeholder="Order ORD-0001, client Alpha Laminates, ..." /></label>
        <label>Recipient name (optional)<input name="recipientName" maxLength={200} /></label>
        <label className="full">Note (optional)<textarea name="note" rows={2} maxLength={500} /></label>
        <p className="full">The recipient gets it in their app, and by email, SMS or WhatsApp where those are set up.</p>
        <div className="full feedback-actions">
          <button type="submit" className="catalogue-button" disabled={log.isPending} aria-busy={log.isPending}><Icon name="Send" size={18} />{log.isPending ? "Sending…" : "Log and notify"}</button>
          <button type="button" onClick={() => { setAdding(false); setError("") }}>Cancel</button>
        </div>
      </form>
      : place.record ? <QueryState query={all} label="the notification">{() => detail ? <article className="feedback-panel">
          <h2>{detail.kindLabel}</h2>
          <Facts label="Notification details" facts={[
            ["Message", detail.text], ["To", `${detail.recipientName ?? "—"} (${detail.recipient})`], ["About", detail.subject],
            ["Logged by", detail.loggedBy ?? "The platform"], ["Sent", when(detail.createdAtUtc)],
            ["Read", detail.acknowledgedAtUtc ? when(detail.acknowledgedAtUtc) : "Not yet"],
          ]} />
          <h3>Deliveries</h3>
          <QueryState query={deliveries} label="the deliveries">{items => items.length
            ? <table className="feedback-table delivery-table" aria-label="Deliveries"><thead><tr><th scope="col">Channel</th><th scope="col">To</th><th scope="col">Result</th><th scope="col">Attempts</th><th scope="col">Details</th></tr></thead>
                <tbody>{items.map(item => <tr key={item.id}>
                  <td>{channelLabels[item.channel]}</td><td>{item.address}</td><td><Status value={item.state} /></td><td>{item.attempts}</td>
                  <td>{item.state === "Failed" ? item.lastError ?? "Failed" : item.state === "Sent" ? `${item.provider ?? ""}${item.completedAtUtc ? ` · ${when(item.completedAtUtc)}` : ""}` : `Next try ${when(item.nextAttemptAtUtc)}`}</td>
                </tr>)}</tbody></table>
            : <p>Shown in the app only (no email, SMS or WhatsApp for this kind, or no contact details).</p>}</QueryState>
        </article> : <p>This notification no longer exists.</p>}</QueryState>
      : <section className="split-card" aria-label="Notifications">
          <header className="split-card-header"><h2>Recent activity</h2>
            <p>{notices.data ? `${notices.data.totalCount} ${notices.data.totalCount === 1 ? "item" : "items"} recorded` : "Loading…"}</p></header>
          <div className="split-filters notice-filters" role="group" aria-label="Notification filters">
            <label>Search notifications<input {...listPage.searchProps} placeholder="Text or subject" /></label>
            <label>Recipient<SelectControl Icon={Icon} value={recipient} onChange={event => setRecipient(event.target.value)}><option value="">Everyone</option>{recipients.map(item => <option key={item}>{item}</option>)}</SelectControl></label>
            <label>Kind<SelectControl Icon={Icon} value={kind} onChange={event => setKind(event.target.value)}><option value="">All kinds</option>{kinds.data?.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</SelectControl></label>
          </div>
          <QueryState query={notices} label="the notifications">{page => <>
            {page.items.length ? <ul className="notice-list">{page.items.map(row => <li key={row.id}><button type="button" onClick={() => place.go("", row.id)}>
              <span className="notice-mark"><Icon name="Bell" size={17} /></span>
              <span className="notice-copy"><strong>{row.text}</strong><small>For: {row.recipientName ? `${row.recipientName} (${row.recipient})` : row.recipient} · {row.kindLabel} · {when(row.createdAtUtc)}</small></span>
              {row.deliveryState !== "None" && <span className="notice-delivery" data-state={row.deliveryState} title="How its email, SMS, WhatsApp or app messages went">{row.deliveryState === "Waiting" ? "Waiting to send" : row.deliveryState}</span>}
              <Pill value={row.acknowledgedAtUtc ? "Read" : "Unread"} />
              <Icon name="ChevronRight" size={18} />
            </button></li>)}</ul> : <p className="split-empty">No notifications match these filters.</p>}
            <ListPager list={listPage} total={page.totalCount} label="notifications" busy={notices.isPlaceholderData} />
          </>}</QueryState>
        </section>}
  </section>
}
