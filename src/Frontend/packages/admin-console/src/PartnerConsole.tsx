import {
  useBrands,
  useClient,
  useClients,
  useDealer,
  useDealers,
  useLogRequest,
  usePartnerMutation,
  type ClientDetail,
  type ClientImportRow,
  type ClientSummary,
  type DealerDetail,
  type DealerImportRow,
  type DealerSummary,
  type PartnerStatus,
  ApiError,
  trackActivity,
} from "@dekovino/api-client"
import type { UseQueryResult } from "@tanstack/react-query"
import { FILE_RULES, QueryState, fileProblem, isEmail, isGstin, isPhone, isPincode, passwordProblem, formError, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { downloadCSV, parseCSV } from "@dekovino/portal-kit/csv"
import { FeedbackTable } from "@dekovino/portal-kit/FeedbackTable"
import { FileUpload } from "@dekovino/portal-kit/FileUpload"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import { PasswordInput } from "@dekovino/portal-kit/PasswordInput"
import { ProofViewer } from "@dekovino/portal-kit/ProofViewer"
import { RecordActions } from "@dekovino/portal-kit/RecordActions"
import { RecordToolbar } from "@dekovino/portal-kit/RecordToolbar"
import "@dekovino/portal-kit/catalogue-console.css"
import "@dekovino/portal-kit/feedback.css"
import "./admin-console.css"
import { useEffect, useState, type FormEvent } from "react"
import { can } from "./permissions"
import { AccessRestricted, BrandChips, ClientDirectory, Facts, InputError, ListPager, brandSummary, hashParams, list, optional, text, today, tomorrow, endDateMin, defaultEndDate, csvDate, useClientBrands, useRun, type IconType, useClearOnChange, savedText, deletedText } from "./shared"

type Kind = "clients" | "dealers"
type Detail = ClientDetail | DealerDetail
type Action = "" | "renew" | "password" | "remove"

export interface PartnerConsoleProps {
  kind: Kind
  Icon: IconType
  /** Shown in the eyebrow: whose app this is. */
  area?: "Admin" | "Designer"
  /** Open straight on the "Onboard client" form. */
  onboard?: boolean
}

const statusLabels: Record<PartnerStatus, string> = { PendingActivation: "Pending activation", Active: "Active", Revoked: "Revoked" }
const statusOf = (row: { status: PartnerStatus; isAccessExpired: boolean }) =>
  row.status === "Active" && row.isAccessExpired ? "Access expired" : statusLabels[row.status]

// The import sheets: the columns people fill in, and what each becomes in the API request.
const clientColumns = ["name", "email", "gst", "enquiryMobile", "salesMobile", "onboarded", "validTill"]
const dealerColumns = ["name", "brand", "mobile", "email", "code", "address", "gst", "pincodes", "onboarded", "validTill"]
const MAX_IMPORT_ROWS = 50

/** The file's text (FileReader works in every browser and in the test DOM). */
function readText(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ""))
    reader.onerror = () => reject(new InputError("The file could not be read."))
    reader.readAsText(file)
  })
}

/** A chosen file from a form field (an empty file input gives an empty File, or nothing). */
const chosenFile = (value: FormDataEntryValue | null): File | null => value && typeof value !== "string" && value.size ? value : null

/** What the import file calls each field, for the error messages. */
const importFieldNames: Record<string, string> = {
  name: "Name", email: "Email", gst: "GST number", enquirymobile: "Enquiry mobile", salesmobile: "Sales mobile", mobile: "Mobile", onboardedon: "Onboarded date", accessvalidtill: "Valid till date",
  brands: "Brand", servicepincodes: "Service pincodes", referencecode: "Dealer code", address: "Address",
}

/**
 * The API reports an import problem as "rows[1].gst: Enter the GST number."; the person who made the file
 * needs "Row 3 (Acme): GST number must be a valid 15-character GSTIN, for example 24AAACC1206D1ZM." instead.
 * Row numbers count the header as row 1, as in a spreadsheet.
 */
