import { useDeliveryList, useDeliverySummary, useRetryDelivery, useSystemHealth, type ChannelCounts, type DeliveryItem } from "@dekovino/api-client"
import { QueryState, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useState } from "react"
import { can } from "./permissions"
import { AccessRestricted, Heading, ListPager, Status, useRun, type IconType } from "./shared"

const channelLabels: Record<DeliveryItem["channel"], string> = { Email: "Email", Sms: "SMS", WhatsApp: "WhatsApp", Push: "App notification" }
const when = (value: string) => new Date(value).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
const friendly = (name: string) => name.replace(/[-_.]/g, " ").replace(/\b(db|ctx|context)\b/gi, "database").replace(/^./, letter => letter.toUpperCase())
const tone: Record<string, string> = { Healthy: "All good", Degraded: "Slow or partly down", Unhealthy: "Not working" }

function Totals({ rows, label }: { rows: ChannelCounts[]; label: string }) {
  return <table className="system-counts" aria-label={label}>
    <thead><tr><th scope="col">Channel</th><th scope="col">Sent</th><th scope="col">Waiting</th><th scope="col">Failed</th></tr></thead>
    <tbody>{rows.map(row => <tr key={row.channel}><td>{channelLabels[row.channel]}</td><td>{row.sent}</td><td>{row.pending}</td><td data-failed={row.failed > 0 || undefined}>{row.failed}</td></tr>)}</tbody>
  </table>
}

/**
 * System health: the status board (the platform's health checks), whether emails, SMS, WhatsApp and
 * app messages actually went out (counts, overdue, failed list with Retry). Read-only except Retry.
 * Follows SuperAdmin.Notifications.View (and Edit for Retry).
 */
export function SystemHealthConsole({ Icon }: { Icon: IconType }) {
  const api = useApi()
  const { user } = useSession()
  const canRetry = can(user, "Notifications", "Edit")
  const { run } = useRun()
  const [show, setShow] = useState<"Failed" | "Overdue" | "All">("Failed")
  const [channel, setChannel] = useState("")
  const listPage = useListPage({ pageSize: 10, resetOn: [show, channel] })
  const health = useSystemHealth(api.notifications)
  const summary = useDeliverySummary(api.notifications)
  const list = useDeliveryList(api.notifications, {
    ...(show === "Failed" ? { state: "Failed" as const } : {}), ...(show === "Overdue" ? { overdueOnly: true } : {}),
    ...(channel ? { channel: channel as DeliveryItem["channel"] } : {}), ...listPage.page,
  })
  const retry = useRetryDelivery(api.notifications)

  if (!can(user, "Notifications")) return <AccessRestricted />
  return <section className="shared-catalogue feedback-console system-health">
    <Heading Icon={Icon} eyebrow="Admin workspace" title="System health" description="See whether the platform is working and whether emails, SMS, WhatsApp and app messages really went out."
      back={() => { location.hash = "overview" }} backLabel="Back to dashboard"
      action={<button type="button" className="catalogue-button" onClick={() => { void health.refetch(); void summary.refetch(); void list.refetch() }}><Icon name="RefreshCw" size={18} />Check now</button>} />

    <section className="feedback-panel" aria-label="Status board">
      <h2>Status board</h2>
      <QueryState query={health} label="the status board">{board => <>
        <p className="system-overall" data-status={board.status} role="status">{board.status === "Healthy" ? "Everything is working." : `${tone[board.status]}: check the red or amber items below.`} <small>Checked {when(board.checkedAtUtc)}; refreshes every 30 seconds.</small></p>
        <ul className="system-tiles">{board.checks.map(check => <li key={check.name} className="system-tile" data-status={check.status}>
          <span className="system-dot" aria-hidden="true" /><strong>{friendly(check.name)}</strong><small>{tone[check.status]} · {check.durationMs} ms</small></li>)}</ul>
      </>}</QueryState>
    </section>

    <section className="feedback-panel" aria-label="Message delivery">
      <h2>Did the messages go out?</h2>
      <QueryState query={summary} label="the delivery counts">{data => <>
        {data.overdue > 0
          ? <p className="system-overall" data-status="Unhealthy" role="alert">{data.overdue} {data.overdue === 1 ? "message is" : "messages are"} overdue{data.oldestOverdueSinceUtc ? ` (the oldest since ${when(data.oldestOverdueSinceUtc)})` : ""}. The background worker may be stopped, or sending may be switched off.</p>
          : <p className="system-overall" data-status="Healthy" role="status">Nothing is overdue. Messages are being picked up on time.</p>}
        <div className="system-columns"><div><h3>Last 24 hours</h3><Totals rows={data.last24Hours} label="Last 24 hours" /></div>
          <div><h3>Last 7 days</h3><Totals rows={data.last7Days} label="Last 7 days" /></div></div>
      </>}</QueryState>
    </section>

    <section className="split-card" aria-label="Messages">
      <header className="split-card-header"><h2>Messages</h2><p>{list.data ? `${list.data.totalCount} ${list.data.totalCount === 1 ? "message" : "messages"}` : "Loading…"}</p></header>
      <div className="split-filters notice-filters" role="group" aria-label="Message filters">
        <label>Show<SelectControl Icon={Icon} value={show} onChange={event => setShow(event.target.value as typeof show)}><option value="Failed">Failed (gave up)</option><option value="Overdue">Overdue (waiting too long)</option><option value="All">All messages</option></SelectControl></label>
        <label>Channel<SelectControl Icon={Icon} value={channel} onChange={event => setChannel(event.target.value)}><option value="">All channels</option>{Object.entries(channelLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</SelectControl></label>
      </div>
      <QueryState query={list} label="the messages">{page => <>
        {page.items.length ? <table className="feedback-table delivery-table" aria-label="Messages"><thead><tr><th scope="col">Channel</th><th scope="col">To</th><th scope="col">Result</th><th scope="col">Tries</th><th scope="col">Created</th><th scope="col">Details</th>{canRetry && <th scope="col"><span className="sr-only">Action</span></th>}</tr></thead>
          <tbody>{page.items.map(item => <tr key={item.id}>
            <td>{channelLabels[item.channel]}</td><td>{item.address}</td><td><Status value={item.state} /></td><td>{item.attempts}</td><td>{when(item.createdAtUtc)}</td>
            <td>{item.state === "Failed" ? item.lastError ?? "Failed" : item.state === "Pending" ? `Next try ${when(item.nextAttemptAtUtc)}` : item.completedAtUtc ? `Sent ${when(item.completedAtUtc)}` : "Sent"}</td>
            {canRetry && <td>{item.state === "Failed" && <button type="button" className="catalogue-button" disabled={retry.isPending} aria-label={`Retry ${channelLabels[item.channel]} to ${item.address}`}
              onClick={() => void run(() => retry.mutateAsync(item.id), () => "Queued again. The worker will send it shortly.")}>Retry</button>}</td>}
          </tr>)}</tbody></table>
          : <p className="split-empty">{show === "Failed" ? "No failed messages. Nothing needs your attention." : show === "Overdue" ? "No overdue messages." : "No messages yet."}</p>}
        <ListPager list={listPage} total={page.totalCount} label="messages" busy={list.isPlaceholderData} />
      </>}</QueryState>
    </section>
  </section>
}
