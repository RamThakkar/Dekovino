import { appLinks } from "@dekovino/portal-kit/app-links"
import { completeDemoOrder } from "@dekovino/portal-kit/demo-records"
import { FeedbackTable } from "@dekovino/portal-kit/FeedbackTable"
import { FileUpload } from "@dekovino/portal-kit/FileUpload"
import { PartnerConsole } from "@dekovino/portal-kit/PartnerConsole"
import { EcatalogueConsole, CommercialConsole } from "@dekovino/portal-kit/CommercialConsole"
import { useLocalData, type DemoNotice } from "@dekovino/portal-kit/feedback-state"
import { AccountMenu } from "@dekovino/portal-kit/AccountMenu"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react"
import { LocalIcon } from "@/components/local-icon"
import { useTheme } from "@/components/theme-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import { editable, fields, initialData, modules, primaryNavigation, productClients, type CollectionId, type DemoData, type ModuleId, type Notice, type Row } from "./data"
import { PaymentsPage } from "./payments-page"
import { BrandManagement } from "./brand-management"
import { UserManagement } from "./user-management"

import { CatalogueConsole } from "@dekovino/portal-kit/CatalogueConsole"

const storageKey = "dk-admin-demo-v1"
const productSeedKey = "dk-admin-products-workbook-v2"
const designerModules = ["Products", "Banners", "Discounts", "Custom designs", "Clients", "Dealers", "Orders", "Enquiries"]
const prefixes: Record<CollectionId, string> = { products: "PRD", banners: "BAN", offers: "OFF", ranges: "RNG", designs: "REQ", designers: "DSN", clients: "CLI", dealers: "DLR", enquiries: "ENQ", access: "ACC", orders: "ORD", packages: "PKG" }
const collectionCopy: Record<CollectionId, { singular: string; plural: string }> = {
  products: { singular: "product", plural: "products" }, banners: { singular: "banner", plural: "banners" },
  offers: { singular: "promo code", plural: "promo codes" }, ranges: { singular: "range item", plural: "range items" },
  designs: { singular: "design request", plural: "design requests" }, designers: { singular: "designer", plural: "designers" },
  clients: { singular: "client", plural: "clients" }, dealers: { singular: "dealer", plural: "dealers" },
  enquiries: { singular: "enquiry", plural: "enquiries" }, access: { singular: "dashboard grant", plural: "dashboard grants" },
  orders: { singular: "order", plural: "orders" }, packages: { singular: "package", plural: "packages" },
}

function readData(): DemoData {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || "null") as DemoData | null
    if (stored && Array.isArray(stored.orders) && Array.isArray(stored.products) && Array.isArray(stored.notifications)) {
      const previous = JSON.stringify(stored)
      const updated = previous
        .replaceAll("DEMO-", "SAMPLE-")
        .replaceAll("Demo Surface Co.", "Sample Surface Co.")
        .replaceAll("Demo Customer", "Sample Customer")
        .replaceAll("Demo Dealer", "Sample Dealer")
        .replaceAll("Demo Designer", "Sample Designer")
        .replaceAll("demo-banner.jpg", "sample-banner.jpg")
        .replaceAll("Fictional product record for the Admin preview.", "Sample laminate design for catalogue review.")
        .replaceAll("Fictional room upload", "Sample room image")
        .replaceAll("Fictional shop address", "Sample showroom address")
        .replaceAll('"terms":"Preview only"', '"terms":"Valid for the selected collection until the offer end date."')
        .replaceAll("ORD-001 is beyond the configured confirmation TAT.", "Order ORD-001 is overdue for dealer confirmation.")
      if (updated !== previous) localStorage.setItem(storageKey, updated)
      const restored = JSON.parse(updated) as DemoData
      if (!localStorage.getItem(productSeedKey)) {
        const seen = new Set(restored.products.map(product => product.designId))
        const additions = initialData.products.filter(product => product.designId.startsWith("ALP-") && !seen.has(product.designId))
        const usedIds = new Set(restored.products.map(product => product.id))
        let nextId = Math.max(2, ...restored.products.map(product => Number(product.id.split("-").at(-1)) || 0)) + 1
        restored.products.push(...additions.map(product => {
          if (!usedIds.has(product.id)) { usedIds.add(product.id); return structuredClone(product) }
          const copy = { ...product, id: `PRD-${String(nextId++).padStart(3, "0")}` }; usedIds.add(copy.id); return copy
        }))
        localStorage.setItem(productSeedKey, "loaded")
      }
      restored.orders = restored.orders.map(row => ({...row, dealerMobile: row.dealerMobile || (row.route === "Direct" ? "Not applicable" : restored.dealers.find(d=>d.name===row.dealer)?.mobile || "Not provided"), brandName: row.brandName || "Not provided", deliveryAddress: row.deliveryAddress || "Not provided", currentOrderStatus: row.currentOrderStatus || "Order placed"}));
      restored.orders = restored.orders.map(completeDemoOrder);
      return { ...restored, ranges: Array.isArray(stored.ranges) ? stored.ranges : structuredClone(initialData.ranges), users: Array.isArray(stored.users) ? stored.users : structuredClone(initialData.users) }
    }
  } catch { /* Reset corrupt preview data to the fictional scenario. */ }
  localStorage.setItem(productSeedKey, "loaded")
  const fresh = structuredClone(initialData); fresh.orders = fresh.orders.map(row=>({...row,dealerMobile:row.route === "Direct" ? "Not applicable" : fresh.dealers.find(d=>d.name===row.dealer)?.mobile || "Not provided",brandName:"Not provided",deliveryAddress:"Not provided",currentOrderStatus:"Order placed"})); fresh.orders = fresh.orders.map(completeDemoOrder); return fresh
}

