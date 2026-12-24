import { useManagedUsers, usePeopleMutation, useUserOptions, type ManagedUser, type ModuleAccessInput } from "@dekovino/api-client"
import { QueryState, isEmail, isPhone, passwordProblem, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { FeedbackTable } from "@dekovino/portal-kit/FeedbackTable"
import { PasswordInput } from "@dekovino/portal-kit/PasswordInput"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useEffect, useState, type FormEvent } from "react"
import { can } from "./permissions"
import { AccessRestricted, BrandChips, ConfirmRemove, Facts, Heading, InputError, ListPager, Status, text, useClearOnChange, useRun, hashParams, type IconType, savedText, deletedText } from "./shared"
import { SplitList } from "./split"

type Matrix = Record<string, { view: boolean; add: boolean; edit: boolean }>
const actions = ["view", "add", "edit"] as const
/** What the Role ID is for each kind of role, as in the design. */
const roleIdLabel = (kind: ManagedUser["roleKind"]) => (kind === "Client" ? "Client ID" : kind === "Dealer" ? "Dealer ID" : "Employee ID")
/** Only Custom exists: each user's access is their module matrix (no role defaults are defined). */
const permissionType = "Custom"

type Section = "add" | "access" | "recovery"
const sections: { id: Section; label: string; icon: string }[] = [
  { id: "add", label: "Add User", icon: "UserPlus" },
  { id: "access", label: "Manage Access", icon: "ShieldCheck" },
  { id: "recovery", label: "Account Recovery & Reactivation", icon: "KeyRound" },
]
/** The screen's place lives in the hash (#users?section=access&record=…), so links and Back work. */
function useUsersPlace() {
  const read = () => { const params = hashParams(); const section = params.get("section"); return { section: (sections.some(item => item.id === section) ? section : "access") as Section, record: params.get("record") ?? "" } }
  const [place, setPlace] = useState(read)
  useEffect(() => {
    const sync = () => setPlace(read())
    addEventListener("hashchange", sync); addEventListener("popstate", sync)
    return () => { removeEventListener("hashchange", sync); removeEventListener("popstate", sync) }
  }, [])
  const go = (section: Section, record = "") => { location.hash = `users?section=${section}${record ? `&record=${encodeURIComponent(record)}` : ""}` }
  return { ...place, go }
}

/**
 * User Management on the API, in the design's three sections: Add User, Manage Access (the list, a
 * user's details and their module access) and Account Recovery & Reactivation. Follows SuperAdmin.Users.*.
 * New users start with no modules; an Admin assigns them in Manage Access. Passwords are set on create;
 * a forgotten password is recovered by sending the user the usual reset link, never by showing a password.
 */
