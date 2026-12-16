import { useMyDesignRequests, useMyNotifications, useOverview, type AttentionItem, type OverviewMetric } from "@dekovino/api-client"
import { QueryState, useApi, useSession } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import type { ModuleId } from "./navigation"
import { can } from "./access"
import { designStage, isOpen } from "./design-status"
import { Button, EmptyState, PageHeading, formatDate, openRequest, statusClass } from "./ui"

// Where each work-desk count leads, by its key from the API (Overview:Designer:Metrics).
const metricLinks: Record<string, { icon: string; module: ModuleId }> = {
  "my-open-design-requests": { icon: "PanelsTopLeft", module: "designs" },
  "my-designs-ready-to-return": { icon: "Send", module: "designs" },
  "orders-overdue": { icon: "BellRing", module: "orders" },
}

// The work desk names this count the way the approved design does.
const metricLabels: Record<string, string> = { "orders-overdue": "Overdue follow-ups" }

function Metric({ metric, go }: { metric: OverviewMetric; go: (id: ModuleId) => void }) {
  const { user } = useSession()
  const link = metricLinks[metric.key]
  const target = link && can(user, link.module) ? link.module : undefined
  return <button data-metric={metric.key} disabled={!target} onClick={() => target && go(target)}>
    <LocalIcon name={link?.icon ?? "LayoutDashboard"} size={21} /><span><small>{metricLabels[metric.key] ?? metric.label}</small><strong>{metric.value}</strong></span>
  </button>
}

function FollowUp({ item, go }: { item: AttentionItem; go: (id: ModuleId) => void }) {
  const { user } = useSession()
  const open = item.kind === "my-design-request" ? () => openRequest(item.id) : can(user, "orders") ? () => go("orders") : undefined
  return <button disabled={!open} onClick={open}><LocalIcon name="Clock3" size={20} /><span><strong>{item.title}</strong><small>{item.code} · {item.reason}</small></span><LocalIcon name="ChevronRight" size={18} /></button>
}

/** The designer's work desk: live counts, the priority queue and the latest notifications. */
export function WorkDesk({ go }: { go: (id: ModuleId) => void }) {
  const api = useApi()
  const overview = useOverview(api.overview, "designer")
  const requests = useMyDesignRequests(api.designerRequests, { openOnly: true, pageSize: 50 })
  const notices = useMyNotifications(api.myNotifications, { pageSize: 3 })
  const date = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(new Date())

  return <>
    <PageHeading eyebrow={date} title="Your design desk" text="Your assigned work, upcoming handoffs and follow-ups in one place." action={<Button icon="PanelsTopLeft" onClick={() => go("designs")}>Open request board</Button>} />
    <QueryState query={overview} label="your work desk">{data => {
      const followUps = data.attention
      return <>
        <section className="metric-strip" aria-label="Workspace summary">{data.metrics.map(metric => <Metric key={metric.key} metric={metric} go={go} />)}</section>
        <div className={`workdesk-grid ${followUps.length ? "has-followups" : ""}`}>
          <section className="panel assigned-work" aria-labelledby="assigned-work-title">
            <QueryState query={requests} label="your requests">{page => {
              // Ready-to-return first, then the newest.
              const queue = page.items.filter(isOpen).sort((a, b) => Number(b.isReadyToReturn) - Number(a.isReadyToReturn) || b.raisedAtUtc.localeCompare(a.raisedAtUtc)).slice(0, 5)
              return <>
                <div className="panel-head"><div><p className="eyebrow">Your priority queue</p><h2 id="assigned-work-title">Assigned requests</h2><p>Ready-to-return designs appear first.</p></div><span className="status">{page.totalCount} open</span></div>
                {queue.length ? <div className="workdesk-requests">{queue.map(request => { const stage = designStage(request); return <button key={request.id} onClick={() => openRequest(request.id)}><span className="workdesk-request-copy"><span className={statusClass(stage)}>{stage}</span><strong>{request.title}</strong><small>{request.code} · {request.customerName}</small></span><span className="workdesk-request-action">{request.isReadyToReturn ? "Review & return" : "Continue design"}<LocalIcon name="ArrowRight" size={18} /></span></button> })}</div>
                  : <EmptyState icon="CircleCheck" title="All caught up" text="New assigned requests will appear here when they arrive." />}
              </>
            }}</QueryState>
          </section>
          {followUps.length > 0 && <section className="panel workdesk-followups" aria-labelledby="followups-title"><div className="panel-head"><div><p className="eyebrow">Needs attention</p><h2 id="followups-title">Follow-ups</h2></div></div>{followUps.map(item => <FollowUp key={`${item.kind}-${item.id}`} item={item} go={go} />)}</section>}
        </div>
      </>
    }}</QueryState>
    <section className="panel workdesk-recent"><div className="panel-head"><div><p className="eyebrow">Latest updates</p><h2>Recent activity</h2></div></div>
      <QueryState query={notices} label="recent activity">{page => page.items.length
        ? <ol className="activity-list">{page.items.map(notice => <li key={notice.id}><span><LocalIcon name="Check" size={15} /></span><p>{notice.kindLabel}: {notice.subject} <small>{formatDate(notice.createdAtUtc)}</small></p></li>)}</ol>
        : <p className="workdesk-no-activity">Updates about your requests will appear here.</p>}</QueryState>
    </section>
  </>
}