function importProblems(error: unknown, rows: Record<string, string>[]): never {
  if (!(error instanceof ApiError) || !error.validationErrors) throw error
  const lines: string[] = []
  for (const [key, messages] of Object.entries(error.validationErrors)) {
    const match = /^rows\[(\d+)\]\.(\w+)$/i.exec(key)
    if (!match) {
      for (const message of messages) {
        if (/email may appear only once/i.test(message)) {
          const seen = new Map<string, number[]>()
          rows.forEach((row, index) => { const email = row.email?.toLowerCase(); if (email) seen.set(email, [...(seen.get(email) ?? []), index + 2]) })
          for (const [email, at] of seen) if (at.length > 1) lines.push(`The email ${email} is used in rows ${at.join(" and ")}. Each email may appear only once in the file.`)
        } else lines.push(message)
      }
      continue
    }
    const index = Number(match[1])
    const field = match[2]!.toLowerCase()
    const who = `Row ${index + 2} (${rows[index]?.name || "no name"})`
    for (const message of messages) {
      lines.push(field === "gst"
        ? `${who}: GST number must be a valid 15-character GSTIN, for example 24AAACC1206D1ZM.`
        : `${who}: ${importFieldNames[field] ?? match[2]}: ${message}`)
    }
  }
  throw new InputError(lines.length ? lines.join(" ") : formError(error))
}

function readSheet(text: string, columns: string[]): Record<string, string>[] {
  const [headers, ...rows] = parseCSV(text)
  if (!headers?.includes("name") || !rows.length) throw new InputError("Include a header row with a name column, and at least one data row.")
  if (rows.length > MAX_IMPORT_ROWS) throw new InputError(`Import up to ${MAX_IMPORT_ROWS} rows at a time.`)
  return rows.map(cells => Object.fromEntries(columns.map(column => [column, cells[headers.indexOf(column)]?.trim() ?? ""])))
}

/**
 * Client and dealer management on the API: list, search, onboard (with the ID proof and the
 * first password), edit, renew, revoke and restore access, set the password, remove, and
 * CSV import and export. Shared by the Super Admin and designer apps; what a user may do
 * follows their SuperAdmin.Clients.* and SuperAdmin.Dealers.* permissions.
 */