export function UserConsole({ Icon }: { Icon: IconType }) {
  const api = useApi()
  const { user } = useSession()
  const canAdd = can(user, "Users", "Add")
  const canEdit = can(user, "Users", "Edit")
  const { run, error, setError } = useRun()
  const [editing, setEditing] = useState<ManagedUser | "new" | null>(null)
  const [managing, setManaging] = useState(false)
  const [role, setRole] = useState("")
  const [confirming, setConfirming] = useState<"deactivate" | "delete" | null>(null)
  const place = useUsersPlace()
  useClearOnChange(setError, editing, confirming, managing, place.section, place.record)
  useEffect(() => { setEditing(null); setManaging(false); setConfirming(null) }, [place.section, place.record])
  const options = useUserOptions(api.people)
  const listPage = useListPage({ resetOn: [role] })
  const users = useManagedUsers(api.people, { search: listPage.search, ...listPage.page, ...(role ? { role } : {}) })
  const all = useManagedUsers(api.people)
  const save = usePeopleMutation(({ form, modules, previous }: { form: FormData; modules: ModuleAccessInput[]; previous: ManagedUser | null }) => {
    const input = { name: text(form, "name"), role: text(form, "role"), referenceId: text(form, "referenceId"), email: text(form, "email"), whatsApp: text(form, "whatsApp"), modules }
    return previous ? api.people.updateUser(previous.id, input) : api.people.createUser({ ...input, password: String(form.get("password") ?? "") })
  })
  const saveAccess = usePeopleMutation(({ target, modules }: { target: ManagedUser; modules: ModuleAccessInput[] }) =>
    api.people.updateUser(target.id, { name: target.name, role: target.role ?? "", referenceId: target.referenceId ?? "", email: target.email ?? "", whatsApp: target.whatsApp ?? "", modules }))
  const access = usePeopleMutation(({ id, activate }: { id: string; activate: boolean }) => (activate ? api.people.reactivateUser(id) : api.people.deactivateUser(id)))
  const remove = usePeopleMutation((id: string) => api.people.removeUser(id))
  const sendReset = usePeopleMutation((email: string) => api.auth.forgotPassword(email, window.location.origin + window.location.pathname))

  if (!can(user, "Users")) return <AccessRestricted />
  const detail = place.record ? (all.data?.items.find(item => item.id === place.record) ?? users.data?.items.find(item => item.id === place.record)) : undefined
  const inList = place.section === "access" && !place.record && !editing

  async function submit(event: FormEvent<HTMLFormElement>, previous: ManagedUser | null) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const saved = await run(async () => {
      if (!text(form, "name") || !text(form, "role") || !text(form, "referenceId") || !text(form, "email")) throw new InputError("Enter the name, role, Employee ID and email.")
      if (text(form, "name").length < 2) throw new InputError("The name needs at least 2 characters.")
      if (!isEmail(text(form, "email"))) throw new InputError("Enter a valid email.")
      if (!isPhone(text(form, "whatsApp"))) throw new InputError("Enter the mobile (WhatsApp) number with 10 digits.")
      const weak = !previous ? passwordProblem(String(form.get("password") ?? "")) : null
      if (weak) throw new InputError(weak)
      // A new user starts with no modules; editing a profile keeps the modules as they are.
      const modules = (previous?.modules ?? []).map(({ key, view, add, edit }) => ({ key, view, add, edit }))
      return save.mutateAsync({ form, modules, previous })
    }, result => savedText("User", result.name, !!previous))
    if (saved.ok) place.go("access", saved.value.id)
  }

  async function saveModules(target: ManagedUser, matrix: Matrix) {
    const modules = Object.entries(matrix).filter(([, flags]) => flags.view || flags.add || flags.edit).map(([key, flags]) => ({ key, ...flags }))
    if (modules.some(item => (item.add || item.edit) && !item.view)) { setError("Add and Edit need View."); return }
    const result = await run(() => saveAccess.mutateAsync({ target, modules }), () => `Module access for ${target.name} is saved.`)
    if (result.ok) setManaging(false)
  }

  const title = place.section === "add" ? "User Management" : detail && place.section === "access" ? detail.name : "User Management"
  const description = detail && place.section === "access"
    ? `${detail.userCode ?? ""} · User details`
    : "Create platform users, assign what they can view, add and edit, and recover their accounts."
  const back = () => {
    if (editing) { setEditing(null); setError("") } else if (managing) { setManaging(false); setError("") } else if (place.record) place.go("access"); else location.hash = "overview"
  }

  return <section className="shared-catalogue feedback-console">
    <div className="feedback-tabs user-sections" role="group" aria-label="User sections">{sections.map(item =>
      <button key={item.id} type="button" aria-pressed={place.section === item.id} onClick={() => place.go(item.id)}><Icon name={item.icon} size={18} />{item.label}</button>)}
      {/* Designers sign in to their own work areas; their access is managed on its own page. */}
      <button type="button" aria-pressed={false} onClick={() => { location.hash = "designers" }}><Icon name="UserRoundCog" size={18} />Designer access</button></div>
    <Heading Icon={Icon} eyebrow="Admin / Users" title={title} description={description}
      back={back} backLabel={place.record || editing || managing ? "Back to users" : "Back to dashboard"}
      action={inList && canAdd ? <button type="button" className="catalogue-button" onClick={() => place.go("add")}><Icon name="Plus" size={18} />Add User</button>
        : place.section === "access" && detail && !editing && !managing && canEdit ? <button type="button" className="catalogue-button" onClick={() => { setManaging(true); setError("") }}><Icon name="ShieldCheck" size={18} />Manage module access</button> : undefined} />
    {error && <p role="alert" className="catalogue-error">{error}</p>}

    {place.section === "add" ? (canAdd
      ? <QueryState query={options} label="the roles">{choices => <UserForm Icon={Icon} editing="new" choices={choices} busy={save.isPending}
          onSubmit={event => void submit(event, null)} onCancel={() => place.go("access")} onEdit={() => setError("")} />}</QueryState>
      : <AccessRestricted />)

    : place.section === "recovery" ? <RecoveryPanel Icon={Icon} users={all.data?.items ?? []} loading={all.isPending} canEdit={canEdit} busy={access.isPending || sendReset.isPending}
        onReset={target => void run(() => sendReset.mutateAsync(target.email ?? ""), () => `A password reset link was sent to ${target.email}.`)}
        onReactivate={target => void run(() => access.mutateAsync({ id: target.id, activate: true }), () => `${target.name} is active again.`)} />

    : editing && editing !== "new" ? <QueryState query={options} label="the roles">{choices => <UserForm Icon={Icon} editing={editing} choices={choices} busy={save.isPending}
          onSubmit={event => void submit(event, editing)} onCancel={() => { setEditing(null); setError("") }} onEdit={() => setError("")} />}</QueryState>

    : place.record ? <QueryState query={all} label="the user">{() => detail ? (managing
        ? <QueryState query={options} label="the modules">{choices => <ModuleAccessEditor Icon={Icon} user={detail} choices={choices.modules} busy={save.isPending}
            onSave={matrix => void saveModules(detail, matrix)} onCancel={() => { setManaging(false); setError("") }} onEdit={() => setError("")} />}</QueryState>
        : <article className="feedback-panel user-panel">
          <h2>User details</h2>
          <p>Information and module access for this user.</p>
          <Facts label="User details" facts={[
            ["Account status", detail.isActive ? "active" : "inactive"], ["Name", detail.name], ["User ID", detail.userCode ?? ""],
            ["User Role", detail.role ?? "None"], [roleIdLabel(detail.roleKind), detail.referenceId ?? "None"], ["Email ID", detail.email ?? "None"], ["Mobile Number (WhatsApp)", detail.whatsApp ?? "None"],
            ["Modules", detail.modules.map(item => item.label).join(", ") || "None"], ["Permission Type", permissionType],
            ["Module permissions", detail.modules.map(item => `${item.label}: ${actions.filter(action => item[action]).join(" / ")}`).join(", ") || "None"],
          ]} />
          {canEdit && <div className="feedback-actions">
            <button type="button" className="catalogue-button" onClick={() => { setEditing(detail); setError("") }}><Icon name="Pencil" size={18} />Edit user</button>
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
                    onConfirm={() => void run(() => remove.mutateAsync(detail.id), () => deletedText("User", detail.name)).then(result => { if (result.ok) { setConfirming(null); place.go("access") } })} />
                  : <button type="button" onClick={() => setConfirming("delete")}>Delete user</button>}
              </>}
          </div>}
        </article>) : <p>This user no longer exists.</p>}</QueryState>

    : <SplitList label="User management" title="Users" count={users.data?.totalCount} noun={["user", "users"]} filters={<>
        <label>Search users<input {...listPage.searchProps} placeholder="Name, ID, role or email" /></label>
        <label>Role<SelectControl Icon={Icon} value={role} onChange={event => setRole(event.target.value)}><option value="">All roles</option>{options.data?.roles.map(item => <option key={item.name}>{item.name}</option>)}</SelectControl></label>
      </>}>
        <QueryState query={users} label="the users">{page => <div className="split-table"><FeedbackTable<ManagedUser> totalCount={page.totalCount} rows={page.items} Icon={Icon} label="Users" onOpen={row => place.go("access", row.id)} columns={[
          { key: "name", label: "Name", value: row => row.name, render: row => <strong className="table-record-name">{row.name}</strong> },
          { key: "userCode", label: "User ID", value: row => row.userCode ?? "" },
          { key: "role", label: "User Role", value: row => row.role ?? "" },
          { key: "ref", label: "Role-Specific ID", value: row => row.referenceId ?? "", render: row => <span className="user-role-id"><small>{roleIdLabel(row.roleKind)}</small> {row.referenceId}</span> },
          { key: "email", label: "Email ID", value: row => row.email ?? "" },
          { key: "mobile", label: "Mobile Number (WhatsApp)", value: row => row.whatsApp ?? "" },
          { key: "modules", label: "Modules", value: row => row.modules.map(item => item.label).join(", "), render: row => <BrandChips brands={row.modules.map(item => ({ id: item.key, name: item.label }))} noun="modules" empty="Not provided" /> },
          { key: "status", label: "Status", value: row => (row.isActive ? "Active" : "Inactive"), render: row => <Status value={row.isActive ? "Active" : "Inactive"} /> },
        ]} />
          <ListPager list={listPage} total={page.totalCount} label="users" busy={users.isPlaceholderData} /></div>}</QueryState>
      </SplitList>}
  </section>
}

