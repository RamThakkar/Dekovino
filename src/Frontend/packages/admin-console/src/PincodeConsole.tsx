import { pincodeKeys, useSearchPincodes, type ServiceablePincode } from "@dekovino/api-client"
import { QueryState, useApi, useListPage, useSession } from "@dekovino/app-shell"
import { FeedbackTable } from "@dekovino/portal-kit/FeedbackTable"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState, type FormEvent } from "react"
import { can } from "./permissions"
import { AccessRestricted, ConfirmRemove, Filters, Heading, InputError, ListPager, Status, text, useRun, type IconType, useClearOnChange, savedText, deletedText } from "./shared"

/**
 * Serviceable pincodes on the API: where the storefront delivers. Register a pincode with its
 * region, switch delivery on or off, remove one. Follows SuperAdmin.Pincodes.*.
 */
export function PincodeConsole({ Icon }: { Icon: IconType }) {
  const api = useApi()
  const queryClient = useQueryClient()
  const { user } = useSession()
  const canAdd = can(user, "Pincodes", "Add")
  const canEdit = can(user, "Pincodes", "Edit")
  const { run, error, setError } = useRun()
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState("")
  const [switching, setSwitching] = useState("") // the pincode whose switch is running: only its button spins
  useClearOnChange(setError, adding, removing)
  const [serviceableOnly, setServiceableOnly] = useState(false)
  const listPage = useListPage({ resetOn: [serviceableOnly] })
  const pincodes = useSearchPincodes(api.pincodes, { search: listPage.search, ...listPage.page, ...(serviceableOnly ? { serviceableOnly } : {}) })
  const change = useMutation({
    mutationFn: (work: () => Promise<unknown>) => work(),
    meta: { notifyOnError: false },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: pincodeKeys.all }) },
  })

  if (!can(user, "Pincodes")) return <AccessRestricted />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const code = text(form, "code")
    const saved = await run(async () => {
      if (!/^[1-9]\d{5}$/.test(code)) throw new InputError("Pincode must be a 6-digit code not starting with 0.")
      if (!text(form, "region")) throw new InputError("Enter the region.")
      return change.mutateAsync(() => api.pincodes.register({ code, region: text(form, "region"), isServiceable: form.get("isServiceable") === "on" }))
    }, () => savedText("Pincode", code, false))
    if (saved.ok) setAdding(false)
  }

  return <section className="shared-catalogue feedback-console">
    <Heading Icon={Icon} eyebrow="Admin / Platform" title="Pincodes" description="Where the storefront delivers. Switch a pincode off to stop orders to it."
      back={() => { if (adding) { setAdding(false); setError("") } else location.hash = "overview" }} backLabel={adding ? "Back to pincodes" : "Back to dashboard"}
      action={!adding && canAdd ? <button type="button" className="catalogue-button" onClick={() => { setAdding(true); setError("") }}><Icon name="Plus" size={18} />Add pincode</button> : undefined} />
    {error && <p role="alert" className="catalogue-error">{error}</p>}
    {adding ? <form className="feedback-panel feedback-grid" noValidate onSubmit={event => void submit(event)}>
        <h2 className="full">Add pincode</h2>
        <label>Pincode<input name="code" inputMode="numeric" maxLength={6} data-digits="pincode" required /></label>
        <label>Region<input name="region" maxLength={100} required placeholder="Ahmedabad" /></label>
        <label className="feedback-check"><input type="checkbox" name="isServiceable" defaultChecked /> Delivers here</label>
        <div className="full feedback-actions">
          <button type="submit" className="catalogue-button" disabled={change.isPending} aria-busy={change.isPending}><Icon name="Save" size={18} />Save pincode</button>
          <button type="button" onClick={() => { setAdding(false); setError("") }}>Cancel</button>
        </div>
      </form>
      : <>
          <Filters label="Pincode filters">
            <label>Search pincodes<input {...listPage.searchProps} placeholder="Pincode or region" /></label>
            <label className="feedback-check"><input type="checkbox" checked={serviceableOnly} onChange={event => setServiceableOnly(event.target.checked)} /> Delivering only</label>
          </Filters>
          {removing && <ConfirmRemove name={`pincode ${removing}`} busy={change.isPending} onCancel={() => setRemoving("")}
            onConfirm={() => void run(() => change.mutateAsync(() => api.pincodes.remove(removing)), () => deletedText("Pincode", removing)).then(() => setRemoving(""))} />}
          <QueryState query={pincodes} label="the pincodes">{page => <><FeedbackTable<ServiceablePincode> totalCount={page.totalCount} rows={page.items} Icon={Icon} label="Pincodes"
            onOpen={row => { if (canEdit) setRemoving(row.code) }} columns={[
              { key: "code", label: "Pincode", value: row => row.code, render: row => <strong className="table-record-name">{row.code}</strong> },
              { key: "region", label: "Region", value: row => row.region },
              { key: "status", label: "Delivery", value: row => (row.isServiceable ? "Delivers" : "Off"), render: row => <Status value={row.isServiceable ? "Delivers" : "Off"} /> },
              { key: "switch", label: "Switch", value: row => row.code, render: row => canEdit
                ? <button type="button" disabled={change.isPending} aria-busy={change.isPending && switching === row.code} onClick={() => { setSwitching(row.code); void run(() => change.mutateAsync(() => api.pincodes.setServiceable(row.code, !row.isServiceable)),
                    () => `Pincode ${row.code} ${row.isServiceable ? "is switched off" : "delivers again"}.`) }}>{row.isServiceable ? "Switch off" : "Switch on"}</button>
                : "" },
            ]} />
            <ListPager list={listPage} total={page.totalCount} label="pincodes" busy={pincodes.isPlaceholderData} /></>}</QueryState>
        </>}
  </section>
}
