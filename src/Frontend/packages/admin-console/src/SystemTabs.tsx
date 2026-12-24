import {
  useClientErrors, useOverview, useSecurityEvents, useSendTestEmail, useSystemActivity, useSystemAlerts, useSystemJobs, useSystemSetup, type SystemEvent,
} from "@dekovino/api-client"
import { QueryState, useApi, useListPage } from "@dekovino/app-shell"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useState } from "react"
import { ListPager, Status, useRun, type IconType } from "./shared"

export const when = (value: string) => new Date(value).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
const ago = (value: string) => {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60000))
  return minutes < 1 ? "just now" : minutes < 60 ? `${minutes} min ago` : minutes < 1440 ? `${Math.round(minutes / 60)} h ago` : `${Math.round(minutes / 1440)} days ago`
}

/** "Needs attention": the business counts the Overview already has (orders waiting, enquiries, design requests), as tiles with a link. */
export function AttentionTiles() {
  const api = useApi()
  const overview = useOverview(api.overview)
  return <QueryState query={overview} label="the work that needs attention">{data => data.metrics.length
    ? <ul className="system-tiles">{data.metrics.map(metric => <li key={metric.key} className="system-tile" data-status={metric.value > 0 ? "Degraded" : "Healthy"}>
        <span className="system-dot" aria-hidden="true" /><strong>{metric.label}</strong><small>{metric.value}</small></li>)}</ul>
    : <p className="split-empty">Nothing to show.</p>}</QueryState>
}

function Events({ rows, empty }: { rows: SystemEvent[]; empty: string }) {
  return rows.length ? <table className="feedback-table" aria-label="Events"><thead><tr><th scope="col">When</th><th scope="col">What happened</th><th scope="col">Level</th></tr></thead>
    <tbody>{rows.map(row => <tr key={row.id}><td>{when(row.occurredAtUtc)}</td><td>{row.message}</td><td><Status value={row.severity === "Error" || row.severity === "Critical" ? "Failed" : "Pending"} /></td></tr>)}</tbody></table>
    : <p className="split-empty">{empty}</p>
}

export function RecentAlerts() {
  const api = useApi()
  const alerts = useSystemAlerts(api.notifications, { pageSize: 5 })
  return <QueryState query={alerts} label="the alerts">{page => <Events rows={page.items} empty="No alerts have been raised." />}</QueryState>
}

export function SecurityTab() {
  const api = useApi()
  const listPage = useListPage({ pageSize: 10 })
  const events = useSecurityEvents(api.notifications, listPage.page)
  return <section className="feedback-panel" aria-label="Security events">
    <h2>Security events</h2>
    <p className="muted">Failed sign-ins, accounts locked after too many tries, and a sign-in token used twice (a sign someone copied it). Kept for 30 days. No emails, passwords or tokens are saved here.</p>
    <QueryState query={events} label="the security events">{page => <><Events rows={page.items} empty="No security events in the last 30 days." />
      <ListPager list={listPage} total={page.totalCount} label="security events" busy={events.isPlaceholderData} /></>}</QueryState>
  </section>
}

export function ErrorsTab() {
  const api = useApi()
  const listPage = useListPage({ pageSize: 10 })
  const events = useClientErrors(api.notifications, listPage.page)
  return <section className="feedback-panel" aria-label="Browser errors">
    <h2>Browser errors</h2>
    <p className="muted">Problems the storefront and the portals reported from people's browsers (a screen that failed to load, a request that broke). Kept for 30 days.</p>
    <QueryState query={events} label="the browser errors">{page => <><Events rows={page.items} empty="No browser errors reported. 🎉" />
      <ListPager list={listPage} total={page.totalCount} label="errors" busy={events.isPlaceholderData} /></>}</QueryState>
  </section>
}

export function JobsTab() {
  const api = useApi()
  const jobs = useSystemJobs(api.notifications)
  return <section className="feedback-panel" aria-label="Background jobs">
    <h2>Background worker and jobs</h2>
    <QueryState query={jobs} label="the jobs">{data => !data.available
      ? <p className="system-overall" data-status="Degraded" role="status">{data.problem ?? "The job information is not available."}</p>
      : <>
        {data.lastWorkerHeartbeatUtc && Date.now() - new Date(data.lastWorkerHeartbeatUtc).getTime() < 3 * 60000
          ? <p className="system-overall" data-status="Healthy" role="status">The worker is running (last heartbeat {ago(data.lastWorkerHeartbeatUtc)}).</p>
          : <p className="system-overall" data-status="Unhealthy" role="alert">The worker is not responding{data.lastWorkerHeartbeatUtc ? ` (last heartbeat ${ago(data.lastWorkerHeartbeatUtc)})` : ""}. Emails and scheduled jobs will wait until it is back.</p>}
        <ul className="system-tiles">
          {([["Running now", data.processing], ["Waiting to run", data.enqueued], ["Scheduled", data.scheduled], ["Finished OK", data.succeeded], ["Failed", data.failed]] as const).map(([label, value]) =>
            <li key={label} className="system-tile" data-status={label === "Failed" && value > 0 ? "Unhealthy" : "Healthy"}><span className="system-dot" aria-hidden="true" /><strong>{label}</strong><small>{value}</small></li>)}
        </ul>
        <h3>Latest failed jobs</h3>
        {data.recentFailures.length ? <table className="feedback-table" aria-label="Failed jobs"><thead><tr><th scope="col">When</th><th scope="col">Job</th><th scope="col">Why</th></tr></thead>
          <tbody>{data.recentFailures.map(job => <tr key={job.id}><td>{when(job.createdAtUtc)}</td><td>{job.job}</td><td>{job.reason ?? "No reason saved."}</td></tr>)}</tbody></table>
          : <p className="split-empty">No failed jobs.</p>}
      </>}</QueryState>
  </section>
}