/** Account Recovery & Reactivation: pick a user, then send a password reset link or restore an inactive account. */
function RecoveryPanel({ Icon, users, loading, canEdit, busy, onReset, onReactivate }: {
  Icon: IconType; users: ManagedUser[]; loading: boolean; canEdit: boolean; busy: boolean; onReset: (user: ManagedUser) => void; onReactivate: (user: ManagedUser) => void
}) {
  const [id, setId] = useState("")
  const target = users.find(item => item.id === id)
  return <article className="feedback-panel user-panel">
    <h2>Account Recovery &amp; Reactivation</h2>
    <p>Send a password reset link or restore an inactive user. Passwords are never shown to anyone.</p>
    <label>Select user<SelectControl Icon={Icon} value={id} disabled={loading} onChange={event => setId(event.target.value)}>
      <option value="">Select a user</option>{users.map(item => <option key={item.id} value={item.id}>{item.name} ({item.userCode})</option>)}</SelectControl></label>
    {!target ? <p>Choose a user to see available recovery actions.</p> : <>
      <Facts label="Selected user" facts={[["Name", target.name], ["Email ID", target.email ?? "None"], ["Account status", target.isActive ? "active" : "inactive"]]} />
      {canEdit ? <div className="feedback-actions">
        <button type="button" className="catalogue-button" disabled={busy || !target.email || !target.isActive} aria-busy={busy} onClick={() => onReset(target)}><Icon name="KeyRound" size={18} />Reset Password</button>
        <button type="button" disabled={busy || target.isActive} aria-busy={busy} onClick={() => onReactivate(target)}><Icon name="RotateCcw" size={18} />Reactivate Account</button>
      </div> : null}
      {!target.email ? <p>This user has no email address, so a reset link cannot be sent.</p> : !target.isActive ? <p>Reactivate the account first; a reset link can only be sent to an active user.</p> : <p>The reset link is emailed to the user and expires after a short time.</p>}
    </>}
  </article>
}

