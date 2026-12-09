import { useAcknowledgeNotification, useMyNotifications } from "@dekovino/api-client"
import { QueryState, useApi, useListPage } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { Pagination } from "@dekovino/portal-kit/Pagination"
import { Button, EmptyState, PageHeading, formatDate, openRequest } from "./ui"

/** The designer's notifications: assignments, reminders and updates, newest first. */
export function NotificationsPage({ onBack }: { onBack: () => void }) {
  const api = useApi()
  const list = useListPage()
  const query = useMyNotifications(api.myNotifications, list.page)
  const acknowledge = useAcknowledgeNotification(api.myNotifications)

  return <>
    <PageHeading eyebrow="Designer workspace" title="Notifications" text="Request assignments, reminders and updates." onBack={onBack} />
    <section className="panel">
      <QueryState query={query} label="your notifications">{page => page.items.length
        ? <><ul className="notice-list" aria-label="Notifications">{page.items.map(notice => <li key={notice.id} data-unread={!notice.acknowledgedAtUtc}>
            <LocalIcon name="Bell" size={18} />
            <div><strong>{notice.kindLabel}: {notice.subject}</strong><p>{notice.text}</p><small>{formatDate(notice.createdAtUtc)}{notice.loggedBy ? ` · from ${notice.loggedBy}` : ""}</small></div>
            <div className="notice-actions">
              {notice.relatedType === "design-request" && notice.relatedId && <Button kind="quiet" icon="ArrowRight" onClick={() => openRequest(notice.relatedId!)}>Open request</Button>}
              {!notice.acknowledgedAtUtc && <Button kind="quiet" icon="Check" disabled={acknowledge.isPending} onClick={() => acknowledge.mutate(notice.id)}>Mark as read</Button>}
            </div>
          </li>)}</ul>
          <Pagination label="notifications" pageNumber={list.pageNumber} pageSize={list.pageSize} totalCount={page.totalCount} onPage={list.setPage} onPageSize={list.setPageSize} busy={query.isPlaceholderData} /></>
        : <EmptyState icon="BellOff" title="No notifications" text="Assignments and reminders will appear here." />}</QueryState>
    </section>
  </>
}
