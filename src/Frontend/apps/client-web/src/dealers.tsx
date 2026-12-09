import { useClientActions, useClientDealer, useClientDealers, type ClientDealer } from "@dekovino/api-client"
import { QueryState, useApi, useListPage, useNotify, useSession } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { Pagination } from "@dekovino/portal-kit/Pagination"
import { ProofViewer } from "@dekovino/portal-kit/ProofViewer"
import { Boundary, DetailShell, Empty, Facts, PageHead, RecordList, Status, day, go, when } from "./ui"

const statusLabel = (dealer: ClientDealer) => dealer.status === "Active" ? (dealer.isAccessExpired ? "Access expired" : "Active") : dealer.status === "Revoked" ? "Access revoked" : "Pending activation"

function DealerDetail({ id }: { id: string }) {
  const api = useApi()
  const notify = useNotify()
  const { user } = useSession()
  const query = useClientDealer(api.client, id)
  const { remindDealer } = useClientActions(api.client)
  const canRemind = !!user?.permissions.includes("Client.Dealers.Edit")

  return <QueryState query={query} label="the dealer">{dealer => <DetailShell onBack={() => go("dealers")} title={dealer.name} id={dealer.code}>
    <div className="detail-title"><div><p className="eyebrow">{dealer.brands.map(brand => brand.name).join(", ")}</p><h2>Dealer activation record</h2></div><Status warning={dealer.status !== "Active"}>{statusLabel(dealer)}</Status></div>
    <Facts values={[["Dealer ID", dealer.code], ["Mobile", dealer.mobile], ["Email", dealer.email ?? "Not provided"], ["Service pincodes", dealer.servicePincodes.join(", ") || "Not provided"], ["GST", dealer.gst ?? "Not provided"], ["Address", dealer.address ?? "Not provided"], ["Brands", dealer.brands.map(brand => brand.name).join(", ")], ["Onboarded", day(dealer.onboardedOn)], ["Access end date", day(dealer.accessValidTill)]]} />
    {dealer.idProofUrl ? <ProofViewer src={dealer.idProofUrl} name={dealer.name} Icon={LocalIcon} demo={false} fileName={`${dealer.code}-id-proof`} /> : <Boundary icon="FileX">No ID proof was uploaded for this dealer.</Boundary>}
    <Boundary icon="LockKeyhole">View and reminder access only. For any changes to dealer details, contact the platform administrator.</Boundary>
    {dealer.status === "PendingActivation" && <div className="action-row"><div><strong>Activation is done by the dealer</strong><p>{dealer.lastReminderAtUtc ? `Last reminder: ${when(dealer.lastReminderAtUtc)}` : "No reminder sent yet."}</p></div><button className="button primary" disabled={!canRemind || remindDealer.isPending} onClick={() => void remindDealer.mutateAsync(dealer.id).then(() => notify.success(`${dealer.name} was reminded to activate.`), () => undefined)}><LocalIcon name="Send" size={17} />Send reminder</button></div>}
  </DetailShell>}</QueryState>
}

/** The company's dealers: search, open one, remind those who haven't activated. */
export function Dealers({ selected }: { selected: string | null }) {
  const api = useApi()
  const list = useListPage()
  const search = list.search
  const query = useClientDealers(api.client, { search, ...list.page })
  if (selected) return <DealerDetail id={selected} />

  return <><PageHead eyebrow="Assigned network" title="Dealer activation" body="Your company's dealers. Remind those who haven't activated their account yet." />
    <section className="panel list-panel">
      <div className="list-toolbar"><label>Search dealers<input {...list.searchProps} placeholder="Name, code or mobile" /></label></div>
      <QueryState query={query} label="your dealers">{page => page.items.length
        ? <><RecordList>{page.items.map(dealer => <button className="record-row" key={dealer.id} onClick={() => go("dealers", dealer.id)}><span className="record-icon"><LocalIcon name="Store" size={20} /></span><span className="record-copy"><strong>{dealer.name}</strong><small>{dealer.code} · {dealer.brands.map(brand => brand.name).join(", ")} · {dealer.servicePincodes.slice(0, 3).join(", ")}</small><em>Onboarded {day(dealer.onboardedOn)}</em></span><span className="record-meta"><Status warning={dealer.status !== "Active"}>{statusLabel(dealer)}</Status><LocalIcon name="ChevronRight" size={18} /></span></button>)}</RecordList>
          <Pagination label="dealers" pageNumber={list.pageNumber} pageSize={list.pageSize} totalCount={page.totalCount} onPage={list.setPage} onPageSize={list.setPageSize} busy={query.isPlaceholderData} /></>
        : <Empty icon="Store" title={search ? "No matching dealers" : "No dealers yet"} body={search ? "Try another name, code or mobile number." : "Dealers the platform onboards for your brands will appear here."} />}</QueryState>
    </section></>
}