/** Manage module access: choose modules and View / Add / Edit for one user; profile details stay unchanged. */
function ModuleAccessEditor({ Icon, user, choices, busy, onSave, onCancel, onEdit }: {
  Icon: IconType; user: ManagedUser; choices: { key: string; label: string; canAdd: boolean; canEdit: boolean }[]; busy: boolean
  onSave: (matrix: Matrix) => void; onCancel: () => void; onEdit: () => void
}) {
  const [matrix, setMatrix] = useState<Matrix>(() => Object.fromEntries(user.modules.map(item => [item.key, { view: item.view, add: item.add, edit: item.edit }])))
  const change = (key: string, action: typeof actions[number], on: boolean) => { onEdit(); setMatrix(previous => {
    const flags = { ...(previous[key] ?? { view: false, add: false, edit: false }), [action]: on }
    if (action !== "view" && on) flags.view = true // Add and Edit need View.
    if (action === "view" && !on) { flags.add = false; flags.edit = false }
    return { ...previous, [key]: flags }
  }) }
  const assigned = choices.filter(item => matrix[item.key])
  const free = choices.filter(item => !matrix[item.key])
  return <form className="feedback-panel user-panel" noValidate onSubmit={event => { event.preventDefault(); onSave(matrix) }}>
    <h2>Manage access for {user.name}</h2>
    <p>Choose modules and permissions for this user. Profile details stay unchanged.</p>
    <h3>Assigned module access</h3>
    <p>Assign permissions explicitly. A user with no assigned modules has no module access.</p>
    <label>Add module<SelectControl Icon={Icon} value="" onChange={event => { if (event.target.value) { onEdit(); setMatrix(previous => ({ ...previous, [event.target.value]: { view: true, add: false, edit: false } })) } }}>
      <option value="">Choose a module to add</option>{free.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</SelectControl></label>
    {assigned.map(item => <fieldset key={item.key} className="user-module-row"><legend>{item.label}</legend>
      {actions.map(action => (action === "view" || (action === "add" ? item.canAdd : item.canEdit))
        ? <label key={action} className="user-module-check"><input type="checkbox" aria-label={`${item.label}: ${action}`} checked={!!matrix[item.key]?.[action]} onChange={event => change(item.key, action, event.target.checked)} />{action[0]!.toUpperCase() + action.slice(1)}</label>
        : null)}
      <button type="button" className="user-module-remove" onClick={() => { onEdit(); setMatrix(previous => { const next = { ...previous }; delete next[item.key]; return next }) }}><Icon name="X" size={16} />Remove</button>
    </fieldset>)}
    <div className="feedback-actions">
      <button type="submit" className="catalogue-button" disabled={busy} aria-busy={busy}><Icon name="Save" size={18} />{busy ? "Saving…" : "Save changes"}</button>
      <button type="button" onClick={onCancel}>Cancel</button>
    </div>
  </form>
}

/** Add User (new) or Edit user (profile only: modules are managed in Manage Access). */
function UserForm({ Icon, editing, choices, busy, onSubmit, onCancel, onEdit }: {
  Icon: IconType; editing: ManagedUser | "new"; choices: { roles: { name: string }[] }; busy: boolean
  onSubmit: (event: FormEvent<HTMLFormElement>) => void; onCancel: () => void; onEdit: () => void
}) {
  const current = editing === "new" ? null : editing
  return <form className="feedback-panel feedback-grid user-panel" noValidate onInput={onEdit} onChange={onEdit} onSubmit={onSubmit}>
    <h2 className="full">{current ? `Edit ${current.name}` : "Add User"}</h2>
    {!current && <p className="full">Creates a platform user who can sign in with the password you set. They start without module access.</p>}
    <label>Name *<input name="name" required maxLength={200} defaultValue={current?.name ?? ""} /></label>
    <label>User ID<input name="userCode" readOnly tabIndex={-1} placeholder="Generated automatically when saved" defaultValue={current?.userCode ?? ""} /></label>
    <label>User Role *<SelectControl Icon={Icon} name="role" defaultValue={current?.role ?? ""}><option value="">Select a role</option>{choices.roles.map(item => <option key={item.name}>{item.name}</option>)}</SelectControl></label>
    <label>Employee ID *<input name="referenceId" required maxLength={64} defaultValue={current?.referenceId ?? ""} /></label>
    <label>Email ID *<input name="email" type="email" required maxLength={256} defaultValue={current?.email ?? ""} /></label>
    <label>Mobile Number (WhatsApp) *<input name="whatsApp" type="tel" required data-digits="mobile" inputMode="numeric" defaultValue={current?.whatsApp ?? ""} /></label>
    {!current && <>
      <label>Password *<PasswordInput Icon={Icon} name="password" required autoComplete="new-password" /></label>
      <p className="full">At least 12 characters, with an upper-case and a lower-case letter, a digit and a symbol.</p>
      <p className="full">New users start without module access. Assign permissions after creation in Manage Access.</p>
    </>}
    <div className="full feedback-actions">
      <button type="submit" className="catalogue-button" disabled={busy} aria-busy={busy}><Icon name="Save" size={18} />{busy ? "Saving…" : current ? "Save changes" : "Create User"}</button>
      <button type="button" onClick={onCancel}>Cancel</button>
    </div>
  </form>
}
