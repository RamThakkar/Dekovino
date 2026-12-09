import { useAdminEnquiries, useAdminEnquiry, useClients, useOperationsMutation, type Enquiry, type EnquiryStatus } from "@dekovino/api-client"
import { QueryState, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { FeedbackTable } from "@dekovino/portal-kit/FeedbackTable"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useState } from "react"
import { can } from "./permissions"
import { AccessRestricted, Facts, Filters, formatDate, Heading, InputError, ListPager, Status, useHashPlace, useRun, words, type IconType } from "./shared"

const statuses: EnquiryStatus[] = ["AwaitingClient", "Answered", "Closed"]

/**
 * Customer enquiries on the API: which client must answer, filtered by status and client; the
 * question and answer; the platform can answer or close an enquiry too. Follows
 * SuperAdmin.Enquiries.*.
 */
export function EnquiryConsole({ Icon, area = "Admin" }: { Icon: IconType; area?: "Admin" | "Designer" }) {
  const api = useApi()
  const { user } = useSession()
  const canEdit = can(user, "Enquiries", "Edit")
  const { run, error, setError } = useRun()
  const [status, setStatus] = useState("")
  const [clientId, setClientId] = useState("")
  const place = useHashPlace("enquiries", () => setError(""))
  const clients = useClients(api.partners, { pageSize: 100 })
  const listPage = useListPage({ resetOn: [status, clientId] })
  const enquiries = useAdminEnquiries(api.operations, { ...(status ? { status: status as EnquiryStatus } : {}), ...(clientId ? { clientId } : {}), search: listPage.search, ...listPage.page })
  const enquiry = useAdminEnquiry(api.operations, place.record || undefined)
  const reply = useOperationsMutation(({ id, answer }: { id: string; answer: string }) => api.operations.replyEnquiry(id, answer))
  const close = useOperationsMutation((id: string) => api.operations.closeEnquiry(id))

  if (!can(user, "Enquiries")) return <AccessRestricted />
  const detail = place.record ? enquiry.data : undefined

  return <section className="shared-catalogue feedback-console">
    <Heading Icon={Icon} eyebrow={`${area} / Clients`} title="Enquiries" description="Customer questions and the client responsible for each reply."
      back={() => { if (place.record) place.go(); else location.hash = "overview" }} backLabel={place.record ? "Back to enquiries" : "Back to dashboard"} />
    {error && <p role="alert" className="catalogue-error">{error}</p>}
    {place.record ? <QueryState query={enquiry} label="the enquiry">{() => detail && <article className="feedback-panel">
        <h2>{detail.code} · {detail.subject}</h2>
        <Facts label="Enquiry details" facts={[
          ["Status", <Status key="s" value={words(detail.status)} />], ["Client", detail.client.name ?? "Unknown"],
          ["Customer", `${detail.customerName}${detail.customerMobile ? ` · ${detail.customerMobile}` : ""}`], ["Product", detail.productName ?? "Not linked"],
          ["Raised", formatDate(detail.raisedAtUtc)], ["Question", detail.question],
          ["Answer", detail.answer ?? "Not answered yet"], ["Answered", detail.answeredAtUtc ? formatDate(detail.answeredAtUtc) : "Not yet"],
        ]} />
        {canEdit && detail.status !== "Closed" && <form className="feedback-grid" noValidate onSubmit={event => {
          event.preventDefault()
          const answer = String(new FormData(event.currentTarget).get("answer") ?? "").trim()
          void run(async () => { if (!answer) throw new InputError("Write the answer first."); return reply.mutateAsync({ id: detail.id, answer }) }, result => `The answer to ${result.code} is saved.`)
        }}>
          <label className="full">Answer for the customer<textarea name="answer" rows={3} maxLength={2000} defaultValue={detail.answer ?? ""} /></label>
          <div className="full feedback-actions">
            <button type="submit" className="catalogue-button" disabled={reply.isPending}><Icon name="Send" size={18} />Save answer</button>
            <button type="button" disabled={close.isPending} onClick={() => void run(() => close.mutateAsync(detail.id), result => `${result.code} is closed.`)}>Close enquiry</button>
          </div>
        </form>}
      </article>}</QueryState>
      : <>
          <Filters label="Enquiry filters">
            <label>Search enquiries<input {...listPage.searchProps} placeholder="Enquiry, subject or customer" /></label>
            <label>Status<SelectControl Icon={Icon} value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{statuses.map(value => <option key={value} value={value}>{words(value)}</option>)}</SelectControl></label>
            <label>Client<SelectControl Icon={Icon} value={clientId} onChange={event => setClientId(event.target.value)}><option value="">All clients</option>{clients.data?.items.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}</SelectControl></label>
          </Filters>
          <QueryState query={enquiries} label="the enquiries">{page => <><FeedbackTable<Enquiry> totalCount={page.totalCount} rows={page.items} Icon={Icon} label="Enquiries" initialSort="raised" initialDirection="desc" onOpen={row => place.go("", row.id)} columns={[
            { key: "subject", label: "Subject", value: row => row.subject, render: row => <strong className="table-record-name">{row.subject}</strong> },
            { key: "code", label: "Enquiry ID", value: row => row.code },
            { key: "client", label: "Client", value: row => row.client.name ?? "" },
            { key: "customer", label: "Customer", value: row => row.customerName },
            { key: "status", label: "Status", value: row => row.status, render: row => <Status value={words(row.status)} /> },
            { key: "raised", label: "Raised", value: row => row.raisedAtUtc, render: row => formatDate(row.raisedAtUtc) },
          ]} />
            <ListPager list={listPage} total={page.totalCount} label="enquiries" busy={enquiries.isPlaceholderData} /></>}</QueryState>
        </>}
  </section>
}