export function PartnerConsole({ kind, Icon, area = "Admin", onboard = false }: PartnerConsoleProps) {
  const api = useApi()
  const { run, error, setError } = useRun()
  const { user } = useSession()
  const permissionArea = kind === "clients" ? "Clients" : "Dealers"
  const canView = can(user, permissionArea)
  const canAdd = can(user, permissionArea, "Add")
  const canEdit = can(user, permissionArea, "Edit")
  // "Log … request" goes to Notifications (configured request kinds); nothing is sent yet.
  const logRequest = useLogRequest(api.notifications)
  const canLog = can(user, "Notifications", "Add")

  const [clientId, setClientId] = useState(() => hashParams().get("client") ?? "")
  const [selected, setSelected] = useState(() => hashParams().get("record") ?? "")
  const [editing, setEditing] = useState<Detail | "new" | null>(onboard ? "new" : null)
  useClearOnChange(setError, selected, editing)
  const [statusLabel, setStatusLabel] = useState("all")
  const [action, setAction] = useState<Action>("")

  const status = (Object.keys(statusLabels) as PartnerStatus[]).find(key => statusLabels[key] === statusLabel)
  const listPage = useListPage({ resetOn: [statusLabel, clientId] })
  const filters = { search: listPage.search, ...(status ? { status } : {}) }
  const search = { ...filters, ...listPage.page }
  const clients = useClients(api.partners, search)
  const dealers = useDealers(api.partners, kind === "dealers" ? clientId || undefined : undefined, search)
  const client = useClient(api.partners, kind === "dealers" && clientId ? clientId : kind === "clients" ? selected || undefined : undefined)
  const dealer = useDealer(api.partners, kind === "dealers" ? selected || undefined : undefined)
  // One of the two detail queries, by kind; both resolve to a Detail.
  const detailQuery = (kind === "clients" ? client : dealer) as UseQueryResult<Detail>
  const detail: Detail | undefined = selected ? detailQuery.data : undefined
  const owner = kind === "dealers" ? client.data : undefined

  useEffect(() => {
    const sync = () => {
      const params = hashParams()
      setClientId(params.get("client") ?? "")
      setSelected(params.get("record") ?? "")
      setEditing(onboard ? "new" : null)
      setAction("")
      listPage.setQuery("")
      setStatusLabel("all")
      setError("")
    }
    addEventListener("hashchange", sync)
    addEventListener("popstate", sync)
    return () => { removeEventListener("hashchange", sync); removeEventListener("popstate", sync) }
  }, [onboard])

  function navigate(nextClient = "", nextRecord = "") {
    const params = new URLSearchParams()
    if (nextClient) params.set("client", nextClient)
    if (nextRecord) params.set("record", nextRecord)
    history.pushState(null, "", `#${kind}${params.size ? `?${params}` : ""}`)
    setClientId(nextClient)
    setSelected(nextRecord)
    setEditing(null)
    setAction("")
    listPage.setQuery("")
    setStatusLabel("all")
    setError("")
  }

  function back() {
    if (editing) {
      setEditing(null)
      if (onboard) location.hash = "clients"
    } else if (selected) navigate(clientId)
    else if (clientId) navigate()
    else location.hash = "overview"
  }

  // ---- Changes (every one refreshes the lists and the overview) ----
  const save = usePartnerMutation(async ({ form, previous }: { form: FormData; previous: Detail | null }) => {
    const proof = chosenFile(form.get("idProof"))
    const purpose = kind === "clients" ? "client-id-proof" : "dealer-id-proof"
    const idProofUploadKey = proof ? await api.files.upload(purpose, proof) : null
    const dates = { onboardedOn: text(form, "onboarded"), accessValidTill: optional(text(form, "validTill")) }
    const password = optional(String(form.get("password") ?? ""))
    if (kind === "clients") {
      const input = {
        name: text(form, "name"), email: text(form, "email"), gst: optional(text(form, "gst")),
        enquiryMobile: optional(text(form, "enquiryMobile")), salesMobile: optional(text(form, "salesMobile")), ...dates, idProofUploadKey,
      }
      return previous ? api.partners.updateClient(previous.id, input) : api.partners.onboardClient({ ...input, password })
    }
    const input = {
      name: text(form, "name"), mobile: text(form, "mobile"), email: optional(text(form, "email")), referenceCode: optional(text(form, "code")),
      address: optional(text(form, "address")), gst: optional(text(form, "gst")), brandIds: form.getAll("brandIds").map(String),
      servicePincodes: list(text(form, "pincodes"), /[\s,;]+/), ...dates, idProofUploadKey,
    }
    return previous ? api.partners.updateDealer(previous.id, input) : api.partners.onboardDealer(clientId, { ...input, password })
  })
  const renew = usePartnerMutation(({ id, date }: { id: string; date: string }) =>
    kind === "clients" ? api.partners.renewClient(id, date) : api.partners.renewDealer(id, date))
  const access = usePartnerMutation(({ id, revoke }: { id: string; revoke: boolean }) =>
    kind === "clients" ? (revoke ? api.partners.revokeClient(id) : api.partners.restoreClient(id)) : revoke ? api.partners.revokeDealer(id) : api.partners.restoreDealer(id))
  const setPassword = usePartnerMutation(({ id, password }: { id: string; password: string }) =>
    kind === "clients" ? api.partners.setClientPassword(id, password) : api.partners.setDealerPassword(id, password))
  const remove = usePartnerMutation((id: string) => (kind === "clients" ? api.partners.removeClient(id) : api.partners.removeDealer(id)))
  const importRows = usePartnerMutation(async (file: File) => {
    const rows = readSheet(await readText(file), kind === "clients" ? clientColumns : dealerColumns)
    const dates = (row: Record<string, string>, index: number) => ({ onboardedOn: csvDate(row.onboarded, index + 2, "onboarded"), accessValidTill: csvDate(row.validTill, index + 2, "validTill") })
    // The waiting screen shows "Importing 12 clients" until the API answers.
    const label = `Importing ${rows.length} ${kind === "clients" ? (rows.length === 1 ? "client" : "clients") : (rows.length === 1 ? "dealer" : "dealers")}`
    if (kind === "clients") {
      return trackActivity(label, () => api.partners.importClients(rows.map((row, index): ClientImportRow => ({
        name: row.name, email: row.email, gst: optional(row.gst), enquiryMobile: optional(row.enquiryMobile), salesMobile: optional(row.salesMobile), ...dates(row, index),
      }))).catch(error => importProblems(error, rows)))
    }
    return trackActivity(label, () => api.partners.importDealers(clientId, rows.map((row, index): DealerImportRow => ({
      name: row.name, brands: list(row.brand, /[;,]/), mobile: row.mobile, email: optional(row.email), referenceCode: optional(row.code),
      address: optional(row.address), gst: optional(row.gst), servicePincodes: list(row.pincodes, /[\s,;]+/), ...dates(row, index),
    }))).catch(error => importProblems(error, rows)))
  })
  const busy = save.isPending || renew.isPending || access.isPending || setPassword.isPending || remove.isPending || importRows.isPending

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const previous = editing && editing !== "new" ? editing : null
    const problem = partnerProblem(form, kind, !previous)
    if (problem) { setError(problem); return }
    const saved = await run(() => save.mutateAsync({ form, previous }), result => savedText(kind === "clients" ? "Client" : "Dealer", result.name, !!previous))
    if (!saved.ok) return
    setEditing(null)
    if (onboard) location.hash = `clients?record=${saved.value.id}`
    else navigate(clientId, saved.value.id)
  }

  function importFile(file: File) {
    void run(() => importRows.mutateAsync(file), result => `Imported ${result.created} ${kind}: ${result.codes.join(", ")}.`)
  }

  /** Every row matching the search and status, not just the page on screen (100 a request). */
  async function allRows<T>(fetchPage: (pageNumber: number) => Promise<{ items: T[]; totalPages: number }>) {
    const rows: T[] = []
    for (let pageNumber = 1; ; pageNumber++) {
      const page = await fetchPage(pageNumber)
      rows.push(...page.items)
      if (pageNumber >= page.totalPages) return rows
    }
  }

  async function exportFile() {
    const all = { ...filters, pageSize: 100 }
    const rows: Record<string, string>[] = kind === "clients"
      ? (await allRows(pageNumber => api.partners.searchClients({ ...all, pageNumber }))).map(row => ({ name: row.name, email: row.email ?? "", onboarded: row.onboardedOn, validTill: row.accessValidTill ?? "" }))
      : (await allRows(pageNumber => api.partners.searchDealers(clientId, { ...all, pageNumber }))).map(row => ({
        name: row.name, brand: row.brands.map(brand => brand.name).join("; "), mobile: row.mobile, email: row.email ?? "", code: row.referenceCode ?? "",
        pincodes: row.servicePincodes.join(" "), onboarded: row.onboardedOn, validTill: row.accessValidTill ?? "",
      }))
    downloadCSV(`${kind}.csv`, rows, kind === "clients" ? clientColumns : dealerColumns)
  }

  if (!canView) return <AccessRestricted />

  const title = onboard ? "Onboard clients" : kind === "clients" ? "Manage clients" : owner ? `${owner.name} dealers` : "Clients"
  const subtitle = kind === "dealers"
    ? owner ? `No. of Dealers: ${dealers.data?.totalCount ?? owner.dealerCount}` : "Choose a client to manage their dealers."
    : "Manage company details, access and activation."

  return <section className="shared-catalogue feedback-console">
    <header className="catalogue-heading">
      <div>
        <p className="eyebrow">{area} / {kind === "clients" ? "Client management" : "Dealer management"}</p>
        <ModuleTitle Icon={Icon} onBack={back} label={selected ? "Back to list" : clientId ? "Back to clients" : "Back to dashboard"}>{title}</ModuleTitle>
        <p>{subtitle}</p>
      </div>
      {!editing && !selected && (kind === "clients" || clientId) && canAdd && <button className="catalogue-button" onClick={() => { setEditing("new"); setAction(""); setError("") }}><Icon name="Plus" size={18} />{kind === "clients" ? "Onboard client" : "Add dealer"}</button>}
    </header>
    {error && <p role="alert" className="catalogue-error">{error}</p>}

    {editing && (editing === "new" ? canAdd : canEdit)
      ? <PartnerForm kind={kind} Icon={Icon} editing={editing} clientId={clientId} clientName={owner?.name} busy={busy} saving={save.isPending}
          onSubmit={event => void submit(event)} onImport={importFile} onCancel={() => { setEditing(null); setError(""); if (onboard) location.hash = "clients" }} />
      : kind === "dealers" && !clientId
        ? <ClientDirectory Icon={Icon} onOpen={id => navigate(id)} detail={client => `${client.dealerCount} ${client.dealerCount === 1 ? "dealer" : "dealers"}`} />
        : selected
          ? <QueryState query={detailQuery} label={kind === "clients" ? "the client" : "the dealer"}>{() => detail && <article className="feedback-panel">
              <h2>{detail.name}</h2>
              <DetailFacts kind={kind} detail={detail} />
              {kind === "dealers" && <ProofViewer src={detail.idProofUrl ?? ""} name={detail.name} Icon={Icon} fileName={`${detail.code}-id-proof`} />}
              {kind === "clients" && detail.idProofUrl && <p><a href={detail.idProofUrl} target="_blank" rel="noreferrer">Open the ID proof</a></p>}
              {canEdit && <RecordActions key={detail.id} Icon={Icon} primary={{ label: "Edit details", icon: "Pencil", onSelect: () => { setEditing(detail); setError("") } }} groups={[
                { label: "Access", items: [
                  { label: "Renew Activation", icon: "CalendarClock", onSelect: () => setAction("renew") },
                  detail.status === "Revoked"
                    ? { label: "Restore access", icon: "ShieldCheck", onSelect: () => void run(() => access.mutateAsync({ id: detail.id, revoke: false }), () => `${detail.name}'s access is restored.`) }
                    : { label: "Revoke access", icon: "ShieldOff", onSelect: () => void run(() => access.mutateAsync({ id: detail.id, revoke: true }), () => `${detail.name}'s access is revoked.`) },
                ] },
                { label: "Credentials", items: [
                  { label: "Set/reset password", icon: "KeyRound", onSelect: () => setAction("password") },
                  ...(canLog ? [{ label: "Log password reset request", icon: "KeyRound", onSelect: () => void run(() => logRequest.mutateAsync({
                    kind: "password-reset-request", subject: `${detail.code} ${detail.name}`, recipientName: null, relatedType: kind === "clients" ? "client" : "dealer", relatedId: detail.id,
                    clientId: kind === "clients" ? detail.id : clientId || null, note: `${detail.code}: password reset requested for ${detail.name}.`,
                  }), () => "Password reset request logged.") }] : []),
                  ...(canLog && kind === "clients" ? [{ label: "Log login email request", icon: "Mail", onSelect: () => void run(() => logRequest.mutateAsync({
                    kind: "login-email-request", subject: `${detail.code} ${detail.name}`, recipientName: detail.name, relatedType: "client", relatedId: detail.id,
                    clientId: detail.id, note: `${detail.code}: login email requested for ${detail.name}.`,
                  }), () => "Login email request logged.") }] : []),
                ] },
                { label: "Record", items: [
                  // Brand Management is a Super Admin screen (the designer app has none).
                  ...(kind === "clients" && area === "Admin" ? [{ label: "Manage brands", icon: "Layers", onSelect: () => { location.hash = `brand-management?client=${encodeURIComponent(detail.id)}` } }] : []),
                  { label: "Remove record", icon: "Trash2", danger: true, onSelect: () => setAction("remove") },
                ] },
              ]} />}
              {canEdit && action === "remove" && <div className="feedback-confirm" role="group" aria-label="Confirm removal">
                <p>Remove {detail.name}? {kind === "clients" ? "A client's dealers must be removed first." : ""}</p>
                <button disabled={busy} aria-busy={busy} onClick={() => void run(() => remove.mutateAsync(detail.id), () => deletedText(kind === "clients" ? "Client" : "Dealer", detail.name)).then(result => { if (result.ok) navigate(clientId) })}>Confirm removal</button>
                <button onClick={() => setAction("")}>Cancel</button>
              </div>}
              {canEdit && action === "renew" && <form className="feedback-confirm feedback-grid" noValidate onSubmit={event => {
                event.preventDefault()
                const date = text(new FormData(event.currentTarget), "date")
                if (!date) { setError("Choose the new access end date."); return }
                if (date <= today()) { setError("The new access end date must be after today."); return }
                void run(() => renew.mutateAsync({ id: detail.id, date }), () => `${detail.name}'s access is renewed until ${date}.`).then(result => { if (result.ok) setAction("") })
              }}>
                <label>New access end date<input name="date" type="date" required min={tomorrow()} defaultValue={defaultEndDate()} /></label>
                <div className="feedback-actions"><button className="catalogue-button" disabled={busy} aria-busy={busy}>Renew Activation</button><button type="button" onClick={() => setAction("")}>Cancel</button></div>
              </form>}
              {canEdit && action === "password" && <form className="feedback-confirm feedback-grid" noValidate onSubmit={event => {
                event.preventDefault()
                const form = new FormData(event.currentTarget)
                const password = String(form.get("password") ?? "")
                if (!password || password !== form.get("confirm")) { setError("Enter the new password twice, the same both times."); return }
                const weak = passwordProblem(password)
                if (weak) { setError(weak); return }
                void run(() => setPassword.mutateAsync({ id: detail.id, password }), () => `${detail.name}'s password is set. They change it at their next sign-in.`).then(result => { if (result.ok) setAction("") })
              }}>
                <p className="full">At least 12 characters, with an upper-case and a lower-case letter, a digit and a symbol.</p>
                <label>New password<PasswordInput Icon={Icon} name="password" required autoComplete="new-password" /></label>
                <label>Confirm password<PasswordInput Icon={Icon} name="confirm" required autoComplete="new-password" /></label>
                <div className="full feedback-actions"><button className="catalogue-button" disabled={busy} aria-busy={busy}>Save password</button><button type="button" onClick={() => setAction("")}>Cancel</button></div>
              </form>}
            </article>}</QueryState>
          : <>
              <RecordToolbar label={kind} Icon={Icon} query={listPage.query} onQuery={listPage.setQuery} onSearchNow={listPage.searchNow} status={statusLabel} onStatus={setStatusLabel}
                statuses={Object.values(statusLabels)} onImport={canAdd ? importFile : undefined} onExport={() => { setError(""); exportFile().catch((caught: unknown) => setError(formError(caught))) }}
                help={kind === "clients" ? "Required columns: name, email. Optional: gst, enquiryMobile, salesMobile, onboarded, validTill (yyyy-mm-dd)." : "Required columns: name, brand (brand names, separated by ;), mobile, pincodes. Optional: email, code, address, gst, onboarded, validTill (yyyy-mm-dd)."} />
              {kind === "clients"
                ? <QueryState query={clients} label="the clients">{page => <><ClientsTable Icon={Icon} rows={page.items} totalCount={page.totalCount} onOpen={row => navigate("", row.id)} />
                  <ListPager list={listPage} total={page.totalCount} label="clients" busy={clients.isPlaceholderData} /></>}</QueryState>
                : <QueryState query={dealers} label="the dealers">{page => <><FeedbackTable<DealerSummary> totalCount={page.totalCount} rows={page.items} Icon={Icon} label="Dealers" onOpen={row => navigate(clientId, row.id)} columns={[
                    { key: "name", label: "Dealer name", value: row => row.name, render: row => <strong className="table-record-name">{row.name}</strong> },
                    { key: "code", label: "Dealer ID", value: row => row.code },
                    { key: "status", label: "Activation Status", value: statusOf, render: row => <span className="table-status" data-status={statusOf(row)}>{statusOf(row)}</span> },
                    { key: "validTill", label: "Access end date", value: row => row.accessValidTill ?? "" },
                    { key: "brand", label: "Brand(s)", value: row => row.brands.map(brand => brand.name).join(", "), render: row => <BrandChips brands={row.brands} /> },
                    { key: "onboarded", label: "Onboard Date", value: row => row.onboardedOn },
                  ]} />
                  <ListPager list={listPage} total={page.totalCount} label="dealers" busy={dealers.isPlaceholderData} /></>}</QueryState>}
            </>}
  </section>
}