export function ActivityTab({ Icon }: { Icon: IconType }) {
  const api = useApi()
  const [action, setAction] = useState("")
  const [user, setUser] = useState("")
  const listPage = useListPage({ pageSize: 15, resetOn: [action, user] })
  const activity = useSystemActivity(api.notifications, {
    ...(listPage.search ? { entity: listPage.search } : {}), ...(action ? { action: action as "Created" | "Updated" | "Deleted" } : {}), ...(user.trim() ? { user: user.trim() } : {}), ...listPage.page,
  })
  return <section className="split-card" aria-label="Activity log">
    <header className="split-card-header"><h2>Activity log</h2><p>{activity.data ? `${activity.data.totalCount} changes recorded` : "Loading…"} · who changed what, and when</p></header>
    <div className="split-filters notice-filters" role="group" aria-label="Activity filters">
      <label>What was changed<input {...listPage.searchProps} placeholder="Client, Product, Order…" /></label>
      <label>Kind of change<SelectControl Icon={Icon} value={action} onChange={event => setAction(event.target.value)}><option value="">All</option><option value="Created">Created</option><option value="Updated">Updated</option><option value="Deleted">Deleted</option></SelectControl></label>
      <label>Changed by<input value={user} onChange={event => setUser(event.target.value)} placeholder="Email, mobile number or name" /></label>
    </div>
    <QueryState query={activity} label="the activity log">{page => <>
      {page.items.length ? <table className="feedback-table" aria-label="Activity"><thead><tr><th scope="col">When</th><th scope="col">Change</th><th scope="col">What</th><th scope="col">Fields</th><th scope="col">By</th></tr></thead>
        <tbody>{page.items.map(item => <tr key={item.id}><td>{when(item.occurredAtUtc)}</td><td>{item.action}</td><td>{item.entity}{item.entityLabel ? ` · ${item.entityLabel}` : item.entityId ? ` · ${item.entityId.slice(0, 8)}` : ""}</td>
          <td>{item.changed.length ? item.changed.join(", ") : "—"}</td><td title={item.userId}>{item.userId === "system" ? "The platform" : item.userName || item.userContact ? <><strong>{item.userName ?? item.userContact}</strong>{item.userName && item.userContact && <small className="table-sub"> {item.userContact}</small>}{item.userRole && <small className="table-sub"> {item.userRole}</small>}</> : item.userId.slice(0, 8)}</td></tr>)}</tbody></table>
        : <p className="split-empty">No changes match these filters.</p>}
      <ListPager list={listPage} total={page.totalCount} label="changes" busy={activity.isPlaceholderData} />
    </>}</QueryState>
  </section>
}

const stateWord: Record<string, string> = { Ok: "On", Info: "Note", Warning: "Check", Problem: "Fix" }

export function SetupTab({ canTest }: { canTest: boolean }) {
  const api = useApi()
  const setup = useSystemSetup(api.notifications)
  const test = useSendTestEmail(api.notifications)
  const { run } = useRun()
  return <section className="feedback-panel" aria-label="Setup checklist">
    <h2>Setup checklist</h2>
    <p className="muted">What is switched on and what is not. Passwords and keys are never shown here, only whether they are set.</p>
    <QueryState query={setup} label="the checklist">{items => <>{[...new Set(items.map(item => item.group))].map(group => <div key={group}>
      <h3>{group}</h3>
      <ul className="system-checklist">{items.filter(item => item.group === group).map(item => <li key={item.name} data-state={item.state}>
        <span className="system-badge" data-state={item.state}>{stateWord[item.state]}</span><strong>{item.name}</strong><small>{item.detail}</small></li>)}</ul></div>)}</>}</QueryState>
    {canTest && <div className="system-test">
      <h3>Send a test email</h3>
      <p>Sends one email to the admin contact address through the normal path (queue, worker, mail account). Then look at the Messages tab to see whether it was sent.</p>
      <button type="button" className="catalogue-button" disabled={test.isPending} aria-busy={test.isPending}
        onClick={() => void run(() => test.mutateAsync(), result => result.message)}>{test.isPending ? "Sending…" : "Send test email"}</button>
    </div>}
  </section>
}