function currentModule(): ModuleId {
  const id = location.hash.replace(/^#/, "").split("?")[0] as ModuleId
  return modules.some(module => module.id === id) ? id : "overview"
}


function collectionFor(id: ModuleId): CollectionId | null {
  if (id === "onboard-clients") return "clients"
  if (id === "overview" || id === "users" || id === "notifications" || id === "payments" || id === "brand-management" || id === "catalogues") return null
  return id
}

function idFor(kind: CollectionId, rows: Row[]) {
  const max = rows.reduce((n, row) => Math.max(n, Number(row.id.split("-").at(-1)) || 0), 0)
  return `${prefixes[kind]}-${String(max + 1).padStart(3, "0")}`
}

function visibleStatus(row: Row, kind: CollectionId) {
  if (kind === "banners" && row.expiry && row.expiry < new Date().toISOString().slice(0, 10)) return "Expired"
  return row.status || "Draft"
}

function Status({ value }: { value: string }) {
  const variant = /overdue|expired|revoked|failed/i.test(value) ? "destructive" : /active|completed|done/i.test(value) ? "secondary" : "outline"
  return <Badge variant={variant}>{value}</Badge>
}

function ActionIcon({ name }: { name: string }) { return <LocalIcon name={name} size={18} data-icon="inline-start" /> }

function SectionHeading({ eyebrow, title, description, action, onBack, backLabel }: { eyebrow: string; title: string; description: string; action?: ReactNode; onBack?: () => void; backLabel?: string }) {
  return <div className="section-heading"><div><p className="eyebrow">{eyebrow}</p><ModuleTitle Icon={LocalIcon} onBack={onBack || (currentModule() === "overview" ? undefined : () => { location.hash = "overview" })} label={backLabel || "Back to dashboard"}>{title}</ModuleTitle><p>{description}</p></div>{action}</div>
}

function RecordForm({ kind, record, defaults, onSave, onCancel, title }: { kind: CollectionId; record?: Row; defaults?: Row; onSave: (row: Row) => void; onCancel: () => void; title?: string }) {
  const [error, setError] = useState("")
  const [fileNames, setFileNames] = useState<Record<string, string>>({})
  const [modulesGranted, setModulesGranted] = useState<string[]>(() => record?.modules?.split(",").map(value => value.trim()).filter(Boolean) || ["Custom designs"])
  const config = fields[kind] || []

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    const values: Row = { ...(record || defaults || { id: "" }) }
    const form = new FormData(event.currentTarget)
    for (const field of config) {
      if (field.key === "modules") {
        values.modules = modulesGranted.join(", ")
        continue
      }
      const entry = form.get(field.key)
      if (field.kind === "file") {
        if (entry instanceof File && entry.name) values[field.key] = entry.name
      } else values[field.key] = String(entry || "").trim()
      if (field.required && !values[field.key]) { setError(`${field.label} is required.`); return }
    }
    if (kind === "designers" && !modulesGranted.length) { setError("Select at least one module."); return }
    if (kind === "banners" && values.expiry && values.expiry < new Date().toISOString().slice(0, 10)) { setError("Choose an expiry date after today."); return }
    if (kind === "offers" && values.validTill && values.validTill < new Date().toISOString().slice(0, 10)) { setError("Choose an offer end date after today."); return }
    if (kind === "packages" && (Number(values.price) <= 0 || Number(values.days) <= 0)) { setError("Enter a price and validity period greater than zero."); return }
    if (kind === "products") {
      if (values.discount === "Yes" && (!values.discountType || !values.discountValue || Number(values.discountValue) <= 0 || values.discountType === "Percentage" && Number(values.discountValue) > 100)) { setError("Choose a discount type and enter a valid value."); return }
      if (values.discount !== "Yes") { values.discountType = ""; values.discountValue = "" }
      const client = productClients.find(item => item.name.toLowerCase() === values.client.toLowerCase())
      if (client) values.clientId = client.id
      else if (values.client !== (record || defaults)?.client && values.clientId === (record || defaults)?.clientId) values.clientId = ""
    }
    onSave(values)
  }

  function showDatePicker(id: string) {
    const input = document.getElementById(id)
    if (!(input instanceof HTMLInputElement)) return
    if (typeof input.showPicker === "function") input.showPicker()
    else input.focus()
  }

  return <Card className="edit-card">
    <CardHeader>
      <CardTitle>{title || (record ? `Edit ${record.name}` : `Add ${collectionCopy[kind].singular}`)}</CardTitle>
      <CardDescription>Changes here are saved in this browser. They do not update live accounts or storefront content.</CardDescription>
    </CardHeader>
    <CardContent>
      <form id="record-form" onSubmit={submit}>
        <FieldGroup className="form-grid">
          {config.map(field => {
            if (field.key === "modules") return <FieldSet className="full-field" key={field.key}>
              <FieldLegend>Work area access</FieldLegend>
              <FieldDescription>Choose the areas this designer can open.</FieldDescription>
              <div className="module-choices">{designerModules.map(option => <label key={option} className="module-choice"><Checkbox checked={modulesGranted.includes(option)} onCheckedChange={checked => setModulesGranted(current => checked ? [...current, option] : current.filter(value => value !== option))} /><span>{option}</span></label>)}</div>
            </FieldSet>

            const id = `field-${field.key}`
            const fileName = fileNames[field.key] || record?.[field.key] || defaults?.[field.key]
            return <Field key={field.key} className={field.kind === "textarea" ? "full-field" : undefined} data-invalid={error === `${field.label} is required.` || undefined}>
              <FieldLabel htmlFor={id}>{field.label}{field.required ? " *" : ""}</FieldLabel>
              {field.kind === "textarea" ? <Textarea id={id} name={field.key} defaultValue={record?.[field.key] || defaults?.[field.key] || ""} required={field.required} aria-invalid={error === `${field.label} is required.`} />
                : field.kind === "select" ? <NativeSelect className="w-full" id={id} name={field.key} defaultValue={record?.[field.key] || defaults?.[field.key] || ""} required={field.required}><NativeSelectOption value="">Select an option</NativeSelectOption>{field.options?.map(option => <NativeSelectOption key={option} value={option}>{option}</NativeSelectOption>)}</NativeSelect>
                  : field.kind === "file" ? <>
                    <FileUpload Icon={LocalIcon} id={id} name={field.key} selectedName={fileName} placeholder="Attach an image" helper={fileName ? "Choose a different image" : "PNG, JPG or WebP"} accept="image/png,image/jpeg,image/webp" aria-describedby={`${id}-help`} onChange={event => setFileNames(current => ({ ...current, [field.key]: event.target.files?.[0]?.name || "" }))} />
                    <FieldDescription id={`${id}-help`}>Only the filename is saved in this browser. Image preview is pending.</FieldDescription>
                  </>
                    : field.kind === "date" ? <div className="date-control"><Input id={id} name={field.key} type="date" defaultValue={record?.[field.key] || defaults?.[field.key] || ""} required={field.required} aria-invalid={error === `${field.label} is required.`} /><button type="button" aria-label={`Choose ${field.label.toLowerCase()}`} onClick={() => showDatePicker(id)}><LocalIcon name="CalendarDays" size={18} /></button></div>
                      : <Input id={id} name={field.key} type={field.kind || "text"} defaultValue={record?.[field.key] || defaults?.[field.key] || ""} min={field.kind === "number" ? "0" : undefined} required={field.required} aria-invalid={error === `${field.label} is required.`} />}
            </Field>
          })}
        </FieldGroup>
        {error && <FieldError>{error}</FieldError>}
        <div className="form-actions"><Button type="submit"><ActionIcon name="Save" />{record ? "Save changes" : `Save ${collectionCopy[kind].singular}`}</Button><Button type="button" variant="outline" onClick={onCancel}>Cancel</Button></div>
      </form>
    </CardContent>
  </Card>
}