/** The clients table, as in the design: name, ID, Brand(s) with their Brand IDs, login email, status, access end date and dealers. */
function ClientsTable({ Icon, rows, totalCount, onOpen }: { Icon: IconType; rows: ClientSummary[]; totalCount: number; onOpen: (row: ClientSummary) => void }) {
  const brands = useClientBrands(rows.map(row => row.id))
  return <FeedbackTable<ClientSummary> totalCount={totalCount} rows={rows} Icon={Icon} label="Clients" onOpen={onOpen} columns={[
    { key: "name", label: "Client name", value: row => row.name },
    { key: "code", label: "Client ID", value: row => row.code },
    { key: "brand", label: "Brand(s)", value: row => brandSummary(brands.get(row.id)), render: row => <BrandChips brands={brands.get(row.id)?.items} loading /> },
    { key: "email", label: "Login email", value: row => row.email ?? "" },
    { key: "status", label: "Status", value: statusOf, render: row => <span className="table-status" data-status={statusOf(row)}>{statusOf(row)}</span> },
    { key: "validTill", label: "Access end date", value: row => row.accessValidTill ?? "" },
    { key: "count", label: "No. of Dealers", value: row => String(row.dealerCount) },
  ]} />
}

function DetailFacts({ kind, detail }: { kind: Kind; detail: Detail }) {
  const clientBrands = useClientBrands("dealerCount" in detail ? [detail.id] : []).get(detail.id)
  const facts: [string, string][] = "dealerCount" in detail
    ? [["Client ID", detail.code], ["Login email", detail.email ?? "Not provided"], ["GST number", detail.gst ?? "Not provided"], ["Enquiry contact number", detail.enquiryMobile ?? "Not provided"],
      ["Sales contact number", detail.salesMobile ?? "Not provided"], ["Onboard Date", detail.onboardedOn], ["Access end date", detail.accessValidTill ?? "No end date"],
      ["Status", statusOf(detail)], ["Sign-in", detail.hasSignIn ? "Created" : "Not created"], ["Brand(s)", brandSummary(clientBrands)], ["No. of Dealers", String(detail.dealerCount)]]
    : [["Dealer ID", detail.code], ["Login mobile number", detail.mobile], ["Email", detail.email ?? "Not provided"], ["Dealer code", detail.referenceCode ?? "Not provided"],
      ["Shop address", detail.address ?? "Not provided"], ["GST number", detail.gst ?? "Not provided"], ["Brand(s)", detail.brands.map(brand => `${brand.name} (${brand.code})`).join(", ")],
      ["Service pincodes", detail.servicePincodes.join(", ")], ["Onboard Date", detail.onboardedOn], ["Access end date", detail.accessValidTill ?? "No end date"],
      ["Status", statusOf(detail)], ["Sign-in", detail.hasSignIn ? "Created" : "Not created"]]
  return <Facts label={kind === "clients" ? "Client details" : "Dealer details"} facts={facts} />
}

