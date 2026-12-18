import { useManagedUsers, usePeopleMutation, useUserOptions, type ManagedUser, type ModuleAccessInput } from "@dekovino/api-client"
import { QueryState, isEmail, isPhone, passwordProblem, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { FeedbackTable } from "@dekovino/portal-kit/FeedbackTable"
import { PasswordInput } from "@dekovino/portal-kit/PasswordInput"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useState, type FormEvent } from "react"
import { can } from "./permissions"
import { AccessRestricted, BrandChips, ConfirmRemove, Facts, Heading, InputError, ListPager, Status, text, useClearOnChange, useHashPlace, useRun, type IconType, savedText, deletedText } from "./shared"
import { SplitList } from "./split"

type Matrix = Record<string, { view: boolean; add: boolean; edit: boolean }>
const actions = ["view", "add", "edit"] as const
/** What the Role ID is for each kind of role, as in the design. */
const roleIdLabel = (kind: ManagedUser["roleKind"]) => (kind === "Client" ? "Client ID" : kind === "Dealer" ? "Dealer ID" : "Employee ID")
/** Only Custom exists: each user's access is their module matrix (no role defaults are defined). */
const permissionType = "Custom"

/**
 * User Management on the API: platform users, their role and Role ID, and which modules they
 * may view, add to and edit. Follows SuperAdmin.Users.*. Passwords are set on create; a
 * forgotten password goes through the sign-in page's reset.
 */
