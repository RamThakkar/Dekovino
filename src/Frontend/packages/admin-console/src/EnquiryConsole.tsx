import { useState } from "react"
import { useAdminEnquiries, useAdminEnquiry, useOperationsMutation, type EnquiryStatus } from "@dekovino/api-client"
import { QueryState, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { can } from "./permissions"
import { AccessRestricted, formatDate, Heading, InputError, ListPager, useHashPlace, useRun, words, type IconType } from "./shared"
import { InfoList, Pill, RecordRows, SplitDetail, SplitLayout, SplitList, SplitPlaceholder } from "./split"

const statuses: EnquiryStatus[] = ["AwaitingClient", "InReview", "Answered", "Closed"]
const statusLabel = (status: EnquiryStatus) => (status === "AwaitingClient" ? "Awaiting Client" : words(status))

/**
 * Customer enquiries on the API, laid out like the approved design: the list beside the
 * selected enquiry, which client must answer, the question and answer; the platform can answer
 * or close an enquiry too. Follows SuperAdmin.Enquiries.*.
 */
export function EnquiryConsole({ Icon, area = "Admin" }: { Icon: IconType; area?: "Admin" | "Designer" }) {
  const api = useApi()
  const { user } = useSession()
  const canEdit = can(user, "Enquiries", "Edit")
  const { run, error, setError } = useRun()
  const [status, setStatus] = useState("")
  const place = useHashPlace("enquiries", () => setError(""))
  const listPage = useListPage({ resetOn: [status] })
  const enquiries = useAdminEnquiries(api.operations, { ...(status ? { status: status as EnquiryStatus } : {}), search: listPage.search, ...listPage.page })
  const enquiry = useAdminEnquiry(api.operations, place.record || undefined)
  const reply = useOperationsMutation(({ id, answer }: { id: string; answer: string }) => api.operations.replyEnquiry(id, answer))
  const close = useOperationsMutation((id: string) => api.operations.closeEnquiry(id))

  if (!can(user, "Enquiries")) return <AccessRestricted />
  const detail = place.record ? enquiry.data : undefined

  return <section className="shared-catalogue feedback-console">
    <Heading Icon={Icon} eyebrow={`${area} / Clients`} title="Enquiries" description="See customer questions and which client is responsible for each reply."
      back={() => { if (place.record) place.go(); else location.hash = "overview" }} backLabel={place.record ? "Back to list" : "Back to dashboard"} />
    {error && <p role="alert" className="catalogue-error">{error}</p>}
    <SplitLayout>
      <SplitList label="Enquiries" title="Enquiries" count={enquiries.data?.totalCount} noun={["enquiry", "enquiries"]} filters={<>
        <label>Search enquiries<input {...listPage.searchProps} placeholder="Search by name or ID" /></label>
        <label>Status<SelectControl Icon={Icon} value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{statuses.map(value => <option key={value} value={value}>{statusLabel(value)}</option>)}</SelectControl></label>
      </>}>
        <QueryState query={enquiries} label="the enquiries">{page => <>
          <RecordRows Icon={Icon} rowIcon="MessagesSquare" selected={place.record} onOpen={id => place.go("", id)} empty="No enquiries match these filters." rows={page.items.map(row => ({
            id: row.id, title: row.subject, summary: [row.code, row.client.name, row.customerName, formatDate(row.raisedAtUtc)].filter(Boolean).join(" · "),
            status: <Pill value={statusLabel(row.status)} />,
          }))} />
          <ListPager list={listPage} total={page.totalCount} label="enquiries" busy={enquiries.isPlaceholderData} />
        </>}</QueryState>
      </SplitList>

      {place.record ? <QueryState query={enquiry} label="the enquiry">{() => detail && <SplitDetail Icon={Icon} label={`Enquiry ${detail.code}`} title={detail.subject} subtitle={detail.code}
          status={<Pill value={statusLabel(detail.status)} />} onClose={() => place.go()}
          footer={canEdit && detail.status !== "Closed" ? <form className="split-action" noValidate onSubmit={event => {
            event.preventDefault()
            const box = event.currentTarget.elements.namedItem("answer") as HTMLTextAreaElement
            const answer = box.value.trim()
            void run(async () => { if (!answer) throw new InputError("Write the answer first."); return reply.mutateAsync({ id: detail.id, answer }) }, result => `The answer to ${result.code} is saved.`)
              .then(result => { if (result.ok) box.value = "" })
          }}>
            <label>Answer for the customer<textarea name="answer" rows={3} maxLength={2000} /></label>
            <div className="action-row">
              <button type="submit" className="catalogue-button" disabled={reply.isPending} aria-busy={reply.isPending}><Icon name="Send" size={18} />Save answer</button>
              <button type="button" disabled={close.isPending} aria-busy={close.isPending} onClick={() => void run(() => close.mutateAsync(detail.id), result => `${result.code} is closed.`)}>Close enquiry</button>
            </div>
          </form> : <p className="split-note">The client replies to this enquiry and updates its status.</p>}>
          <InfoList label="Enquiry details" rows={[
            ["Client", detail.client.name ?? "Unknown"], ["Customer", `${detail.customerName}${detail.customerMobile ? ` · ${detail.customerMobile}` : ""}`],
            ["Product", detail.productName ?? "Not linked"], ["Raised on", formatDate(detail.raisedAtUtc)], ["Question", detail.question],
            ["Answer", detail.answer ?? "Not answered yet"], ["Answered", detail.answeredAtUtc ? formatDate(detail.answeredAtUtc) : "Not yet"],
          ]} />
        </SplitDetail>}</QueryState>
        : <SplitPlaceholder Icon={Icon} />}
    </SplitLayout>
  </section>
}
