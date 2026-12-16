import { useClientActions, useClientBrands, useClientDealer, useClientDealers, type ClientBrand, type ClientDealer } from "@dekovino/api-client"
import { QueryState, useApi, useListPage, useNotify, useSession } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { Pagination } from "@dekovino/portal-kit/Pagination"
import { ProofViewer } from "@dekovino/portal-kit/ProofViewer"
import { useSyncExternalStore } from "react"
import { Boundary, DetailShell, Empty, Facts, PageHead, RecordList, Status, day, when } from "./ui"

const statusLabel = (dealer: ClientDealer) => dealer.status === "Active" ? (dealer.isAccessExpired ? "Access expired" : "Active") : dealer.status === "Revoked" ? "Access revoked" : "Pending activation"

/** Where Dealer activation is: #dealers?category=<id>&brand=<id>[&record=<dealer>]. */
const hashParams = () => new URLSearchParams(location.hash.split("?")[1])
function useHashParam(name: string) {
  return useSyncExternalStore(callback => { addEventListener("hashchange", callback); return () => removeEventListener("hashchange", callback) }, () => hashParams().get(name))
}
function openDealers(params: Record<string, string | null>) {
  const next = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value) next.set(key, value)
  const query = next.toString()
  location.assign(`#dealers${query ? "?" + query : ""}`)
}
const noCategory = "other"
const categoriesOf = (brand: ClientBrand) => brand.categories.length ? brand.categories.map(item => ({ id: item.id, name: item.name })) : [{ id: noCategory, name: "Other brands" }]

function DealerDetail({ id }: { id: string }) {
  const api = useApi()
  const notify = useNotify()
  const { user } = useSession()
  const query = useClientDealer(api.client, id)
  const { remindDealer } = useClientActions(api.client)
  const canRemind = !!user?.permissions.includes("Client.Dealers.Edit")

  return <QueryState query={query} label="the dealer">{dealer => <DetailShell onBack={() => openDealers({ category: hashParams().get("category"), brand: hashParams().get("brand") })} title={dealer.name} id={dealer.code}>
    <div className="detail-title"><div><p className="eyebrow">{dealer.brands.map(brand => brand.name).join(", ")}</p><h2>Dealer activation record</h2></div><Status warning={dealer.status !== "Active"}>{statusLabel(dealer)}</Status></div>
    <Facts values={[["Dealer ID", dealer.code], ["Mobile", dealer.mobile], ["Email", dealer.email ?? "Not provided"], ["Service pincodes", dealer.servicePincodes.join(", ") || "Not provided"], ["GST", dealer.gst ?? "Not provided"], ["Address", dealer.address ?? "Not provided"], ["Brands", dealer.brands.map(brand => brand.name).join(", ")], ["Onboarded", day(dealer.onboardedOn)], ["Access end date", day(dealer.accessValidTill)]]} />
    {dealer.idProofUrl ? <ProofViewer src={dealer.idProofUrl} name={dealer.name} Icon={LocalIcon} demo={false} fileName={`${dealer.code}-id-proof`} /> : <Boundary icon="FileX">No ID proof was uploaded for this dealer.</Boundary>}
    <Boundary icon="LockKeyhole">View and reminder access only. For any changes to dealer details, contact the platform administrator.</Boundary>
    {dealer.status === "PendingActivation" && <div className="action-row"><div><strong>Activation is done by the dealer</strong><p>{dealer.lastReminderAtUtc ? `Last reminder: ${when(dealer.lastReminderAtUtc)}` : "No reminder sent yet."}</p></div><button className="button primary" disabled={!canRemind || remindDealer.isPending} onClick={() => void remindDealer.mutateAsync(dealer.id).then(() => notify.success(`${dealer.name} was reminded to activate.`), () => undefined)}><LocalIcon name="Send" size={17} />Send reminder</button></div>}
  </DetailShell>}</QueryState>
}

/** Step 1: the product categories of the company's brands. */
function CategoryStep() {
  const api = useApi()
  const list = useListPage()
  const brands = useClientBrands(api.client, { pageSize: 100 })
  return <><PageHead eyebrow="Assigned network" title="Product Category" body="Choose a category to find assigned dealers." />
    <section className="panel list-panel">
      <div className="list-toolbar"><label>Search categories<input {...list.searchProps} placeholder="Search by name or ID" /></label></div>
      <QueryState query={brands} label="your categories">{page => {
        const found = new Map<string, string>()
        for (const brand of page.items) for (const category of categoriesOf(brand)) found.set(category.id, category.name)
        const needle = (list.search ?? "").toLowerCase()
        const all = [...found].map(([id, name]) => ({ id, name })).filter(item => !needle || item.name.toLowerCase().includes(needle)).sort((a, b) => a.name.localeCompare(b.name))
        const rows = all.slice((list.pageNumber - 1) * list.pageSize, list.pageNumber * list.pageSize)
        return all.length
          ? <><RecordList>{rows.map(item => <button className="record-row" key={item.id} onClick={() => openDealers({ category: item.id })}><span className="record-icon"><LocalIcon name="Layers" size={20} /></span><span className="record-copy"><strong>{item.name}</strong></span><span className="record-meta"><LocalIcon name="ChevronRight" size={18} /></span></button>)}</RecordList>
            <Pagination label="categories" pageNumber={list.pageNumber} pageSize={list.pageSize} totalCount={all.length} onPage={list.setPage} onPageSize={list.setPageSize} /></>
          : <Empty icon="Layers" title={needle ? "No matching categories" : "No categories yet"} body={needle ? "Try another name." : "Categories appear once your brands are set up."} />
      }}</QueryState>
    </section></>
}

