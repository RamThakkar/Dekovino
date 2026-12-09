import { useBillingMutation, usePackages, type Package, type PackageInput } from "@dekovino/api-client"
import { QueryState, isMoney, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { FeedbackTable } from "@dekovino/portal-kit/FeedbackTable"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import "@dekovino/portal-kit/catalogue-console.css"
import "@dekovino/portal-kit/feedback.css"
import "@dekovino/portal-kit/record-toolbar.css"
import { useState, type FormEvent } from "react"
import "./admin-console.css"
import { can } from "./permissions"
import { AccessRestricted, ConfirmRemove, Facts, InputError, ListPager, optional, text, useHashPlace, useRun, type IconType } from "./shared"

export const packagePrice = (item: Package) => item.price.toLocaleString("en-IN", { style: "currency", currency: item.currency, minimumFractionDigits: 0, maximumFractionDigits: 2 })

/**
 * Custom-design package prices on the API: list, search, filter active/inactive, add, edit
 * (including switching a package off) and remove. Follows SuperAdmin.Packages.*.
 */
export function PackageConsole({ Icon }: { Icon: IconType }) {
  const api = useApi()
  const { user } = useSession()
  const canView = can(user, "Packages")
  const canAdd = can(user, "Packages", "Add")
  const canEdit = can(user, "Packages", "Edit")
  const { run, error, setError } = useRun()
  const [editing, setEditing] = useState<Package | "new" | null>(null)
  const [removing, setRemoving] = useState(false)
  const [active, setActive] = useState("")
  const place = useHashPlace("packages", () => { setEditing(null); setRemoving(false); setError("") })
  const listPage = useListPage({ resetOn: [active] })
  const packages = usePackages(api.billing, { search: listPage.search, ...listPage.page, ...(active ? { isActive: active === "Active" } : {}) })
  // The detail comes from the unfiltered list, so a saved package shows even if it leaves the filter.
  const all = usePackages(api.billing)
  const detail = place.record ? (all.data?.items.find(item => item.id === place.record) ?? packages.data?.items.find(item => item.id === place.record)) : undefined
  const save = useBillingMutation(({ input, previous }: { input: PackageInput; previous: Package | null }) =>
    previous ? api.billing.updatePackage(previous.id, input) : api.billing.createPackage(input))
  const remove = useBillingMutation((id: string) => api.billing.removePackage(id))

  if (!canView) return <AccessRestricted />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const previous = editing && editing !== "new" ? editing : null
    const price = Number(text(form, "price"))
    const days = text(form, "validityDays")
    const saved = await run(async () => {
      if (!text(form, "name")) throw new InputError("Enter the package name.")
      if (!isMoney(text(form, "price")) || price <= 0) throw new InputError("Enter a price more than 0, up to ₹10 crore, with at most 2 decimals.")
      // The longest validity is the API's setting; it explains a value over it.
      if (!/^\d+$/.test(days) || Number(days) < 1) throw new InputError("Validity is a whole number of days, 1 or more.")
      return save.mutateAsync({ previous, input: {
        name: text(form, "name"), description: optional(text(form, "description")), price, validityDays: Number(days),
        isActive: previous ? form.get("isActive") === "on" : true,
      } })
    }, result => `${result.name} saved.`)
    if (saved.ok) { setEditing(null); place.go("", saved.value.id) }
  }

  const current = editing && editing !== "new" ? editing : null
  return <section className="shared-catalogue feedback-console">
    <header className="catalogue-heading">
      <div>
        <p className="eyebrow">Admin / Platform</p>
        <ModuleTitle Icon={Icon} onBack={() => { if (editing) setEditing(null); else if (place.record) place.go(); else location.hash = "overview" }}
          label={place.record || editing ? "Back to packages" : "Back to dashboard"}>Package prices</ModuleTitle>
        <p>Set prices and validity periods for custom design packages. Switch a package off to stop new purchases.</p>
      </div>
      {!place.record && !editing && canAdd && <button type="button" className="catalogue-button" onClick={() => { setEditing("new"); setError("") }}><Icon name="Plus" size={18} />Add package</button>}
    </header>
    {error && <p role="alert" className="catalogue-error">{error}</p>}

    {editing ? <form className="feedback-panel feedback-grid" key={current?.id ?? "new"} noValidate onSubmit={event => void submit(event)}>
        <h2 className="full">{current ? `Edit ${current.name}` : "Add package"}</h2>
        <label>Package name<input name="name" required maxLength={150} defaultValue={current?.name ?? ""} /></label>
        <label>Price in ₹<input name="price" inputMode="decimal" required defaultValue={current?.price ?? ""} /></label>
        <label>Valid for (days)<input name="validityDays" inputMode="numeric" required defaultValue={current?.validityDays ?? 30} /></label>
        {current && <label className="feedback-check"><input type="checkbox" name="isActive" defaultChecked={current.isActive} /> Active (customers can buy it)</label>}
        <label className="full">Description<textarea name="description" maxLength={500} rows={2} defaultValue={current?.description ?? ""} /></label>
        <div className="full feedback-actions">
          <button type="submit" className="catalogue-button" disabled={save.isPending}><Icon name="Save" size={18} />{save.isPending ? "Saving…" : "Save package"}</button>
          <button type="button" onClick={() => { setEditing(null); setError("") }}>Cancel</button>
        </div>
      </form>
      : place.record ? <QueryState query={all} label="the package">{() => detail ? <article className="feedback-panel">
          <h2>{detail.name}</h2>
          <Facts label="Package details" facts={[
            ["Package ID", detail.code], ["Price", packagePrice(detail)], ["Valid for", `${detail.validityDays} days`],
            ["Status", detail.isActive ? "Active" : "Inactive"], ["Description", detail.description ?? "Not provided"],
          ]} />
          {canEdit && <div className="feedback-actions">
            <button type="button" className="catalogue-button" onClick={() => { setEditing(detail); setError("") }}><Icon name="Pencil" size={18} />Edit package</button>
            <button type="button" onClick={() => setRemoving(true)}><Icon name="Trash2" size={18} />Remove package</button>
          </div>}
          {canEdit && removing && <ConfirmRemove name={detail.name} busy={remove.isPending} onCancel={() => setRemoving(false)}
            onConfirm={() => void run(() => remove.mutateAsync(detail.id), () => `${detail.name} removed.`).then(result => { if (result.ok) place.go() })} />}
        </article> : <p>This package no longer exists.</p>}</QueryState>
      : <>
          <section className="record-toolbar" aria-label="Package filters">
            <div className="record-toolbar-main catalogue-filters">
              <label>Search packages<input {...listPage.searchProps} placeholder="Name or package ID" /></label>
              <label>Status<SelectControl Icon={Icon} value={active} onChange={event => setActive(event.target.value)}><option value="">All statuses</option><option>Active</option><option>Inactive</option></SelectControl></label>
            </div>
          </section>
          <QueryState query={packages} label="the packages">{page => <><FeedbackTable<Package> totalCount={page.totalCount} rows={page.items} Icon={Icon} label="Packages" initialSort="price" onOpen={row => place.go("", row.id)} columns={[
            { key: "name", label: "Package", value: row => row.name, render: row => <strong className="table-record-name">{row.name}</strong> },
            { key: "code", label: "Package ID", value: row => row.code },
            { key: "price", label: "Price", value: row => String(row.price).padStart(12, "0"), render: packagePrice },
            { key: "days", label: "Valid for", value: row => String(row.validityDays).padStart(4, "0"), render: row => `${row.validityDays} days` },
            { key: "status", label: "Status", value: row => (row.isActive ? "Active" : "Inactive"), render: row => <span className="table-status" data-status={row.isActive ? "Active" : "Inactive"}>{row.isActive ? "Active" : "Inactive"}</span> },
          ]} />
            <ListPager list={listPage} total={page.totalCount} label="packages" busy={packages.isPlaceholderData} /></>}</QueryState>
        </>}
  </section>
}
