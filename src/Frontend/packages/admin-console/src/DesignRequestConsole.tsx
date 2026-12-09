import { useAdminDesign, useAdminDesigns, useDesigners, useOperationsMutation, type DesignRequest, type DesignRequestStatus } from "@dekovino/api-client"
import { QueryState, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { FeedbackTable } from "@dekovino/portal-kit/FeedbackTable"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useState } from "react"
import { can } from "./permissions"
import { AccessRestricted, Facts, Filters, formatDate, Heading, InputError, ListPager, Status, useHashPlace, useRun, words, type IconType } from "./shared"

const statuses: DesignRequestStatus[] = ["New", "Assigned", "InProgress", "Delivered", "Cancelled"]

/**
 * Custom design requests on the API: filter by status and designer, assign or reassign a
 * designer, cancel a request, remind the designer. The designer starts, attaches the final
 * image and returns it in their own app. Follows SuperAdmin.Designs.*.
 */
export function DesignRequestConsole({ Icon }: { Icon: IconType }) {
  const api = useApi()
  const { user } = useSession()
  const canEdit = can(user, "Designs", "Edit")
  const { run, error, setError } = useRun()
  const [status, setStatus] = useState("")
  const [designerId, setDesignerId] = useState("")
  const place = useHashPlace("designs", () => setError(""))
  const designers = useDesigners(api.people)
  const listPage = useListPage({ resetOn: [status, designerId] })
  const requests = useAdminDesigns(api.operations, {
    ...(status ? { status: status as DesignRequestStatus } : {}), ...(designerId === "none" ? { unassigned: true } : designerId ? { designerId } : {}),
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
      back={() => { if (place.record) place.go(); else location.hash = "overview" }} backLabel={place.record ? "Back to requests" : "Back to dashboard"} />
    {error && <p role="alert" className="catalogue-error">{error}</p>}
    {place.record ? <QueryState query={request} label="the request">{() => detail && <article className="feedback-panel">
        <h2>{detail.code} · {detail.title}</h2>
        <Facts label="Design request details" facts={[
          ["Status", <Status key="s" value={words(detail.status)} />], ["Designer", detail.designer?.name || "Not assigned"],
          ["Customer", `${detail.customerName}${detail.customerMobile ? ` · ${detail.customerMobile}` : ""}`], ["Brief", detail.brief ?? "Not provided"],
          ["Raised", formatDate(detail.raisedAtUtc)], ["Started", detail.startedAtUtc ? formatDate(detail.startedAtUtc) : "Not yet"],
          ["Delivered", detail.deliveredAtUtc ? formatDate(detail.deliveredAtUtc) : "Not yet"],
          ["Reference image", detail.referenceImageUrl ? <a key="r" href={detail.referenceImageUrl} target="_blank" rel="noreferrer">Open the reference</a> : "None"],
          ["Final image", detail.resultImageUrl ? <a key="f" href={detail.resultImageUrl} target="_blank" rel="noreferrer">Open the final design</a> : "Not attached yet"],
        ]} />
        {canEdit && open && <div className="feedback-grid">
          <form className="feedback-confirm" noValidate onSubmit={event => {
            event.preventDefault()
            const chosen = String(new FormData(event.currentTarget).get("designer") ?? "")
            void run(async () => { if (!chosen) throw new InputError("Choose the designer."); return assign.mutateAsync({ id: detail.id, designer: chosen }) },
              result => `${result.code} is assigned to ${result.designer?.name || "the designer"}.`)
          }}>
            <label>{detail.designer ? "Reassign to" : "Assign to"}<SelectControl Icon={Icon} name="designer" defaultValue={detail.designer?.id ?? ""}>
              <option value="">Choose a designer</option>{active.map(item => <option key={item.id} value={item.id}>{item.name}{item.employeeId ? ` (${item.employeeId})` : ""}</option>)}
            </SelectControl></label>
            <button type="submit" className="catalogue-button" disabled={assign.isPending}>Save designer</button>
          </form>
          <div className="feedback-actions">
            {detail.designer && <button type="button" disabled={remind.isPending} onClick={() => void run(() => remind.mutateAsync(detail.id), () => `${detail.designer?.name || "The designer"} was reminded about ${detail.code}.`)}><Icon name="BellRing" size={18} />Remind designer</button>}
            <button type="button" disabled={cancel.isPending} onClick={() => void run(() => cancel.mutateAsync(detail.id), result => `${result.code} is cancelled.`)}><Icon name="Ban" size={18} />Cancel request</button>
          </div>
        </div>}
      </article>}</QueryState>
      : <>
          <Filters label="Design request filters">
            <label>Search requests<input {...listPage.searchProps} placeholder="Request, title or customer" /></label>
            <label>Status<SelectControl Icon={Icon} value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{statuses.map(value => <option key={value} value={value}>{words(value)}</option>)}</SelectControl></label>
            <label>Designer<SelectControl Icon={Icon} value={designerId} onChange={event => setDesignerId(event.target.value)}><option value="">All designers</option><option value="none">Not assigned</option>{designers.data?.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectControl></label>
          </Filters>
          <QueryState query={requests} label="the design requests">{page => <><FeedbackTable<DesignRequest> totalCount={page.totalCount} rows={page.items} Icon={Icon} label="Design requests" initialSort="raised" initialDirection="desc" onOpen={row => place.go("", row.id)} columns={[
            { key: "title", label: "Request", value: row => row.title, render: row => <strong className="table-record-name">{row.title}</strong> },
            { key: "code", label: "Request ID", value: row => row.code },
            { key: "customer", label: "Customer", value: row => row.customerName },
            { key: "designer", label: "Designer", value: row => row.designer?.name ?? "", render: row => row.designer?.name || "Not assigned" },
            { key: "status", label: "Status", value: row => row.status, render: row => <Status value={words(row.status)} /> },
            { key: "raised", label: "Raised on", value: row => row.raisedAtUtc, render: row => formatDate(row.raisedAtUtc) },
          ]} />
            <ListPager list={listPage} total={page.totalCount} label="design requests" busy={requests.isPlaceholderData} /></>}</QueryState>
        </>}
  </section>
}