function InfoRow({ label, value }: { label: string; value: string }) { return <div className="info-row"><dt>{label}</dt><dd>{value || "—"}</dd></div> }

function recordSummary(row: Row) {
  const context = row.client || row.catalogue || row.customer || row.dashboard || row.type || row.employeeId
  return context ? `${row.id} · ${context}` : row.id
}

function EmptyList({ search, label = "records", actionLabel }: { search: boolean; label?: string; actionLabel?: string }) { return <Empty className="empty-result"><EmptyHeader><EmptyMedia variant="icon"><LocalIcon name={search ? "SearchX" : "Inbox"} size={18} /></EmptyMedia><EmptyTitle>{search ? "No matching results" : `No ${label.toLowerCase()} yet`}</EmptyTitle><EmptyDescription>{search ? "Try a different keyword or status." : actionLabel ? `Choose ${actionLabel} to create the first one.` : "New items will appear here when available."}</EmptyDescription></EmptyHeader></Empty> }

function csvCell(value: string) { return `"${value.replaceAll('"', '""')}"` }
function parseCSV(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let quoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '"' && quoted && text[i + 1] === '"') { cell += '"'; i++ }
    else if (char === '"') quoted = !quoted
    else if (char === "," && !quoted) { row.push(cell); cell = "" }
    else if ((char === "\n" || char === "\r") && !quoted) { if (char === "\r" && text[i + 1] === "\n") i++; row.push(cell); if (row.some(value => value.trim())) rows.push(row); row = []; cell = "" }
    else cell += char
  }
  row.push(cell); if (row.some(value => value.trim())) rows.push(row)
  if (quoted) throw new Error("The CSV contains an unclosed quoted value.")
  return rows
}

