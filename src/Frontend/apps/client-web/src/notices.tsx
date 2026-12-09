import { useClientActions, useClientNotifications } from "@dekovino/api-client"
import { QueryState, useApi, useListPage, useNotify, useSession } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { Pagination } from "@dekovino/portal-kit/Pagination"
import { Empty, PageHead, Status, when } from "./ui"

/** The company's notifications, newest first, with acknowledge. */
export function Notices() {
  const api = useApi()
  const notify = useNotify()
  const { user } = useSession()
  const list = useListPage()
  const query = useClientNotifications(api.client, list.page)
  const { acknowledgeNotification } = useClientActions(api.client)
  const canEdit = !!user?.permissions.includes("Client.Notifications.Edit")

  return <><PageHead title="Notifications" body="Updates and requests about your company, newest first." />
    <QueryState query={query} label="your notifications">{page => page.items.length
      ? <><section className="notice-grid">{page.items.map(notice => <article className="panel notice-card" key={notice.id} tabIndex={-1} data-pending={!notice.acknowledgedAtUtc} aria-label={`${notice.kindLabel}: ${notice.subject}`}>
          <span className="record-icon"><LocalIcon name="Bell" size={21} /></span>
          <div><p className="eyebrow">{notice.kindLabel}</p><h2>{notice.subject}</h2><p>{notice.text}</p><small>{when(notice.createdAtUtc)}{notice.loggedBy ? ` · from ${notice.loggedBy}` : ""}</small></div>
          {notice.acknowledgedAtUtc ? <Status>Acknowledged</Status> : <button className="button primary" disabled={!canEdit || acknowledgeNotification.isPending} onClick={() => void acknowledgeNotification.mutateAsync(notice.id).then(() => notify.success("Notification acknowledged."), () => undefined)}>Acknowledge</button>}
        </article>)}</section>
        <Pagination label="notifications" pageNumber={list.pageNumber} pageSize={list.pageSize} totalCount={page.totalCount} onPage={list.setPage} onPageSize={list.setPageSize} busy={query.isPlaceholderData} /></>
      : <Empty icon="BellOff" title="No notifications" body="Updates about your company will appear here." />}</QueryState></>
}
