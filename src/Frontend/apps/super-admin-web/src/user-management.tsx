import { PasswordInput } from "@dekovino/portal-kit/PasswordInput"
import { writeJSON, type Grants } from "@dekovino/portal-kit/feedback-state"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import { useEffect, useState, type FormEvent } from "react"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import type { UserRecord } from "./data"

const roles = ["Client Admin", "Client Sales", "Client Support", "Dealer", "Employee", "Designer"]
const moduleOptions = ["Admin", "Banners", "Custom designs", "Dashboard access", "Dealer management", "Discounted range", "Enquiries", "Manage clients", "Onboard clients", "Order Console", "Package prices", "Payments & subscriptions", "Platform", "Products", "Upload e-catalogue", "Promo codes", "Users"]

function roleIdLabel(role: string) {
  if (role.startsWith("Client")) return "Client ID"
  if (role === "Dealer") return "Dealer ID"
  return "Employee ID"
}

function nextUserId(users: UserRecord[]) {
  const next = Math.max(0, ...users.map(user => Number(/^USR-(\d+)$/.exec(user.id)?.[1]) || 0)) + 1
  return `USR-${String(next).padStart(3, "0")}`
}

type Errors = Partial<Record<"name" | "role" | "roleId" | "email" | "whatsapp" | "password" | "modules" | "permissionType", string>>

function userIdFromHash() {
  return new URLSearchParams(location.hash.split("?")[1] || "").get("user")
}