/** Step 2: the brands of one category. */
function BrandStep({ category }: { category: string }) {
  const api = useApi()
  const list = useListPage()
  const brands = useClientBrands(api.client, { pageSize: 100 })
  return <><PageHead eyebrow="Assigned network" title="Brands" body="Choose a brand to see its assigned dealers." />
    <section className="panel list-panel">
      <div className="list-toolbar"><button type="button" className="button" onClick={() => openDealers({})}><LocalIcon name="ArrowLeft" size={16} /> Back to categories</button>
        <label>Search brands<input {...list.searchProps} placeholder="Search by name or ID" /></label></div>
      <QueryState query={brands} label="your brands">{page => {
        const needle = (list.search ?? "").toLowerCase()
        const all = page.items.filter(brand => categoriesOf(brand).some(item => item.id === category)).filter(brand => !needle || brand.name.toLowerCase().includes(needle) || brand.code.toLowerCase().includes(needle))
        const rows = all.slice((list.pageNumber - 1) * list.pageSize, list.pageNumber * list.pageSize)
        return all.length
          ? <><RecordList>{rows.map(brand => <button className="record-row" key={brand.id} onClick={() => openDealers({ category, brand: brand.id })}><span className="record-icon"><LocalIcon name="Tag" size={20} /></span><span className="record-copy"><strong>{brand.name}</strong><small>Brand ID: {brand.code}</small></span><span className="record-meta"><LocalIcon name="ChevronRight" size={18} /></span></button>)}</RecordList>
            <Pagination label="brands" pageNumber={list.pageNumber} pageSize={list.pageSize} totalCount={all.length} onPage={list.setPage} onPageSize={list.setPageSize} /></>
          : <Empty icon="Tag" title={needle ? "No matching brands" : "No brands in this category"} body={needle ? "Try another name or brand ID." : "Choose another category."} />
      }}</QueryState>
    </section></>
}

/** The company's dealers: pick a category and a brand, then search, open one, remind those who haven't activated. */
export function Dealers({ selected }: { selected: string | null }) {
  const api = useApi()
  const list = useListPage()
  const search = list.search
  const category = useHashParam("category")
  const brand = useHashParam("brand")
  const query = useClientDealers(api.client, { search, ...list.page, ...(brand ? { brandId: brand } : {}) })
  if (selected) return <DealerDetail id={selected} />
  if (!category) return <CategoryStep />
  if (!brand) return <BrandStep category={category} />

  return <><PageHead eyebrow="Assigned network" title="Dealer activation" body="Your company's dealers. Remind those who haven't activated their account yet." />
    <section className="panel list-panel">
      <div className="list-toolbar"><button type="button" className="button" onClick={() => openDealers({ category })}><LocalIcon name="ArrowLeft" size={16} /> Back to brands</button>
        <label>Search dealers<input {...list.searchProps} placeholder="Name, code or mobile" /></label></div>
      <QueryState query={query} label="your dealers">{page => page.items.length
        ? <><RecordList>{page.items.map(dealer => <button className="record-row" key={dealer.id} onClick={() => openDealers({ record: dealer.id, category, brand })}><span className="record-icon"><LocalIcon name="Store" size={20} /></span><span className="record-copy"><strong>{dealer.name}</strong><small>{dealer.code} · {dealer.brands.map(brand => brand.name).join(", ")} · {dealer.servicePincodes.slice(0, 3).join(", ")}</small><em>Onboarded {day(dealer.onboardedOn)}</em></span><span className="record-meta"><Status warning={dealer.status !== "Active"}>{statusLabel(dealer)}</Status><LocalIcon name="ChevronRight" size={18} /></span></button>)}</RecordList>
          <Pagination label="dealers" pageNumber={list.pageNumber} pageSize={list.pageSize} totalCount={page.totalCount} onPage={list.setPage} onPageSize={list.setPageSize} busy={query.isPlaceholderData} /></>
        : <Empty icon="Store" title={search ? "No matching dealers" : "No dealers yet"} body={search ? "Try another name, code or mobile number." : "Dealers the platform onboards for your brands will appear here."} />}</QueryState>
    </section></>
}
