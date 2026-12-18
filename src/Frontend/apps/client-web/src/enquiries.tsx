import { useClientActions, useClientEnquiries, useClientEnquiry, type EnquiryStatus } from "@dekovino/api-client"
import { QueryState, fieldError, useApi, useListPage, useNotify, useSession, useTransient } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { Pagination } from "@dekovino/portal-kit/Pagination"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useState, type FormEvent } from "react"
import { Boundary, DetailShell, Empty, Facts, PageHead, RecordList, Status, go, when } from "./ui"

const statusLabels: Record<EnquiryStatus, string> = { AwaitingClient: "New", InReview: "In review", Answered: "Answered", Closed: "Closed" }
// The API requires answers of Engagement:MinAnswerLength characters (20); checked here for a quick answer.
const MIN_ANSWER = 20

function EnquiryDetail({ id }: { id: string }) {
  const api = useApi()
  const notify = useNotify()
  const { user } = useSession()
  const query = useClientEnquiry(api.client, id)
  const { replyEnquiry, reviewEnquiry, closeEnquiry } = useClientActions(api.client)
  const [error, setError] = useTransient("", 10000)
  const canEdit = !!user?.permissions.includes("Client.Enquiries.Edit")

  return <QueryState query={query} label="the enquiry">{enquiry => {
    async function reply(event: FormEvent<HTMLFormElement>) {
      event.preventDefault()
      const element = event.currentTarget
      const answer = String(new FormData(element).get("answer") || "").trim()
      if (answer.length < MIN_ANSWER) { setError(`Write at least ${MIN_ANSWER} characters so the customer has useful context.`); return }
      setError("")
      try {
        await replyEnquiry.mutateAsync({ id: enquiry.id, answer })
        notify.success(`${enquiry.code} answered. The customer can see your reply.`)
        const box = element.elements.namedItem("answer")
        if (box instanceof HTMLTextAreaElement) box.value = ""
      } catch (caught) { setError(fieldError(caught, "answer") ?? "") }
    }
    const closed = enquiry.status === "Closed"
    return <DetailShell onBack={() => go("enquiries")} title={enquiry.productName ?? enquiry.subject} id={enquiry.code}>
      <div className="detail-title"><div><p className="eyebrow">{enquiry.subject}</p><h2>Customer question</h2></div><Status warning={enquiry.status === "AwaitingClient" || enquiry.status === "InReview"}>{statusLabels[enquiry.status]}</Status></div>
      <div className="question"><LocalIcon name="MessageCircleQuestion" size={20} /><blockquote>{enquiry.question}</blockquote></div>
      <Facts values={[["Customer", enquiry.customerName], ["Mobile", enquiry.customerMobile ?? "Not shared"], ["Received", when(enquiry.raisedAtUtc)], ["Product", enquiry.productName ?? "Not linked"], ["Enquiry", enquiry.code], ["Answered", when(enquiry.answeredAtUtc)]]} />
      {enquiry.answer && <div className="saved-answer"><strong>Your answer</strong><p>{enquiry.answer}</p></div>}
      {canEdit && enquiry.status === "AwaitingClient" && <div className="action-row"><div><strong>Looking into this?</strong><p>Mark it In review so your team knows it has been picked up.</p></div><button className="button quiet" disabled={reviewEnquiry.isPending} aria-busy={reviewEnquiry.isPending} onClick={() => void reviewEnquiry.mutateAsync(enquiry.id).then(() => notify.success(`${enquiry.code} is now In review.`))}>Mark in review</button></div>}
      {!closed && canEdit && <form className="response-form" noValidate onSubmit={event => void reply(event)}>
        <div><label htmlFor="answer">{enquiry.answer ? "Update the answer" : "Answer"}</label><textarea id="answer" name="answer" rows={5} maxLength={4000} placeholder="Give a specific product answer and any next step." required /></div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-footer"><p>Saving marks the enquiry Answered.</p><button className="button primary" type="submit" disabled={replyEnquiry.isPending} aria-busy={replyEnquiry.isPending}>Save answer<LocalIcon name="Send" size={17} /></button></div>
      </form>}
      {!closed && canEdit && enquiry.status === "Answered" && <div className="action-row"><div><strong>Finished with this enquiry?</strong><p>Closing it removes it from the open list.</p></div><button className="button quiet" disabled={closeEnquiry.isPending} aria-busy={closeEnquiry.isPending} onClick={() => void closeEnquiry.mutateAsync(enquiry.id).then(() => notify.success(`${enquiry.code} closed.`), () => undefined)}><LocalIcon name="CircleCheck" size={17} />Close enquiry</button></div>}
      {closed && <Boundary icon="BadgeCheck">This enquiry is closed.</Boundary>}
    </DetailShell>
  }}</QueryState>
}

/** Customer questions about the company's products: filter, answer, close. */
export function Enquiries({ selected }: { selected: string | null }) {
  const api = useApi()
  const [status, setStatus] = useState<EnquiryStatus | "all">("all")
  const list = useListPage({ resetOn: [status] })
  const query = useClientEnquiries(api.client, { ...(status === "all" ? {} : { status }), ...list.page })
  if (selected) return <EnquiryDetail id={selected} />

  return <><PageHead eyebrow="Assigned conversations" title="Customer enquiries" body="Answer product questions routed to your company." />
    <div className="enquiry-filters"><label>Filter by Status<SelectControl Icon={LocalIcon} aria-label="Filter by Status" value={status} onChange={event => setStatus(event.target.value as EnquiryStatus | "all")}><option value="all">All statuses</option>{(Object.keys(statusLabels) as EnquiryStatus[]).map(key => <option key={key} value={key}>{statusLabels[key]}</option>)}</SelectControl></label></div>
    <section className="panel list-panel"><QueryState query={query} label="your enquiries">{page => page.items.length
      ? <><RecordList>{page.items.map(enquiry => <button className="record-row" key={enquiry.id} onClick={() => go("enquiries", enquiry.id)}><span className="record-icon"><LocalIcon name="MessageSquareText" size={20} /></span><span className="record-copy"><strong>{enquiry.code} · {enquiry.productName ?? enquiry.subject}</strong><small>{enquiry.customerName} · {when(enquiry.raisedAtUtc)}</small><em>{enquiry.question}</em></span><span className="record-meta"><Status warning={enquiry.status === "AwaitingClient"}>{statusLabels[enquiry.status]}</Status><LocalIcon name="ChevronRight" size={18} /></span></button>)}</RecordList>
        <Pagination label="enquiries" pageNumber={list.pageNumber} pageSize={list.pageSize} totalCount={page.totalCount} onPage={list.setPage} onPageSize={list.setPageSize} busy={query.isPlaceholderData} /></>
      : <Empty icon="MessageSquareOff" title="No enquiries" body="Questions about your brands will appear here." />}</QueryState></section></>
}
