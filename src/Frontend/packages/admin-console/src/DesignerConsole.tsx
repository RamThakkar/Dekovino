import { useDesigners, usePeopleMutation, useWorkAreas, type Designer, type DesignerInput } from "@dekovino/api-client"
import { QueryState, isEmail, isPhone, passwordProblem, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { FeedbackTable } from "@dekovino/portal-kit/FeedbackTable"
import { PasswordInput } from "@dekovino/portal-kit/PasswordInput"
import { useState, type FormEvent } from "react"
import { can } from "./permissions"
import { AccessRestricted, ConfirmRemove, Facts, Filters, Heading, InputError, ListPager, optional, Status, text, useHashPlace, useRun, type IconType } from "./shared"

/**
 * Designer access on the API: add designers, choose their work areas (each grants the admin
 * screens a designer may use), revoke or restore access, remove. Follows SuperAdmin.Designers.*.
 */
export function DesignerConsole({ Icon }: { Icon: IconType }) {
  const api = useApi()
  const { user } = useSession()
  const canAdd = can(user, "Designers", "Add")
  const canEdit = can(user, "Designers", "Edit")
  const { run, error, setError } = useRun()
  const [editing, setEditing] = useState<Designer | "new" | null>(null)
  const [removing, setRemoving] = useState(false)
  const place = useHashPlace("designers", () => { setEditing(null); setRemoving(false); setError("") })
  const areas = useWorkAreas(api.people)
  const listPage = useListPage({ resetOn: [] })
  const designers = useDesigners(api.people, { search: listPage.search, ...listPage.page })
  const all = useDesigners(api.people)
  const save = usePeopleMutation(({ input, previous }: { input: DesignerInput; previous: Designer | null }) =>
    previous ? api.people.updateDesigner(previous.id, input) : api.people.createDesigner(input))
  const access = usePeopleMutation(({ id, revoke }: { id: string; revoke: boolean }) => (revoke ? api.people.revokeDesigner(id) : api.people.restoreDesigner(id)))
  const remove = usePeopleMutation((id: string) => api.people.removeDesigner(id))

  if (!can(user, "Designers")) return <AccessRestricted />
  const detail = place.record ? (all.data?.items.find(item => item.id === place.record) ?? designers.data?.items.find(item => item.id === place.record)) : undefined
  const current = editing && editing !== "new" ? editing : null

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get("password") ?? "")
    const saved = await run(async () => {
      if (!text(form, "name") || !text(form, "employeeId")) throw new InputError("Enter the designer's name and employee ID.")
      if (!form.getAll("workAreas").length) throw new InputError("Select at least one work area.")
      if (password && password !== form.get("confirm")) throw new InputError("The passwords do not match.")
      if (password && !text(form, "email")) throw new InputError("A password needs an email to sign in with.")
      if (text(form, "email") && !isEmail(text(form, "email"))) throw new InputError("Enter a valid email, or leave it empty.")
      if (text(form, "whatsApp") && !isPhone(text(form, "whatsApp"))) throw new InputError("Enter the WhatsApp number with 10 to 15 digits.")
      const weak = password && !current ? passwordProblem(password) : null
      if (weak) throw new InputError(weak)
      return save.mutateAsync({ previous: current, input: {
        name: text(form, "name"), employeeId: text(form, "employeeId"), whatsApp: optional(text(form, "whatsApp")), email: optional(text(form, "email")),
        workAreas: form.getAll("workAreas").map(String), password: current ? null : optional(password),
      } })
    }, result => `${result.name} saved.`)
    if (saved.ok) { setEditing(null); place.go("", saved.value.id) }
  }

  return <section className="shared-catalogue feedback-console">
    <Heading Icon={Icon} eyebrow="Admin / Users" title="Designer access" description="Add designers and choose which work areas they can access."
      back={() => { if (editing) setEditing(null); else if (place.record) place.go(); else location.hash = "overview" }} backLabel={place.record || editing ? "Back to designers" : "Back to dashboard"}
      action={!editing && !place.record && canAdd ? <button type="button" className="catalogue-button" onClick={() => { setEditing("new"); setError("") }}><Icon name="Plus" size={18} />Add designer</button> : undefined} />
    {error && <p role="alert" className="catalogue-error">{error}</p>}
    {editing ? <form className="feedback-panel feedback-grid" key={current?.id ?? "new"} noValidate onSubmit={event => void submit(event)}>
        <h2 className="full">{current ? `Edit ${current.name}` : "Add designer"}</h2>
        <label>Name<input name="name" required maxLength={200} defaultValue={current?.name ?? ""} /></label>
        <label>Employee ID<input name="employeeId" required maxLength={64} defaultValue={current?.employeeId ?? ""} /></label>
        <label>Email<input name="email" type="email" maxLength={256} defaultValue={current?.email ?? ""} /></label>
        <label>WhatsApp number<input name="whatsApp" type="tel" maxLength={20} defaultValue={current?.whatsApp ?? ""} /></label>
        {!current && <>
          <label>Password (optional)<PasswordInput Icon={Icon} name="password" autoComplete="new-password" /></label>
          <label>Confirm password<PasswordInput Icon={Icon} name="confirm" autoComplete="new-password" /></label>
          <p className="full">With an email and a password the designer can sign in to the designer app.</p>
        </>}
        <fieldset className="full"><legend>Work areas</legend>
          <QueryState query={areas} label="the work areas">{items => <div className="partner-brand-choices">{items.map(area => <label key={area.key}>
            <input type="checkbox" name="workAreas" value={area.key} defaultChecked={current?.workAreas.some(item => item.key === area.key)} /> {area.label}
          </label>)}</div>}</QueryState>
        </fieldset>
        <div className="full feedback-actions">
          <button type="submit" className="catalogue-button" disabled={save.isPending}><Icon name="Save" size={18} />{save.isPending ? "Saving…" : "Save designer"}</button>
          <button type="button" onClick={() => { setEditing(null); setError("") }}>Cancel</button>
        </div>
      </form>
      : place.record ? <QueryState query={all} label="the designer">{() => detail ? <article className="feedback-panel">
          <h2>{detail.name}</h2>
          <Facts label="Designer details" facts={[
            ["Employee ID", detail.employeeId ?? "None"], ["Email", detail.email ?? "None (can't sign in)"], ["WhatsApp", detail.whatsApp ?? "None"],
            ["Work areas", detail.workAreas.map(item => item.label).join(", ")], ["Status", <Status key="s" value={detail.status} />],
          ]} />
          {canEdit && <div className="feedback-actions">
            <button type="button" className="catalogue-button" onClick={() => { setEditing(detail); setError("") }}><Icon name="Pencil" size={18} />Edit designer</button>
            <button type="button" disabled={access.isPending} onClick={() => void run(() => access.mutateAsync({ id: detail.id, revoke: detail.status === "Active" }),
              () => `${detail.name}'s access is ${detail.status === "Active" ? "revoked" : "restored"}.`)}>{detail.status === "Active" ? "Revoke access" : "Restore access"}</button>
            <button type="button" onClick={() => setRemoving(true)}><Icon name="Trash2" size={18} />Remove designer</button>
          </div>}
          {canEdit && removing && <ConfirmRemove name={detail.name} busy={remove.isPending} onCancel={() => setRemoving(false)}
            onConfirm={() => void run(() => remove.mutateAsync(detail.id), () => `${detail.name} removed.`).then(result => { if (result.ok) place.go() })} />}
        </article> : <p>This designer no longer exists.</p>}</QueryState>
      : <>
          <Filters label="Designer filters"><label>Search designers<input {...listPage.searchProps} placeholder="Name, employee ID or email" /></label></Filters>
          <QueryState query={designers} label="the designers">{page => <><FeedbackTable<Designer> totalCount={page.totalCount} rows={page.items} Icon={Icon} label="Designers" onOpen={row => place.go("", row.id)} columns={[
            { key: "name", label: "Name", value: row => row.name, render: row => <strong className="table-record-name">{row.name}</strong> },
            { key: "employee", label: "Employee ID", value: row => row.employeeId ?? "" },
            { key: "email", label: "Email", value: row => row.email ?? "" },
            { key: "areas", label: "Work areas", value: row => row.workAreas.map(item => item.label).join(", ") },
            { key: "status", label: "Status", value: row => row.status, render: row => <Status value={row.status} /> },
          ]} />
            <ListPager list={listPage} total={page.totalCount} label="designers" busy={designers.isPlaceholderData} /></>}</QueryState>
        </>}
  </section>
}