function App() {
  const [section, setSection] = useState<ModuleId>(currentModule)
  const [data, setData] = useState<DemoData>(readData)
  const [query, setQuery] = useState(() => sessionStorage.getItem("dk-admin-query-" + currentModule()) || "")
  const [statusFilter, setStatusFilter] = useState(() => sessionStorage.getItem("dk-admin-status-" + currentModule()) || "all")
  const [selectedId, selectRecord] = useState<string | null>(() => new URLSearchParams(location.hash.split("?")[1]).get("record"))
  function setSelectedId(id: string | null) { const [path, search] = location.hash.split("?"); const params = new URLSearchParams(search); if (id) params.set("record", id); else params.delete("record"); history.pushState(null, "", path + (params.size ? "?" + params : "")); selectRecord(id) }
  const [editing, setEditing] = useState<Row | "new" | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [mobileNav, setMobileNav] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem("dk-admin-sidebar-collapsed") === "true")
  const [subnavOpen, setSubnavOpen] = useState(false)
  const [message, setMessage] = useState("")
  const [orderRoute,setOrderRoute] = useState("Dealer")
  const [externalNotices] = useLocalData<DemoNotice[]>("dk-feedback-notifications-v1",()=>[])
  const allNotices = [...externalNotices,...data.notifications]
  const uploadRef = useRef<HTMLInputElement>(null)
  const { theme, setTheme } = useTheme()
  const module = modules.find(item => item.id === section) || modules[0]
  const collection = collectionFor(section)
  const secondaryPages = modules.filter(item => item.group === module.group && (module.group === "Platform" || module.group === "Clients" || module.group === "Users"))
  const rows = useMemo(() => collection ? data[collection] : [], [collection, data])
  const selected = rows.find(row => row.id === selectedId)
  const canEdit = collection && editable.includes(collection)
  const filtered = useMemo(() => rows.filter(row => {
    const matchesText = !query || Object.values(row).some(value => value.toLowerCase().includes(query.toLowerCase()))
    const matchesStatus = statusFilter === "all" || visibleStatus(row, collection!) === statusFilter
    return matchesText && matchesStatus && (collection !== "orders" || row.route === orderRoute)
  }), [rows, query, statusFilter, collection, orderRoute])
  const statuses = [...new Set(rows.map(row => visibleStatus(row, collection!)))]

  useEffect(() => { sessionStorage.setItem("dk-admin-query-" + section, query); sessionStorage.setItem("dk-admin-status-" + section, statusFilter) }, [query, statusFilter, section])
  useEffect(() => { localStorage.setItem(storageKey, JSON.stringify(data)) }, [data])
  useEffect(() => { localStorage.setItem("dk-admin-sidebar-collapsed", String(sidebarCollapsed)) }, [sidebarCollapsed])
  useEffect(() => {
    const update = () => { const id = currentModule(); setSection(id); selectRecord(new URLSearchParams(location.hash.split("?")[1]).get("record")); setEditing(null); setQuery(sessionStorage.getItem("dk-admin-query-" + id) || ""); setStatusFilter(sessionStorage.getItem("dk-admin-status-" + id) || "all"); setMobileNav(false); setSubnavOpen(false); setMessage("") }
    window.addEventListener("hashchange", update)
    window.addEventListener("popstate", update)
    return () => { window.removeEventListener("hashchange", update); window.removeEventListener("popstate", update) }
  }, [])

  function go(id: ModuleId) { window.history.pushState(null, "", `#${id}`); setSection(id); selectRecord(null); setEditing(null); setQuery(""); setStatusFilter("all"); setMobileNav(false); setSubnavOpen(false); setMessage(""); if (id === "users") window.dispatchEvent(new HashChangeEvent("hashchange")) }
  function flash(text: string) { setMessage(text); window.setTimeout(() => setMessage(""), 6000) }
  function notice(text: string, recipient: string) {
    const entry: Notice = { id: `N-${Date.now()}`, text, recipient, time: new Date().toLocaleString("en-IN") }
    setData(current => ({ ...current, notifications: [entry, ...current.notifications] }))
    flash(`Request logged for ${recipient}. No message was sent.`)
  }
  function save(row: Row) {
    if (!collection) return
    const key = collection
    const existing = data[key]
    const uniqueField = key === "products" ? "designId" : key === "designers" ? "employeeId" : key === "clients" ? "email" : key === "dealers" ? "mobile" : ""
    if (uniqueField && row[uniqueField] && existing.some(item => item.id !== row.id && item[uniqueField]?.toLowerCase() === row[uniqueField].toLowerCase())) { flash(`This ${uniqueField} is already used by another record.`); return null }
    const value: Row = { ...row, id: row.id || idFor(key, existing), status: row.status || (key === "banners" ? "Scheduled" : key === "offers" || key === "products" ? "Draft" : "Active") }
    setData(current => ({ ...current, [key]: row.id ? current[key].map(item => item.id === row.id ? value : item) : [value, ...current[key]] }))
    if (section === "onboard-clients") go("clients")
    setSelectedId(value.id); setEditing(null); flash(`${value.name} saved in this browser.`)
    return value
  }
  function remove(row: Row) {
    if (!collection) return
    const key = collection
    setData(current => ({ ...current, [key]: current[key].filter(item => item.id !== row.id) }))
    setSelectedId(null); setConfirmRemove(false); flash(`${row.name} removed from this workspace.`)
  }
  function toggleAccess(row: Row) {
    if (!collection) return
    const key = collection
    const next = row.status === "Revoked" ? "Active" : "Revoked"
    setData(current => ({ ...current, [key]: current[key].map(item => item.id === row.id ? { ...item, status: next } : item) }))
    flash(`${row.name} is now marked ${next.toLowerCase()} in this workspace.`)
  }
  function exportCSV() {
    if (!collection) return
    const keys = ["id", ...(fields[collection] || []).filter(field => field.kind !== "file").map(field => field.key), "status"]
    const csv = [keys.map(csvCell).join(","), ...rows.map(row => keys.map(key => csvCell(row[key] || "")).join(","))].join("\r\n")
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
    const link = document.createElement("a"); link.href = url; link.download = `sample-${collection}.csv`; link.click(); URL.revokeObjectURL(url)
    flash(`Downloaded ${rows.length} ${collection} ${rows.length === 1 ? "record" : "records"} as CSV.`)
  }
  async function importCSV(file: File) {
    if (collection !== "clients" && collection !== "dealers") return
    const key = collection
    try {
      const parsed = parseCSV(await file.text())
      const [headers, ...items] = parsed
      if (!headers?.includes("name") || !items.length) throw new Error("Add a name column and at least one data row to the CSV file.")
      if (items.length > 50) throw new Error("Import up to 50 rows at a time.")
      const created = items.map((cells, index) => {
        const value: Row = { id: `${prefixes[key]}-${String(Date.now() + index).slice(-7)}`, status: "Active" }
        headers.forEach((header, column) => { if ((fields[key] || []).some(field => field.key === header)) value[header] = cells[column]?.trim() || "" })
        const missing = (fields[key] || []).find(field => field.required && !value[field.key])
        if (missing) throw new Error(`Row ${index + 2} is missing ${missing.label}.`)
        return value
      })
      const identifier = key === "clients" ? "email" : "mobile"
      const identifiers = [...data[key], ...created].map(row => row[identifier]?.toLowerCase())
      if (new Set(identifiers).size !== identifiers.length) throw new Error(`Each ${identifier} must be unique. Check the file and existing records.`)
      setData(current => ({ ...current, [key]: [...created, ...current[key]] }))
      if (section === "onboard-clients") go("clients")
      flash(`Imported ${created.length} ${key} ${created.length === 1 ? "record" : "records"} into this browser.`)
    } catch (error) { flash(error instanceof Error ? error.message : "We couldn’t read this CSV file. Check its format and try again.") }
    if (uploadRef.current) uploadRef.current.value = ""
  }

  function detailActions(row: Row) {
    if (!collection) return null
    if (collection === "access") return <div className="action-stack"><Button onClick={() => notice(`${row.id}: dashboard password reset requested for ${row.name}.`, "Admin")}>Reset password</Button><Button variant="outline" onClick={()=>setEditing(row)}>Edit details</Button></div>
    if (collection === "orders") return <div className="action-stack"><label>Current Order Status<NativeSelect aria-label="Current Order Status" value={row.currentOrderStatus || "Order placed"} onChange={e=>{const value=e.target.value;setData(current=>({...current,orders:current.orders.map(x=>x.id===row.id?{...x,currentOrderStatus:value}:x)}))}}>{["Order placed","Order confirmed","Payment Done","Out for Delivery","Delivered"].map(s=><NativeSelectOption key={s}>{s}</NativeSelectOption>)}</NativeSelect></label><Button onClick={() => notice(`${row.id}: escalation requested for ${row.client}.`, "Client")}><ActionIcon name="ArrowUpRight" />Log client escalation</Button>{row.route === "Dealer" && <Button variant="outline" onClick={() => notice(`${row.id}: follow-up requested for ${row.dealer}.`, "Dealer")}>Log dealer follow-up</Button>}<Button variant="outline" onClick={() => notice(`${row.id}: customer follow-up requested.`, "Customer")}>Log customer follow-up</Button></div>
    if (collection === "designs") return <Button onClick={() => notice(`${row.id}: reminder requested for ${row.designer}.`, "Designer")}><ActionIcon name="BellRing" />Log designer reminder</Button>
    if (collection === "enquiries") return <p className="detail-note">The client replies to this enquiry and updates its status.</p>
    return <div className="action-stack"><Button onClick={() => setEditing(row)}><ActionIcon name="Pencil" />Edit details</Button>{["clients", "dealers", "designers"].includes(collection) && <><Button variant="outline" onClick={() => toggleAccess(row)}>{row.status === "Revoked" ? "Restore access" : "Revoke access"}</Button><Button variant="outline" onClick={() => notice(`${row.id}: password reset requested.`, row.name)}>Log reset request</Button>{collection === "clients" && <Button variant="outline" onClick={() => notice(`${row.id}: login email requested.`, row.name)}>Log login email request</Button>}</>}{confirmRemove ? <div className="remove-confirm"><p>Remove {row.name} from this workspace?</p><Button variant="destructive" onClick={() => remove(row)}>Remove {row.name}</Button><Button variant="outline" onClick={() => setConfirmRemove(false)}>Cancel</Button></div> : <Button variant="outline" onClick={() => setConfirmRemove(true)}>Remove record</Button>}</div>
  }

  function secondaryNavigation() {
    if (!secondaryPages.length) return null
    return <>
      <nav className="subnav-desktop" aria-label={`${module.group} pages`}>{secondaryPages.map(item => <a key={item.id} href={`#${item.id}`} aria-current={section === item.id ? "page" : undefined}>{item.label}</a>)}</nav>
      <div className="subnav-mobile"><button type="button" aria-expanded={subnavOpen} aria-controls="subnav-mobile-list" onClick={() => setSubnavOpen(!subnavOpen)}><span><small>{module.group} page</small><strong>{module.label}</strong></span><LocalIcon name="ChevronDown" size={18} /></button>{subnavOpen && <nav id="subnav-mobile-list" aria-label={`${module.group} pages`}>{secondaryPages.map(item => <a key={item.id} href={`#${item.id}`} aria-current={section === item.id ? "page" : undefined} onClick={() => setSubnavOpen(false)}>{item.label}</a>)}</nav>}</div>
    </>
  }

  function paymentsPage() {
    return <PaymentsPage orders={data.orders} packages={data.packages} onOpenOrders={() => go("orders")} onOpenOrder={id => { go("orders"); setSelectedId(id) }} onOpenPackages={() => go("packages")} />
  }

  function recordsPage() {
    if (!collection) return null
    const copy = collectionCopy[collection]
    const actionLabel = section === "clients" ? "Onboard client" : canEdit ? `Add ${copy.singular}` : undefined
    return <><SectionHeading eyebrow={module.group === "Platform" ? "Platform management" : module.group === "Clients" ? "Client management" : module.group} title={module.label} description={module.description} onBack={editing ? () => setEditing(null) : selected ? () => setSelectedId(null) : undefined} backLabel={editing ? "Back to record" : selected ? "Back to list" : undefined} action={section === "clients" ? <Button onClick={() => go("onboard-clients")}><ActionIcon name="Plus" />Onboard client</Button> : canEdit ? <Button onClick={() => { setEditing("new"); setSelectedId(null) }}><ActionIcon name="Plus" />Add {copy.singular}</Button> : undefined} />
      {collection === "orders" && <div className="feedback-console"><div className="feedback-tabs" role="group" aria-label="Order route">{["Dealer","Direct"].map(value=><Button key={value} variant="outline" aria-pressed={orderRoute===value} onClick={()=>{setOrderRoute(value);setSelectedId(null);setStatusFilter("all")}}>{value}</Button>)}</div></div>}{collection === "offers" && <p className="module-note">Promo codes saved here do not affect checkout prices. Eligibility and stacking rules are still being defined.</p>}
      {editing ? <RecordForm key={`${collection}-${editing === "new" ? "new" : editing.id}`} kind={collection} record={editing === "new" ? undefined : editing} onSave={save} onCancel={() => setEditing(null)} /> : <div className="content-grid"><Card className="list-card"><CardHeader><CardTitle>{module.label}</CardTitle><CardDescription>{rows.length} {rows.length === 1 ? copy.singular : copy.plural} · Select a row to view details</CardDescription></CardHeader><CardContent><FieldGroup className="list-filters"><Field><FieldLabel htmlFor="record-search">Search {copy.plural}</FieldLabel><Input id="record-search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by name or ID" /></Field><Field><FieldLabel htmlFor="status-filter">Status</FieldLabel><NativeSelect className="w-full" id="status-filter" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><NativeSelectOption value="all">All statuses</NativeSelectOption>{statuses.map(status => <NativeSelectOption key={status} value={status}>{status}</NativeSelectOption>)}</NativeSelect></Field></FieldGroup>{collection === "clients" && <div className="csv-actions"><Button variant="outline" size="sm" onClick={exportCSV}><ActionIcon name="Download" />Export clients</Button></div>}{collection === "dealers" && <div className="csv-actions"><input className="sr-only" ref={uploadRef} type="file" accept=".csv,text/csv" aria-label="Import dealers CSV" onChange={event => { const file = event.target.files?.[0]; if (file) void importCSV(file) }} /><Button variant="outline" size="sm" onClick={() => uploadRef.current?.click()}><ActionIcon name="Upload" />Import dealers</Button><Button variant="outline" size="sm" onClick={exportCSV}><ActionIcon name="Download" />Export dealers</Button></div>}{collection === "designs" ? <FeedbackTable rows={filtered} Icon={LocalIcon} label="Custom design requests" initialSort="raised" initialDirection="desc" onOpen={row=>{setSelectedId(row.id);setConfirmRemove(false)}} columns={[
        {key:"name",label:"Request",value:row=>row.name || row.id},
        {key:"id",label:"Request ID",value:row=>row.id},
        {key:"customer",label:"Customer",value:row=>row.customer || ""},
        {key:"raised",label:"Raised on",value:row=>row.raised || ""},
        {key:"status",label:"Status",value:row=>visibleStatus(row,collection)},
      ]}/> : filtered.length ? <div className="record-list" role="list">{filtered.map(row => <button type="button" role="listitem" className="record-row" data-selected={selectedId === row.id} key={row.id} onClick={() => { setSelectedId(row.id); setConfirmRemove(false) }}><span className="row-main"><strong>{row.name || row.id}</strong><small>{recordSummary(row)}</small></span><Status value={visibleStatus(row, collection)} /><LocalIcon name="ChevronRight" size={18} /></button>)}</div> : <EmptyList search={!!query || statusFilter !== "all"} label={copy.plural} actionLabel={actionLabel} />}</CardContent></Card>{selected ? <Card className="detail-card"><CardHeader><CardTitle>{selected.name}</CardTitle><CardDescription>{selected.id}</CardDescription><CardAction><Button variant="ghost" size="icon-sm" aria-label="Close detail" onClick={() => setSelectedId(null)}><LocalIcon name="X" size={18} /></Button></CardAction></CardHeader><CardContent><Status value={visibleStatus(selected, collection)} /><Separator className="my-5" /><dl className="info-list">{Object.entries(selected).filter(([key]) => !["id", "name", "status"].includes(key)).map(([key, value]) => <InfoRow key={key} label={(fields[collection] || []).find(field => field.key === key)?.label || (key === "tat" ? "TAT" : key === "raised" ? "Raised on" : key === "total" ? "Total Amount" : key === "dealerMobile" ? "Dealer Mobile No." : key === "brandName" ? "Brand Name" : key === "deliveryAddress" ? "Delivery address" : key.replace(/([A-Z])/g, " $1"))} value={value} />)}</dl></CardContent><CardFooter>{detailActions(selected)}</CardFooter></Card> : <Card className="detail-card placeholder-detail"><CardHeader><CardTitle>Details</CardTitle><CardDescription>Choose a row to review its information and actions.</CardDescription></CardHeader><CardContent><Empty><EmptyHeader><EmptyMedia variant="icon"><LocalIcon name="MousePointerClick" size={18} /></EmptyMedia><EmptyTitle>Select a row</EmptyTitle><EmptyDescription>Its details will appear here.</EmptyDescription></EmptyHeader></Empty></CardContent></Card>}</div>}</>
  }

  function overview() {
    const metrics = [
      { label: "Orders awaiting action", value: data.orders.filter(row => row.status.startsWith("Awaiting")).length, icon: "ShoppingBag", section: "orders" as ModuleId },
      { label: "Open enquiries", value: data.enquiries.filter(row => row.status !== "Closed").length, icon: "MessageSquareText", section: "enquiries" as ModuleId },
      { label: "Design requests", value: data.designs.length, icon: "ScanEye", section: "designs" as ModuleId },
      { label: "Pending Dealer activation", value: data.dealers.filter(row => row.status === "Pending activation").length, icon: "Store", section: "dealers" as ModuleId },
    ]
    return <><SectionHeading eyebrow="Admin workspace" title="Overview" description="Review the work that needs attention across orders, enquiries and design requests." action={<Button variant="outline" onClick={() => { setData(structuredClone(initialData)); flash("Sample data restored in this browser.") }}><ActionIcon name="RotateCcw" />Reset sample data</Button>} /><div className="metric-grid">{metrics.map(metric => <Card key={metric.label} className="metric-card"><CardHeader><CardDescription>{metric.label}</CardDescription><CardAction><LocalIcon name={metric.icon} size={19} /></CardAction></CardHeader><CardContent><p className="metric-value">{metric.value.toString().padStart(2, "0")}</p></CardContent><CardFooter><Button variant="link" onClick={() => go(metric.section)}>View details <LocalIcon name="ArrowRight" size={16} data-icon="inline-end" /></Button></CardFooter></Card>)}</div><div className="overview-grid"><Card><CardHeader><CardTitle>Needs attention</CardTitle><CardDescription>Follow up on overdue work and open requests.</CardDescription></CardHeader><CardContent className="attention-list"><button onClick={() => { go("orders"); setSelectedId("ORD-001") }}><span className="attention-mark"><LocalIcon name="Clock3" size={18} /></span><span><strong>Dealer order overdue</strong><small>ORD-001 · Sample Dealer · Follow up with the dealer or client</small></span><Badge variant="destructive">Overdue</Badge></button><button onClick={() => { go("designs"); setSelectedId("REQ-001") }}><span className="attention-mark"><LocalIcon name="ScanEye" size={18} /></span><span><strong>Design request in progress</strong><small>REQ-001 · Assigned to Sample Designer</small></span><Badge variant="outline">Review</Badge></button><button onClick={() => { go("enquiries"); setSelectedId("ENQ-001") }}><span className="attention-mark"><LocalIcon name="MessageSquareText" size={18} /></span><span><strong>Enquiry awaiting Client</strong><small>ENQ-001 · Sample Surface Co.</small></span><Badge variant="outline">Monitor</Badge></button></CardContent></Card><Card><CardHeader><CardTitle>Manage the platform</CardTitle><CardDescription>Keep catalogues, access and offers up to date.</CardDescription></CardHeader><CardContent className="setup-links">{[{ title: "Product catalogue", text: "Designs, finishes and imagery", id: "products" as ModuleId, icon: "PanelsTopLeft" }, { title: "People and access", text: "Clients, Dealers and Designers", id: "clients" as ModuleId, icon: "UsersRound" }, { title: "Offers and packages", text: "Promotions and premium service prices", id: "offers" as ModuleId, icon: "BadgePercent" }].map(item => <button key={item.id} onClick={() => go(item.id)}><LocalIcon name={item.icon} size={20} /><span><strong>{item.title}</strong><small>{item.text}</small></span><LocalIcon name="ArrowUpRight" size={17} /></button>)}</CardContent></Card></div></>
  }

  function notifications() {
    return <><SectionHeading eyebrow="Admin workspace" title="Notifications" description="Review order alerts and follow-up requests recorded in this workspace." /><Card><CardHeader><CardTitle>Recent activity</CardTitle><CardDescription>{allNotices.length} {allNotices.length === 1 ? "item" : "items"} recorded</CardDescription></CardHeader><CardContent>{allNotices.length ? <div className="notice-list">{allNotices.map(item => <article key={item.id}><span className="attention-mark"><LocalIcon name="Bell" size={17} /></span><div><strong>{item.text}</strong><small>For: {item.recipient} · {item.time}</small></div></article>)}</div> : <EmptyList search={false} label="notifications" />}</CardContent></Card></>
  }

  function productsPage() { return <CatalogueConsole key="products" kind="products" Icon={LocalIcon} defaultView="list" /> }

  return <div className="admin-layout" data-sidebar-collapsed={sidebarCollapsed}>
    <a className="skip-link" href="#main" onClick={event => { event.preventDefault(); document.getElementById("main")?.focus() }}>Skip to main content</a>
    <aside className="sidebar" id="admin-sidebar" data-open={mobileNav}>
      <div className="sidebar-brand"><img src="./assets/logo.png" alt="DEKOVINO" /><Badge variant="outline">ADMIN</Badge><Button variant="ghost" size="icon-sm" className="sidebar-toggle" aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} aria-controls="admin-sidebar" aria-expanded={!sidebarCollapsed} onClick={() => setSidebarCollapsed(!sidebarCollapsed)}><LocalIcon name={sidebarCollapsed ? "PanelLeftOpen" : "PanelLeftClose"} size={18} /></Button></div>
      <div className="sidebar-caption">Admin workspace</div>
      <nav aria-label="Admin categories" className="primary-nav">
        <button type="button" aria-label={sidebarCollapsed ? "Overview" : undefined} title={sidebarCollapsed ? "Overview" : undefined} aria-current={section === "overview" ? "page" : undefined} onClick={() => go("overview")}><LocalIcon name="LayoutDashboard" size={19} /><span>Overview</span></button>
        <div className="primary-nav-divider" />
        {primaryNavigation.map(item => <button type="button" key={item.label} aria-label={sidebarCollapsed ? item.label : undefined} title={sidebarCollapsed ? item.label : undefined} aria-current={module.group === item.label ? "page" : undefined} onClick={() => go(item.landing)}><LocalIcon name={item.icon} size={19} /><span>{item.label}</span></button>)}
      </nav>

    </aside>
    <div className="main-column">
      <header className="topbar">
        <div className="topbar-left"><Button variant="ghost" size="icon" className="mobile-menu" aria-label={mobileNav ? "Close category menu" : "Open category menu"} onClick={() => setMobileNav(!mobileNav)}><LocalIcon name={mobileNav ? "X" : "Menu"} size={20} /></Button><div><small>DEKOVINO / ADMIN</small><strong>{module.group === "Workspace" || module.group === "Notifications" || module.group === module.label ? module.label : `${module.group} / ${module.label}`}</strong></div></div>
        <div className="topbar-actions"><Button variant="ghost" size="icon" className="notification-trigger" aria-label={`Notifications, ${allNotices.length} items`} aria-current={section === "notifications" ? "page" : undefined} onClick={() => go("notifications")}><LocalIcon name="Bell" size={19} />{allNotices.length > 0 && <span className="notification-count">{allNotices.length}</span>}</Button><Button variant="ghost" size="icon" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}><LocalIcon name={theme === "dark" ? "Sun" : "Moon"} size={19} /></Button><details className="persona-switch"><summary><span>View as: <strong>Admin</strong></span><LocalIcon name="ChevronDown" size={16} /></summary><div className="persona-menu"><a href={appLinks.customer}>Customer</a><a href="./" aria-current="page">Admin</a><a href={appLinks.designer}>Designer</a><a href={appLinks.client}>Client</a><a href={appLinks.dealer}>Dealer</a></div></details><AccountMenu name="Platform administrator" role="Admin" Icon={LocalIcon} onSignOut={() => location.assign("../index.html#home")} /></div>
      </header>
      <main id="main" className="main-content" tabIndex={-1}>
        {message && <div className="feedback" role="status"><LocalIcon name="CircleCheck" size={18} /><span>{message}</span><Button variant="ghost" size="icon-sm" aria-label="Dismiss message" onClick={() => setMessage("")}><LocalIcon name="X" size={16} /></Button></div>}
        {secondaryNavigation()}
        {section === "overview" ? overview() : section === "users" ? <UserManagement users={data.users} onCreate={user => setData(current => ({ ...current, users: [user, ...current.users] }))} onUpdate={user => setData(current => ({ ...current, users: current.users.map(item => item.id === user.id ? user : item) }))} /> : section === "notifications" ? notifications() : section === "payments" ? paymentsPage() : section === "onboard-clients" ? <PartnerConsole key="onboard" kind="clients" Icon={LocalIcon} onboard /> : section === "clients" || section === "dealers" ? <PartnerConsole key={section} kind={section} Icon={LocalIcon} /> : section === "catalogues" ? <EcatalogueConsole Icon={LocalIcon}/> : section === "offers" || section === "ranges" ? <CommercialConsole key={section} kind={section} Icon={LocalIcon}/> : section === "brand-management" ? <BrandManagement clients={[...productClients, ...data.clients.filter(item => item.name !== "Sample Surface Co." && !productClients.some(seed => seed.name === item.name))]} products={data.products} /> : section === "products" ? productsPage() : section === "banners" ? <CatalogueConsole key="banners" kind="banners" Icon={LocalIcon} /> : recordsPage()}
      </main>
    </div>
    {mobileNav && <button className="nav-backdrop" aria-label="Close category menu" onClick={() => setMobileNav(false)} />}
  </div>
}

export default App