export function UserConsole({ Icon }: { Icon: IconType }) {
  const api = useApi()
  const { user } = useSession()
  const canAdd = can(user, "Users", "Add")
  const canEdit = can(user, "Users", "Edit")
  const { run, error, setError } = useRun()
  const [editing, setEditing] = useState<ManagedUser | "new" | null>(null)
  const [role, setRole] = useState("")
  const [confirming, setConfirming] = useState<"deactivate" | "delete" | null>(null)
  useClearOnChange(setError, editing, confirming)
  const place = useHashPlace("users", () => { setEditing(null); setConfirming(null); setError("") })
  const options = useUserOptions(api.people)
  const listPage = useListPage({ resetOn: [role] })
  const users = useManagedUsers(api.people, { search: listPage.search, ...listPage.page, ...(role ? { role } : {}) })
  const all = useManagedUsers(api.people)
  const save = usePeopleMutation(({ form, modules, previous }: { form: FormData; modules: ModuleAccessInput[]; previous: ManagedUser | null }) => {
    const input = { name: text(form, "name"), role: text(form, "role"), referenceId: text(form, "referenceId"), email: text(form, "email"), whatsApp: text(form, "whatsApp"), modules }
    return previous ? api.people.updateUser(previous.id, input) : api.people.createUser({ ...input, password: String(form.get("password") ?? "") })
  })

  const access = usePeopleMutation(({ id, activate }: { id: string; activate: boolean }) => (activate ? api.people.reactivateUser(id) : api.people.deactivateUser(id)))
  const remove = usePeopleMutation((id: string) => api.people.removeUser(id))

  if (!can(user, "Users")) return <AccessRestricted />
  const detail = place.record ? (all.data?.items.find(item => item.id === place.record) ?? users.data?.items.find(item => item.id === place.record)) : undefined

  async function submit(event: FormEvent<HTMLFormElement>, matrix: Matrix) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const previous = editing && editing !== "new" ? editing : null
    const modules = Object.entries(matrix).filter(([, flags]) => flags.view || flags.add || flags.edit).map(([key, flags]) => ({ key, ...flags }))
    const saved = await run(async () => {
      if (!text(form, "name") || !text(form, "role") || !text(form, "referenceId") || !text(form, "email")) throw new InputError("Enter the name, role, Employee ID and email.")
      if (text(form, "name").length < 2) throw new InputError("The name needs at least 2 characters.")
      if (!isEmail(text(form, "email"))) throw new InputError("Enter a valid email.")
      if (!isPhone(text(form, "whatsApp"))) throw new InputError("Enter the mobile (WhatsApp) number with 10 digits.")
      if (!modules.length) throw new InputError("Select at least one module.")
      if (modules.some(item => (item.add || item.edit) && !item.view)) throw new InputError("Add and Edit need View.")
      if (!previous && form.get("password") !== form.get("confirm")) throw new InputError("The passwords do not match.")
      const weak = !previous && form.get("password") ? passwordProblem(String(form.get("password"))) : null
      if (weak) throw new InputError(weak)
      return save.mutateAsync({ form, modules, previous })
    }, result => savedText("User", result.name, !!previous))
    if (saved.ok) { setEditing(null); place.go("", saved.value.id) }
  }

  return <section className="shared-catalogue feedback-console">
    <Heading Icon={Icon} eyebrow="Admin / Users" title="User Management" description="Platform users, their role and the modules they can view, add to and edit."
      back={() => { if (editing) { setEditing(null); setError("") } else if (place.record) place.go(); else location.hash = "overview" }} backLabel={place.record || editing ? "Back to users" : "Back to dashboard"}
      action={!editing && !place.record && canAdd ? <button type="button" className="catalogue-button" onClick={() => { setEditing("new"); setError("") }}><Icon name="Plus" size={18} />Add User</button> : undefined} />
    {error && <p role="alert" className="catalogue-error">{error}</p>}
    {editing ? <QueryState query={options} label="the roles and modules">{choices => <UserForm Icon={Icon} editing={editing} choices={choices} busy={save.isPending}
        onSubmit={(event, matrix) => void submit(event, matrix)} onCancel={() => { setEditing(null); setError("") }} onEdit={() => setError("")} />}</QueryState>
      : place.record ? <QueryState query={all} label="the user">{() => detail ? <article className="feedback-panel">
          <h2>{detail.name}</h2>
          <Facts label="User details" facts={[
            ["User Role", detail.role ?? "None"], [roleIdLabel(detail.roleKind), detail.referenceId ?? "None"], ["Email ID", detail.email ?? "None"], ["Mobile Number (WhatsApp)", detail.whatsApp ?? "None"],
            ["Status", <Status key="s" value={detail.isActive ? "Active" : "Inactive"} />],
            ["Modules", detail.modules.map(item => item.label).join(", ") || "None"], ["Permission Type", permissionType],
            ["Module permissions", detail.modules.map(item => `${item.label}: ${actions.filter(action => item[action]).join(" / ")}`).join(", ") || "None"],
          ]} />
          {canEdit && <div className="feedback-actions">
            <button type="button" className="catalogue-button" onClick={() => { setEditing(detail); setError("") }}><Icon name="Pencil" size={18} />Edit user</button>
            <button type="button" className="catalogue-button" onClick={() => { setEditing(detail); setError("") }}><Icon name="ShieldCheck" size={18} />Manage module access</button>
            {detail.isActive
              ? confirming === "deactivate"
                ? <div className="feedback-confirm" role="group" aria-label="Confirm deactivation">
                  <p>Deactivate {detail.name}? They are signed out everywhere and cannot sign in until you reactivate them. Their history is kept.</p>
                  <button type="button" disabled={access.isPending} aria-busy={access.isPending} onClick={() => void run(() => access.mutateAsync({ id: detail.id, activate: false }), () => `${detail.name} is deactivated.`).then(() => setConfirming(null))}>Confirm deactivation</button>
                  <button type="button" onClick={() => setConfirming(null)}>Cancel</button>
                </div>
                : <button type="button" onClick={() => setConfirming("deactivate")}>Deactivate user</button>
              : <>
                <button type="button" disabled={access.isPending} aria-busy={access.isPending} onClick={() => void run(() => access.mutateAsync({ id: detail.id, activate: true }), () => `${detail.name} is active again.`)}>Reactivate user</button>
                {confirming === "delete"
                  ? <ConfirmRemove name={detail.name} note="This deletes the account for good and cannot be undone." busy={remove.isPending} onCancel={() => setConfirming(null)}
                    onConfirm={() => void run(() => remove.mutateAsync(detail.id), () => deletedText("User", detail.name)).then(result => { if (result.ok) { setConfirming(null); place.go() } })} />
                  : <button type="button" onClick={() => setConfirming("delete")}>Delete user</button>}
              </>}
          </div>}
        </article> : <p>This user no longer exists.</p>}</QueryState>
      : <>
          <SplitList label="User management" title="Users" count={users.data?.totalCount} noun={["user", "users"]} filters={<>
            <label>Search users<input {...listPage.searchProps} placeholder="Name, ID, role or email" /></label>
            <label>Role<SelectControl Icon={Icon} value={role} onChange={event => setRole(event.target.value)}><option value="">All roles</option>{options.data?.roles.map(item => <option key={item.name}>{item.name}</option>)}</SelectControl></label>
          </>}>
          <QueryState query={users} label="the users">{page => <div className="split-table"><FeedbackTable<ManagedUser> totalCount={page.totalCount} rows={page.items} Icon={Icon} label="Users" onOpen={row => place.go("", row.id)} columns={[
            { key: "name", label: "Name", value: row => row.name, render: row => <strong className="table-record-name">{row.name}</strong> },
            { key: "userCode", label: "User ID", value: row => row.userCode ?? "" },
            { key: "role", label: "User Role", value: row => row.role ?? "" },
            { key: "ref", label: "Role-Specific ID", value: row => row.referenceId ?? "", render: row => <span className="user-role-id"><small>{roleIdLabel(row.roleKind)}</small> {row.referenceId}</span> },
            { key: "email", label: "Email ID", value: row => row.email ?? "" },
            { key: "mobile", label: "Mobile Number (WhatsApp)", value: row => row.whatsApp ?? "" },
            { key: "modules", label: "Modules", value: row => row.modules.map(item => item.label).join(", "), render: row => <BrandChips brands={row.modules.map(item => ({ id: item.key, name: item.label }))} noun="modules" empty="Not provided" /> },
            { key: "permissionType", label: "Permission Type", value: () => permissionType },
            { key: "status", label: "Status", value: row => (row.isActive ? "Active" : "Inactive"), render: row => <Status value={row.isActive ? "Active" : "Inactive"} /> },
          ]} />
            <ListPager list={listPage} total={page.totalCount} label="users" busy={users.isPlaceholderData} /></div>}</QueryState>
          </SplitList>
        </>}
  </section>
}