export function UserManagement({ users, onCreate, onUpdate }: { users: UserRecord[]; onCreate: (user: UserRecord) => void; onUpdate: (user: UserRecord) => void }) {
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(userIdFromHash)
  const [query, setQuery] = useState("")
  const [role, setRole] = useState("")
  const [selectedModules, setSelectedModules] = useState<string[]>([])
  const [permissions,setPermissions] = useState<Grants>({})
  const [errors, setErrors] = useState<Errors>({})
  const [message, setMessage] = useState("")
  const selected = users.find(user => user.id === selectedId)
  const formRecord = editing ? selected : undefined
  const proposedId = nextUserId(users)
  const filtered = users.filter(user => [user.name, user.id, user.role, user.roleId, user.email, user.whatsapp, ...user.modules].some(value => value.toLowerCase().includes(query.trim().toLowerCase())))

  useEffect(() => {
    const sync = () => { setSelectedId(userIdFromHash()); setAdding(false); setEditing(false); setMessage(""); window.scrollTo(0, 0) }
    window.addEventListener("popstate", sync)
    window.addEventListener("hashchange", sync)
    if (userIdFromHash()) window.scrollTo(0, 0)
    return () => { window.removeEventListener("popstate", sync); window.removeEventListener("hashchange", sync) }
  }, [])

  function openUser(id: string) {
    window.history.pushState(null, "", `#users?user=${encodeURIComponent(id)}`)
    setSelectedId(id)
    setAdding(false)
    setEditing(false)
    setMessage("")
    window.scrollTo(0, 0)
  }

  function backToList() {
    window.history.pushState(null, "", "#users")
    setSelectedId(null)
    setAdding(false)
    setEditing(false)
    setMessage("")
    window.scrollTo(0, 0)
  }

  function startEdit() {
    if (!selected) return
    setRole(selected.role)
    setSelectedModules(selected.modules)
    setPermissions(selected.permissions || Object.fromEntries(selected.modules.map(name=>[name,{view:true,edit:true,add:true}])))
    setErrors({})
    setMessage("")
    setEditing(true)
  }

  function toggleModule(name: string) {
    setSelectedModules(current => current.includes(name) ? current.filter(item => item !== name) : [...current, name])
    setErrors(current => ({ ...current, modules: undefined }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get("name") || "").trim()
    const roleId = String(form.get("roleId") || "").trim()
    const email = String(form.get("email") || "").trim().toLowerCase()
    const whatsapp = String(form.get("whatsapp") || "").trim()
    const password = String(form.get("password") || "")
    const permissionType = String(form.get("permissionType") || "")
    const next: Errors = {}
    if (name.length < 2) next.name = "Enter the user's full name."
    if (!role) next.role = "Select a user role."
    if (!roleId) next.roleId = `Enter the ${roleIdLabel(role).toLowerCase()}.`
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = "Enter a valid email address."
    else if (users.some(user => user.id !== formRecord?.id && user.email.toLowerCase() === email)) next.email = "This email address is already in use."
    const phoneDigits = whatsapp.replace(/\D/g, "")
    if (!/^\+?[\d\s()-]+$/.test(whatsapp) || phoneDigits.length < 10 || phoneDigits.length > 15) next.whatsapp = "Enter a WhatsApp number with 10 to 15 digits."
    if (!formRecord && password.length < 12) next.password = "Use a password of at least 12 characters."
    if (permissionType !== "Custom") next.permissionType = "Choose Custom; Default permissions are not defined yet."
    if (!selectedModules.length) next.modules = "Select at least one module."
    setErrors(next)
    if (Object.keys(next).length) return
    const value: UserRecord = { id: formRecord?.id || proposedId, name, role, roleId, email, whatsapp, modules: selectedModules, permissionType: "Custom", permissions: Object.fromEntries(selectedModules.map(name=>[name,permissions[name] || {view:true,edit:false,add:false}])) }
    if(role === "Designer") writeJSON("dk-designer-grants-v1",{name,grants:value.permissions})
    if (formRecord) {
      onUpdate(value)
      setEditing(false)
      setMessage(`${name} updated in this browser's demo user list.`)
      window.scrollTo(0, 0)
    } else {
      onCreate(value)
      setAdding(false)
      setSelectedId(null)
      setQuery("")
      setMessage(`${name} added to this browser's demo user list. No login account was created.`)
    }
    // The create password stays only in this form's DOM and is discarded when it unmounts.
    setRole("")
    setSelectedModules([])
  }

  return <section className="user-management">

    <div className="section-heading"><div><p className="eyebrow">Users / User Management</p><ModuleTitle Icon={LocalIcon} onBack={selectedId ? backToList : () => { location.hash = "overview" }} label={selectedId ? "Back to users" : "Back to dashboard"}>{selected ? selected.name : "User Management"}</ModuleTitle><p>{selected ? `${selected.id} · Demo user details` : "Review people and module access in this Admin demo."}</p></div>{selected && !editing ? <Button onClick={startEdit}><LocalIcon name="Pencil" size={18} />Edit User</Button> : !adding && !selectedId ? <Button onClick={() => { setAdding(true); setPermissions({}); setRole(""); setSelectedModules([]); setErrors({}); setMessage("") }}><LocalIcon name="Plus" size={18} />Add User</Button> : null}</div>
    {message && <div className="feedback" role="status"><LocalIcon name="CircleCheck" size={18} /><span>{message}</span><Button variant="ghost" size="icon-sm" aria-label="Dismiss message" onClick={() => setMessage("")}><LocalIcon name="X" size={16} /></Button></div>}
    {selectedId && !selected ? <Card className="user-detail-card"><CardHeader><CardTitle>User unavailable</CardTitle><CardDescription>This user is not in this browser's demo list.</CardDescription></CardHeader></Card> : adding || editing ? <Card className="edit-card user-form-card"><CardHeader><CardTitle>{editing ? `Edit ${selected?.name}` : "Add User"}</CardTitle><CardDescription>{editing ? "Update this demo user record. Password changes are not available in this preview." : "This creates a demo record in this browser. It does not grant live access or store a password."}</CardDescription></CardHeader><CardContent><form noValidate onSubmit={submit} onChange={event => { const target = event.target; if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement) setErrors(current => ({ ...current, [target.name]: undefined })) }}>
      <FieldGroup className="form-grid">
        <Field><FieldLabel htmlFor="user-name">Name *</FieldLabel><Input id="user-name" name="name" autoComplete="name" defaultValue={formRecord?.name} aria-invalid={!!errors.name} aria-describedby={errors.name ? "user-name-error" : undefined} />{errors.name && <FieldError id="user-name-error">{errors.name}</FieldError>}</Field>
        <Field><FieldLabel htmlFor="user-id">User ID</FieldLabel><Input id="user-id" value={formRecord?.id || proposedId} readOnly aria-describedby="user-id-help" /><FieldDescription id="user-id-help">{editing ? "Assigned by the system; cannot be changed." : "Generated automatically when saved."}</FieldDescription></Field>
        <Field><FieldLabel htmlFor="user-role">User Role *</FieldLabel><NativeSelect className="w-full" id="user-role" name="role" value={role} onChange={event => { setRole(event.target.value); setErrors(current => ({ ...current, role: undefined, roleId: undefined })) }} aria-invalid={!!errors.role}><NativeSelectOption value="">Select a role</NativeSelectOption>{roles.map(option => <NativeSelectOption key={option} value={option}>{option}</NativeSelectOption>)}</NativeSelect>{errors.role && <FieldError>{errors.role}</FieldError>}</Field>
        <Field><FieldLabel htmlFor="user-role-id">{roleIdLabel(role)} *</FieldLabel><Input key={role} id="user-role-id" name="roleId" defaultValue={formRecord?.role === role ? formRecord.roleId : ""} aria-invalid={!!errors.roleId} aria-describedby={errors.roleId ? "user-role-id-error" : undefined} />{errors.roleId && <FieldError id="user-role-id-error">{errors.roleId}</FieldError>}</Field>
        <Field><FieldLabel htmlFor="user-email">Email ID *</FieldLabel><Input id="user-email" name="email" type="email" autoComplete="email" defaultValue={formRecord?.email} aria-invalid={!!errors.email} aria-describedby={errors.email ? "user-email-error" : undefined} />{errors.email && <FieldError id="user-email-error">{errors.email}</FieldError>}</Field>
        <Field><FieldLabel htmlFor="user-whatsapp">Mobile Number (WhatsApp) *</FieldLabel><Input id="user-whatsapp" name="whatsapp" type="tel" autoComplete="tel" defaultValue={formRecord?.whatsapp} aria-invalid={!!errors.whatsapp} aria-describedby={errors.whatsapp ? "user-whatsapp-error" : undefined} />{errors.whatsapp && <FieldError id="user-whatsapp-error">{errors.whatsapp}</FieldError>}</Field>
        {!editing && <Field><FieldLabel htmlFor="user-password">Password *</FieldLabel><PasswordInput Icon={LocalIcon} id="user-password" name="password" autoComplete="new-password" aria-invalid={!!errors.password} aria-describedby={errors.password ? "user-password-error" : "user-password-help"} /><FieldDescription id="user-password-help">12 characters minimum. Validated, then discarded in this demo.</FieldDescription>{errors.password && <FieldError id="user-password-error">{errors.password}</FieldError>}</Field>}
        <Field className="full-field"><FieldLabel htmlFor="user-permission-type">Permission Type *</FieldLabel><NativeSelect className="w-full" id="user-permission-type" name="permissionType" defaultValue="Custom" aria-invalid={!!errors.permissionType}><NativeSelectOption value="Custom">Custom</NativeSelectOption><NativeSelectOption value="Default" disabled>Default — not configured</NativeSelectOption></NativeSelect><FieldDescription>Default role permissions have not been defined. Select modules for Custom access.</FieldDescription>{errors.permissionType && <FieldError>{errors.permissionType}</FieldError>}</Field>
        <Field className="full-field"><FieldLabel>Modules *</FieldLabel><details className="user-module-dropdown"><summary aria-label="Select modules"><span>{selectedModules.length ? `${selectedModules.length} module${selectedModules.length === 1 ? "" : "s"} selected` : "Select modules"}</span><LocalIcon name="ChevronDown" size={18} /></summary><div className="user-module-options">{moduleOptions.map(option => <label key={option}><input type="checkbox" checked={selectedModules.includes(option)} onChange={() => toggleModule(option)} /><span>{option}</span></label>)}</div></details>{selectedModules.length > 0 && <div className="user-selected-modules">{selectedModules.map(item => <span key={item}>{item}</span>)}</div>}{selectedModules.length>0 && <div className="feedback-permissions">{selectedModules.map(name=><fieldset key={name}><legend>{name}</legend><details className="user-module-dropdown permission-dropdown"><summary aria-label={`Select permissions for ${name}`}><span>{(["view","edit","add"] as const).filter(action=>(permissions[name] || {view:true,edit:false,add:false})[action]).map(action=>action[0].toUpperCase()+action.slice(1)).join(" + ") || "No access"}</span><LocalIcon name="ChevronDown" size={18}/></summary><div className="user-module-options">{(["view","edit","add"] as const).map(action=><label key={action}><input type="checkbox" checked={(permissions[name] || {view:true,edit:false,add:false})[action]} onChange={event=>setPermissions(current=>{const grant=current[name] || {view:true,edit:false,add:false};const next={...grant,[action]:event.target.checked};if(action!=="view"&&event.target.checked)next.view=true;if(action==="view"&&!event.target.checked){next.edit=false;next.add=false}return {...current,[name]:next}})}/>{action[0].toUpperCase()+action.slice(1)}</label>)}</div></details></fieldset>)}</div>}{role === "Designer" && <FieldDescription>Saving applies these grants to the Designer demo persona in this browser. Modules without View access are hidden.</FieldDescription>}{errors.modules && <FieldError>{errors.modules}</FieldError>}</Field>
      </FieldGroup>
      <div className="form-actions"><Button type="submit"><LocalIcon name="Save" size={18} />{editing ? "Save changes" : "Create User"}</Button><Button type="button" variant="outline" onClick={() => { setAdding(false); setEditing(false); setRole(""); setSelectedModules([]); setErrors({}) }}>Cancel</Button></div>
    </form></CardContent></Card> : selected ? <Card className="user-detail-card"><CardHeader><CardTitle>User details</CardTitle><CardDescription>Information and module access saved in this browser. No live account is connected.</CardDescription></CardHeader><CardContent><dl className="info-list">
      {[
        ["Name", selected.name], ["User ID", selected.id], ["User Role", selected.role],
        [roleIdLabel(selected.role), selected.roleId], ["Email ID", selected.email], ["Mobile Number (WhatsApp)", selected.whatsapp],
        ["Modules", selected.modules.join(", ")], ["Permission Type", selected.permissionType], ["Module permissions", selected.modules.map(name=>name+": "+Object.entries(selected.permissions?.[name] || {view:true,edit:true,add:true}).filter(([,enabled])=>enabled).map(([action])=>action).join(" / ")).join(", ")],
      ].map(([label, value]) => <div className="info-row" key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl></CardContent></Card> : <><div className="product-list-head"><div><h2>Users</h2><p>{users.length} {users.length === 1 ? "user" : "users"} · Demo records only</p></div></div><div className="user-list-toolbar"><label htmlFor="user-search">Search users</label><Input id="user-search" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Name, ID, role or email" /></div><div className="product-table-wrap"><table className="product-table user-table"><thead><tr><th scope="col">Name</th><th scope="col">User ID</th><th scope="col">User Role</th><th scope="col">Role-Specific ID</th><th scope="col">Email ID</th><th scope="col">Mobile Number (WhatsApp)</th><th scope="col">Modules</th><th scope="col">Permission Type</th></tr></thead><tbody>{filtered.map(user => <tr key={user.id} tabIndex={0} aria-label={`View details for ${user.name}`} onClick={() => openUser(user.id)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openUser(user.id) } }}><td><strong>{user.name}</strong></td><td>{user.id}</td><td>{user.role}</td><td><span className="user-role-id"><small>{roleIdLabel(user.role)}</small>{user.roleId}</span></td><td>{user.email}</td><td>{user.whatsapp}</td><td>{user.modules.join(", ")}</td><td>{user.permissionType}</td></tr>)}</tbody></table>{!filtered.length && <div className="user-empty">{query ? "No users match this search." : "No users yet. Add the first user."}</div>}</div></>}
  </section>
}