function PartnerForm({ kind, Icon, editing, clientId, clientName, busy, saving, onSubmit, onImport, onCancel }: {
  kind: Kind; Icon: IconType; editing: Detail | "new"; clientId: string; clientName: string | undefined; busy: boolean; saving: boolean
  onSubmit: (event: FormEvent<HTMLFormElement>) => void; onImport: (file: File) => void; onCancel: () => void
}) {
  const api = useApi()
  const brands = useBrands(api.catalogue, kind === "dealers" ? clientId : undefined)
  const current = editing === "new" ? null : editing
  const value = (pick: (detail: Detail) => string | null | undefined, fallback = "") => (current ? pick(current) : undefined) ?? fallback
  const clientDetail = current && "dealerCount" in current ? current : null
  const dealerDetail = current && !("dealerCount" in current) ? current : null
  const chosen = new Set(dealerDetail?.brands.map(brand => brand.id) ?? [])

  return <form className="feedback-panel feedback-grid" key={current?.id ?? "new"} noValidate onSubmit={onSubmit}>
    {!current && <div className="full">
      <label>Import {kind === "clients" ? "Clients" : "Dealers"} CSV<FileUpload Icon={Icon} accept=".csv,text/csv" onChange={event => { const file = event.target.files?.[0]; if (file) onImport(file); event.target.value = "" }} /></label>
      <small>{kind === "clients" ? "Columns: name, email, gst (required); enquiryMobile, salesMobile, onboarded, validTill." : "Columns: name, brand, mobile, pincodes (required); email, code, address, gst, onboarded, validTill."}</small>
    </div>}
    <h2 className="full">{current ? "Edit" : "Add"} {kind === "clients" ? "client" : "dealer"}</h2>
    {kind === "dealers" && <label className="full">Client<input value={clientName ?? ""} readOnly /></label>}
    {kind === "clients" ? <>
      <label>Company name<input name="name" required maxLength={200} defaultValue={value(d => d.name)} /></label>
      <label>Login email<input name="email" type="email" required maxLength={256} defaultValue={value(d => d.email)} /></label>
      <label>GST number<input name="gst" required maxLength={15} placeholder="27AAPFU0939F1ZV" defaultValue={value(d => d.gst)} /></label>
      <label>Enquiry contact number<input name="enquiryMobile" type="tel" required data-digits="mobile" inputMode="numeric" defaultValue={clientDetail?.enquiryMobile ?? ""} /></label>
      <label>Sales contact number<input name="salesMobile" type="tel" required data-digits="mobile" inputMode="numeric" defaultValue={clientDetail?.salesMobile ?? ""} /></label>
    </> : <>
      <label>Dealer name<input name="name" required maxLength={200} defaultValue={value(d => d.name)} /></label>
      <label>Login mobile number<input name="mobile" type="tel" required data-digits="mobile" inputMode="numeric" defaultValue={dealerDetail?.mobile ?? ""} /></label>
      <label>Email<input name="email" type="email" maxLength={256} defaultValue={value(d => d.email)} /></label>
      <label>Dealer code<input name="code" maxLength={50} defaultValue={dealerDetail?.referenceCode ?? ""} /></label>
      <label>Shop address<input name="address" maxLength={500} defaultValue={dealerDetail?.address ?? ""} /></label>
      <label>GST number<input name="gst" maxLength={15} placeholder="27AAPFU0939F1ZV" defaultValue={value(d => d.gst)} /></label>
      <label>Service pincodes<input name="pincodes" data-digits="pincodes" inputMode="numeric" required placeholder="380009, 380015" defaultValue={dealerDetail?.servicePincodes.join(", ") ?? ""} /></label>
      <fieldset className="full"><legend>Brand(s)</legend>
        <QueryState query={brands} label="the client's brands">{page => page.items.length
          ? <div className="partner-brand-choices">{page.items.map(brand => <label key={brand.id}><input type="checkbox" name="brandIds" value={brand.id} defaultChecked={chosen.has(brand.id)} /> {brand.name} <small>({brand.code})</small></label>)}</div>
          : <p>This client has no brands yet. Add one in Brand Management first.</p>}</QueryState>
      </fieldset>
    </>}
    <label>Onboard Date<input name="onboarded" type="date" required min={current && current.onboardedOn < today() ? current.onboardedOn : today()} defaultValue={value(d => d.onboardedOn, today())} /></label>
    <label>Access end date<input name="validTill" type="date" required={kind === "clients"} aria-describedby={kind === "clients" ? undefined : "partner-valid-till-help"} min={endDateMin(current?.accessValidTill)} defaultValue={current ? current.accessValidTill ?? "" : defaultEndDate()} />{kind === "dealers" && <small id="partner-valid-till-help">Leave empty to keep the account pending activation: it can't sign in until access is renewed.</small>}</label>
    {kind === "dealers" && <label>Dealer ID proof<FileUpload Icon={Icon} name="idProof" placeholder="Attach the ID proof" helper="JPG, PNG, WebP or PDF · up to 5 MB" aria-label="ID proof" accept="image/jpeg,image/png,image/webp,application/pdf" /></label>}
    {!current && <fieldset className="full feedback-grid feedback-password-setup"><legend>Initial password</legend>
      <p className="full">Creates the sign-in. At least 12 characters, with an upper-case and a lower-case letter, a digit and a symbol. They change it at their first sign-in.</p>
      <label>Password<PasswordInput Icon={Icon} name="password" required autoComplete="new-password" /></label>
      <label>Confirm password<PasswordInput Icon={Icon} name="confirm" required autoComplete="new-password" /></label>
    </fieldset>}
    <div className="full feedback-actions">
      <button type="submit" className="catalogue-button" disabled={busy} aria-busy={busy}><Icon name="Save" size={18} />{saving ? "Saving…" : `Save ${kind === "clients" ? "client" : "dealer"}`}</button>
      <button type="button" onClick={onCancel}>Cancel</button>
    </div>
  </form>
}

/** The first problem in a client or dealer form, checked as the API checks it; null when it can be saved. */
function partnerProblem(form: FormData, kind: Kind, isNew: boolean): string | null {
  const value = (name: string) => text(form, name)
  if (!value("name")) return `Enter the ${kind === "clients" ? "company" : "dealer"} name.`
  if (kind === "clients") {
    if (!isEmail(value("email"))) return "Enter a valid login email."
    if (!value("gst")) return "Enter the GST number."
    for (const [name, label] of [["enquiryMobile", "enquiry contact"], ["salesMobile", "sales contact"]] as const) {
      if (!isPhone(value(name))) return `Enter the ${label} number with 10 digits.`
    }
    if (!value("validTill")) return "Choose the access end date."
  } else {
    if (!isPhone(value("mobile"))) return "Enter the login mobile number with 10 digits."
    if (value("email") && !isEmail(value("email"))) return "Enter a valid email, or leave it empty."
    if (!form.getAll("brandIds").length) return "Choose at least one brand for the dealer."
    const pincodes = list(value("pincodes"), /[\s,;]+/)
    if (!pincodes.length) return "Enter at least one service pincode."
    const wrong = pincodes.find(code => !isPincode(code))
    if (wrong) return `${wrong} is not a pincode: use 6 digits, not starting with 0.`
    if (pincodes.length > 500) return "Enter at most 500 service pincodes."
  }
  if (value("gst") && !isGstin(value("gst"))) return kind === "clients" ? "Enter a valid 15-character GSTIN." : "Enter a valid 15-character GSTIN, or leave it empty."
  if (!value("onboarded")) return "Choose the onboard date."
  if (isNew && value("onboarded") < today()) return "The onboard date cannot be in the past."
  if (value("validTill") && value("validTill") < value("onboarded")) return "The access end date cannot be before the onboarding date."
  const proof = form.get("idProof")
  if (proof instanceof File && proof.size > 0) {
    const problem = fileProblem(proof, FILE_RULES.idProof)
    if (problem) return problem
  }
  if (isNew) {
    const password = String(form.get("password") ?? "")
    if (password !== form.get("confirm")) return "The passwords do not match."
    if (password) return passwordProblem(password)
  }
  return null
}
