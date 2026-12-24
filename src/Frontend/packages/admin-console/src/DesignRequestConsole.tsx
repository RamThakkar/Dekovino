import { useState } from "react"
import { useAdminDesign, useAdminDesigns, useDesigners, useOperationsMutation, type DesignRequest, type DesignRequestStatus } from "@dekovino/api-client"
import { QueryState, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { FeedbackTable } from "@dekovino/portal-kit/FeedbackTable"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { can } from "./permissions"
import { AccessRestricted, formatDate, Heading, InputError, ListPager, Status, useHashPlace, useRun, words, type IconType } from "./shared"
import { InfoList, Pill, SplitDetail, SplitLayout, SplitList, SplitPlaceholder } from "./split"

const statuses: DesignRequestStatus[] = ["New", "Assigned", "InProgress", "Delivered", "Cancelled"]

/**
 * Custom design requests on the API: filter by status, assign or reassign a
 * designer, cancel a request, remind the designer. The designer starts, attaches the final
 * image and returns it in their own app. Follows SuperAdmin.Designs.*.
 */
export function DesignRequestConsole({ Icon }: { Icon: IconType }) {
  const api = useApi()
  const { user } = useSession()
  const canEdit = can(user, "Designs", "Edit")
  const { run, error, setError } = useRun()
  const [status, setStatus] = useState("")
  const place = useHashPlace("designs", () => setError(""))
  const designers = useDesigners(api.people)
  const listPage = useListPage({ resetOn: [status] })
  const requests = useAdminDesigns(api.operations, {
    ...(status ? { status: status as DesignRequestStatus } : {}),
    search: listPage.search, ...listPage.page,
  })
  const request = useAdminDesign(api.operations, place.record || undefined)
  const assign = useOperationsMutation(({ id, designer }: { id: string; designer: string }) => api.operations.assignDesigner(id, designer))
  const cancel = useOperationsMutation((id: string) => api.operations.changeDesignStatus(id, "Cancelled"))
  const remind = useOperationsMutation((id: string) => api.operations.remindDesigner(id))

  if (!can(user, "Designs")) return <AccessRestricted />
  const detail = place.record ? request.data : undefined
  const active = (designers.data?.items ?? []).filter(item => item.status === "Active")
  const open = detail && detail.status !== "Delivered" && detail.status !== "Cancelled"

  return <section className="shared-catalogue feedback-console">
    <Heading Icon={Icon} eyebrow="Admin / Platform" title="Custom designs" description="Track design requests, their status and the assigned designer."
      back={() => { if (place.record) place.go(); else location.hash = "overview" }} backLabel={place.record ? "Back to list" : "Back to dashboard"} />
    {error && <p role="alert" className="catalogue-error">{error}</p>}
    <SplitLayout stacked>
      <SplitList label="Custom designs list" title="Custom designs" count={requests.data?.totalCount} noun={["design request", "design requests"]} filters={<>
        <label>Search design requests<input {...listPage.searchProps} placeholder="Search by name or ID" /></label>
        <label>Status<SelectControl Icon={Icon} value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{statuses.map(value => <option key={value} value={value}>{words(value)}</option>)}</SelectControl></label>
      </>}>
        <QueryState query={requests} label="the design requests">{page => <div className="split-table"><FeedbackTable<DesignRequest> totalCount={page.totalCount} rows={page.items} Icon={Icon} label="Custom design requests" initialSort="raised" initialDirection="desc" onOpen={row => place.go("", row.id)} columns={[
          { key: "title", label: "Request", value: row => row.title, render: row => <strong className="table-record-name">{row.title}</strong> },
          { key: "code", label: "Request ID", value: row => row.code },
          { key: "customer", label: "Customer", value: row => row.customerName },
          { key: "designer", label: "Designer", value: row => row.designer?.name ?? "", render: row => row.designer?.name || "Not assigned" },
          { key: "raised", label: "Raised on", value: row => row.raisedAtUtc, render: row => formatDate(row.raisedAtUtc) },
          { key: "status", label: "Status", value: row => row.status, render: row => <Status value={words(row.status)} /> },
        ]} />
          <ListPager list={listPage} total={page.totalCount} label="design requests" busy={requests.isPlaceholderData} /></div>}</QueryState>
      </SplitList>
      {place.record ? <QueryState query={request} label="the request">{() => detail && <SplitDetail Icon={Icon} label={`Design request ${detail.code}`} title={detail.title} subtitle={detail.code}
          status={<Pill value={words(detail.status)} />} onClose={() => place.go()}
          footer={canEdit && open ? <>
            <form className="split-action" noValidate onSubmit={event => {
              event.preventDefault()
              const chosen = String(new FormData(event.currentTarget).get("designer") ?? "")
              void run(async () => { if (!chosen) throw new InputError("Choose the designer."); return assign.mutateAsync({ id: detail.id, designer: chosen }) },
                result => `${result.code} is assigned to ${result.designer?.name || "the designer"}.`)
            }}>
              <label>{detail.designer ? "Reassign to" : "Assign to"}<SelectControl Icon={Icon} name="designer" defaultValue={detail.designer?.id ?? ""}>
                <option value="">Choose a designer</option>{active.map(item => <option key={item.id} value={item.id}>{item.name}{item.employeeId ? ` (${item.employeeId})` : ""}</option>)}
              </SelectControl></label>
              <div className="action-row"><button type="submit" className="catalogue-button" disabled={assign.isPending} aria-busy={assign.isPending}>Save designer</button></div>
            </form>
            <div className="action-stack action-stack-inline">
              {detail.designer && <button type="button" className="catalogue-button" disabled={remind.isPending} aria-busy={remind.isPending} onClick={() => void run(() => remind.mutateAsync(detail.id), () => `${detail.designer?.name || "The designer"} was reminded about ${detail.code}.`)}><Icon name="BellRing" size={18} />Log designer reminder</button>}
              <button type="button" disabled={cancel.isPending} aria-busy={cancel.isPending} onClick={() => void run(() => cancel.mutateAsync(detail.id), result => `${result.code} is cancelled.`)}><Icon name="Ban" size={18} />Cancel request</button>
            </div>
          </> : undefined}>
          <InfoList label="Design request details" rows={[
            ["Designer", detail.designer?.name || "Not assigned"], ["Customer", `${detail.customerName}${detail.customerMobile ? ` · ${detail.customerMobile}` : ""}`],
            ["Brief", detail.brief ?? "Not provided"], ["Raised on", formatDate(detail.raisedAtUtc)], ["Started", detail.startedAtUtc ? formatDate(detail.startedAtUtc) : "Not yet"],
            ["Delivered", detail.deliveredAtUtc ? formatDate(detail.deliveredAtUtc) : "Not yet"],
            ["Reference image", detail.referenceImageUrl ? <a href={detail.referenceImageUrl} target="_blank" rel="noreferrer">Open the reference</a> : "None"],
            ["Final image", detail.resultImageUrl ? <a href={detail.resultImageUrl} target="_blank" rel="noreferrer">Open the final design</a> : "Not attached yet"],
          ]} />
        </SplitDetail>}</QueryState>
        : <SplitPlaceholder Icon={Icon} />}
    </SplitLayout>
  </section>
}
