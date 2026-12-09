import { useClients, useDashboardGrants, useDashboards, useManagedUsers, usePeopleMutation, type DashboardGrant } from "@dekovino/api-client"
import { QueryState, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { FeedbackTable } from "@dekovino/portal-kit/FeedbackTable"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useState, type FormEvent } from "react"
import { can } from "./permissions"
import { AccessRestricted, ConfirmRemove, Facts, Filters, formatDate, Heading, InputError, ListPager, Status, text, today, useHashPlace, useRun, type IconType } from "./shared"

/**
 * Dashboard access on the API: which client users see which dashboard, and until when. One
 * grant per user and dashboard; change its end date to renew. Follows SuperAdmin.DashboardAccess.*.
 */
export function DashboardAccessConsole({ Icon }: { Icon: IconType }) {
  const api = useApi()
  const { user } = useSession()
  const canAdd = can(user, "DashboardAccess", "Add")
  const canEdit = can(user, "DashboardAccess", "Edit")
  const { run, error, setError } = useRun()
  const [editing, setEditing] = useState<DashboardGrant | "new" | null>(null)
  const [removing, setRemoving] = useState(false)
  const [status, setStatus] = useState("")
  const [clientId, setClientId] = useState("")
  const [formClient, setFormClient] = useState("")
  const place = useHashPlace("access", () => { setEditing(null); setRemoving(false); setError("") })
  const clients = useClients(api.partners, { pageSize: 100 })
  const dashboards = useDashboards(api.people)
  const users = useManagedUsers(api.people)
  const listPage = useListPage({ resetOn: [status, clientId] })
  const grants = useDashboardGrants(api.people, { search: listPage.search, ...listPage.page, ...(status ? { status: status as "Active" | "Expired" } : {}), ...(clientId ? { clientId } : {}) })
  const all = useDashboardGrants(api.people)
  const save = usePeopleMutation(({ form, previous }: { form: FormData; previous: DashboardGrant | null }) => {
    const input = { dashboard: text(form, "dashboard"), validTill: text(form, "validTill") }
    return previous ? api.people.updateDashboardGrant(previous.id, input) : api.people.createDashboardGrant({ ...input, userId: text(form, "userId") })
  })
  const remove = usePeopleMutation((id: string) => api.people.removeDashboardGrant(id))

  if (!can(user, "DashboardAccess")) return <AccessRestricted />
  const detail = place.record ? (all.data?.items.find(item => item.id === place.record) ?? grants.data?.items.find(item => item.id === place.record)) : undefined
  const current = editing && editing !== "new" ? editing : null
  const clientUsers = (users.data?.items ?? []).filter(item => item.clientId === formClient)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const saved = await run(async () => {
      if (!current && !text(form, "userId")) throw new InputError("Choose the client and the user.")
      if (!text(form, "dashboard") || !text(form, "validTill")) throw new InputError("Choose the dashboard and the access end date.")
      return save.mutateAsync({ form, previous: current })
    }, result => `${result.user?.name ?? "The user"} can see ${result.dashboard.label} until ${formatDate(result.validTill)}.`)
    if (saved.ok) { setEditing(null); place.go("", saved.value.id) }
  }

  return <section className="shared-catalogue feedback-console">
    <Heading Icon={Icon} eyebrow="Admin / Clients" title="Dashboard access" description="Choose the dashboards a client user can view and when access ends."
      back={() => { if (editing) setEditing(null); else if (place.record) place.go(); else location.hash = "overview" }} backLabel={place.record || editing ? "Back to dashboard access" : "Back to dashboard"}
      action={!editing && !place.record && canAdd ? <button type="button" className="catalogue-button" onClick={() => { setEditing("new"); setFormClient(""); setError("") }}><Icon name="Plus" size={18} />Grant access</button> : undefined} />
    {error && <p role="alert" className="catalogue-error">{error}</p>}
    {editing ? <form className="feedback-panel feedback-grid" key={current?.id ?? "new"} noValidate onSubmit={event => void submit(event)}>
        <h2 className="full">{current ? `Edit access for ${current.user?.name ?? current.code}` : "Grant dashboard access"}</h2>
        {current ? <label>User<input value={`${current.user?.name ?? "Unknown"} · ${current.client.name ?? ""}`} readOnly /></label> : <>
          <label>Client<SelectControl Icon={Icon} value={formClient} onChange={event => setFormClient(event.target.value)}><option value="">Choose a client</option>{clients.data?.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectControl></label>
          <label>User<SelectControl Icon={Icon} name="userId" disabled={!formClient} defaultValue="">
            <option value="">{formClient ? (clientUsers.length ? "Choose a user" : "This client has no users yet") : "Choose the client first"}</option>
            {clientUsers.map(item => <option key={item.id} value={item.id}>{item.name}{item.email ? ` (${item.email})` : ""}</option>)}
          </SelectControl></label>
        </>}
        <label>Dashboard<SelectControl Icon={Icon} name="dashboard" defaultValue={current?.dashboard.key ?? ""}><option value="">Choose a dashboard</option>{dashboards.data?.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</SelectControl></label>
        <label>Access end date<input name="validTill" type="date" min={today()} required defaultValue={current?.validTill ?? ""} /></label>
        <div className="full feedback-actions">
          <button type="submit" className="catalogue-button" disabled={save.isPending}><Icon name="Save" size={18} />{save.isPending ? "Saving…" : "Save access"}</button>
          <button type="button" onClick={() => { setEditing(null); setError("") }}>Cancel</button>
        </div>
      </form>
      : place.record ? <QueryState query={all} label="the access">{() => detail ? <article className="feedback-panel">
          <h2>{detail.dashboard.label} · {detail.user?.name ?? "Unknown user"}</h2>
          <Facts label="Dashboard access details" facts={[
            ["Grant ID", detail.code], ["Client", detail.client.name ?? "Unknown"], ["User", `${detail.user?.name ?? "Unknown"}${detail.user?.email ? ` · ${detail.user.email}` : ""}`],
            ["Dashboard", detail.dashboard.label], ["Access end date", formatDate(detail.validTill)], ["Status", <Status key="s" value={detail.status} />],
          ]} />
          {canEdit && <div className="feedback-actions">
            <button type="button" className="catalogue-button" onClick={() => { setEditing(detail); setError("") }}><Icon name="Pencil" size={18} />Edit or renew</button>
            <button type="button" onClick={() => setRemoving(true)}><Icon name="Trash2" size={18} />Remove access</button>
          </div>}
          {canEdit && removing && <ConfirmRemove name={`${detail.user?.name ?? "this user"}'s ${detail.dashboard.label} access`} busy={remove.isPending} onCancel={() => setRemoving(false)}
            onConfirm={() => void run(() => remove.mutateAsync(detail.id), () => "The access is removed.").then(result => { if (result.ok) place.go() })} />}
        </article> : <p>This access no longer exists.</p>}</QueryState>
      : <>
          <Filters label="Dashboard access filters">
            <label>Search access<input {...listPage.searchProps} placeholder="Grant ID, user name or email" /></label>
            <label>Status<SelectControl Icon={Icon} value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option><option>Active</option><option>Expired</option></SelectControl></label>
            <label>Client<SelectControl Icon={Icon} value={clientId} onChange={event => setClientId(event.target.value)}><option value="">All clients</option>{clients.data?.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectControl></label>
          </Filters>
          <QueryState query={grants} label="the dashboard access">{page => <><FeedbackTable<DashboardGrant> totalCount={page.totalCount} rows={page.items} Icon={Icon} label="Dashboard access" initialSort="validTill" onOpen={row => place.go("", row.id)} columns={[
            { key: "user", label: "User", value: row => row.user?.name ?? "", render: row => <strong className="table-record-name">{row.user?.name ?? "Unknown"}</strong> },
            { key: "client", label: "Client", value: row => row.client.name ?? "" },
            { key: "dashboard", label: "Dashboard", value: row => row.dashboard.label },
            { key: "validTill", label: "Access end date", value: row => row.validTill, render: row => formatDate(row.validTill) },
            { key: "status", label: "Status", value: row => row.status, render: row => <Status value={row.status} /> },
          ]} />
            <ListPager list={listPage} total={page.totalCount} label="grants" busy={grants.isPlaceholderData} /></>}</QueryState>
        </>}
  </section>
}
