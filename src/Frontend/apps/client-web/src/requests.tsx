import { useClientActions, useClientRequestKinds } from "@dekovino/api-client"
import { QueryState, useApi, useNotify } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { SelectControl } from "@dekovino/portal-kit/SelectControl"
import { useState, type FormEvent } from "react"

/** Ask the platform administrator for a password reset or a contact change (Notifications:ClientRequestKinds). */
export function RequestToAdmin({ onClose }: { onClose: () => void }) {
  const api = useApi()
  const notify = useNotify()
  const kinds = useClientRequestKinds(api.client)
  const { sendRequest } = useClientActions(api.client)
  const [kind, setKind] = useState("")

  return <section className="panel" aria-labelledby="request-title"><h2 id="request-title">Request from the platform administrator</h2><p>The administrator gets your request and follows up with you.</p>
    <QueryState query={kinds} label="the request types">{list => {
      const chosen = kind || list[0]?.key || ""
      async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        const note = String(new FormData(event.currentTarget).get("note") || "").trim()
        await sendRequest.mutateAsync({ kind: chosen, ...(note ? { note } : {}) })
        notify.success(`${list.find(item => item.key === chosen)?.label ?? "Request"} sent to the administrator.`)
        onClose()
      }
      return <form className="response-form" onSubmit={event => void submit(event).catch(() => undefined)}>
        <label>Request<SelectControl Icon={LocalIcon} aria-label="Request" value={chosen} onChange={event => setKind(event.target.value)}>{list.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</SelectControl></label>
        <label>Note (optional)<textarea name="note" rows={3} maxLength={500} placeholder="For a contact change, give the new email or mobile number." /></label>
        <div className="form-footer"><button className="button primary" type="submit" disabled={!chosen || sendRequest.isPending}>Send request</button><button className="button quiet" type="button" onClick={onClose}>Cancel</button></div>
      </form>
    }}</QueryState>
  </section>
}