function UserForm({ Icon, editing, choices, busy, onSubmit, onCancel, onEdit }: {
  Icon: IconType; editing: ManagedUser | "new"; choices: { roles: { name: string }[]; modules: { key: string; label: string; canAdd: boolean; canEdit: boolean }[] }; busy: boolean
  onSubmit: (event: FormEvent<HTMLFormElement>, matrix: Matrix) => void; onCancel: () => void; onEdit: () => void
}) {
  const current = editing === "new" ? null : editing
  const [matrix, setMatrix] = useState<Matrix>(() => Object.fromEntries((current?.modules ?? []).map(item => [item.key, { view: item.view, add: item.add, edit: item.edit }])))
  const toggle = (key: string, action: typeof actions[number], on: boolean) => setMatrix(previous => {
    const flags = { ...(previous[key] ?? { view: false, add: false, edit: false }), [action]: on }
    if (action !== "view" && on) flags.view = true // Add and Edit need View.
    if (action === "view" && !on) { flags.add = false; flags.edit = false }
    return { ...previous, [key]: flags }
  })
  return <form className="feedback-panel feedback-grid" noValidate onInput={onEdit} onChange={onEdit} onSubmit={event => onSubmit(event, matrix)}>
    <h2 className="full">{current ? `Edit ${current.name}` : "Create user"}</h2>
    <label>Name<input name="name" required maxLength={200} defaultValue={current?.name ?? ""} /></label>
    <label>User ID<input name="userCode" readOnly tabIndex={-1} placeholder="Generated when saved" defaultValue={current?.userCode ?? ""} /></label>
    <label>User Role<SelectControl Icon={Icon} name="role" defaultValue={current?.role ?? ""}><option value="">Select a role</option>{choices.roles.map(item => <option key={item.name}>{item.name}</option>)}</SelectControl></label>
    <label>Employee ID<input name="referenceId" required maxLength={64} placeholder="Employee ID, client or dealer code" defaultValue={current?.referenceId ?? ""} /></label>
    <label>Email ID<input name="email" type="email" required maxLength={256} defaultValue={current?.email ?? ""} /></label>
    <label>Mobile Number (WhatsApp)<input name="whatsApp" type="tel" required data-digits="mobile" inputMode="numeric" defaultValue={current?.whatsApp ?? ""} /></label>
    {!current && <>
      <label>Password<PasswordInput Icon={Icon} name="password" required autoComplete="new-password" /></label>
      <label>Confirm password<PasswordInput Icon={Icon} name="confirm" required autoComplete="new-password" /></label>
      <p className="full">At least 12 characters, with an upper-case and a lower-case letter, a digit and a symbol.</p>
    </>}
    <label className="full">Permission Type<SelectControl Icon={Icon} name="permissionType" defaultValue="Custom" aria-describedby="user-permission-type-help">
      <option value="Custom">Custom</option><option value="Default" disabled>Default — not configured</option>
    </SelectControl><small id="user-permission-type-help">Default role permissions have not been defined. Select modules for Custom access.</small></label>
    <fieldset className="full"><legend>Module access</legend>
      <table className="feedback-table user-matrix"><thead><tr><th scope="col">Module</th>{actions.map(action => <th key={action} scope="col">{action[0]!.toUpperCase() + action.slice(1)}</th>)}</tr></thead>
        <tbody>{choices.modules.map(item => <tr key={item.key}><th scope="row">{item.label}</th>{actions.map(action => <td key={action}>
          {/* Some modules are view only: no Add or Edit right to grant. */}
          {(action === "view" || (action === "add" ? item.canAdd : item.canEdit))
            ? <input type="checkbox" aria-label={`${item.label}: ${action}`} checked={!!matrix[item.key]?.[action]} onChange={event => toggle(item.key, action, event.target.checked)} />
            : <span aria-hidden="true">–</span>}
        </td>)}</tr>)}</tbody></table>
    </fieldset>
    <div className="full feedback-actions">
      <button type="submit" className="catalogue-button" disabled={busy} aria-busy={busy}><Icon name="Save" size={18} />{busy ? "Saving…" : current ? "Save changes" : "Create user"}</button>
      <button type="button" onClick={onCancel}>Cancel</button>
    </div>
  </form>
}
