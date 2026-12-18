import { useDealerActions, useDealerProfile } from "@dekovino/api-client"
import { QueryState, formError, useApi, useNotify, useTransient } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { ProofViewer } from "@dekovino/portal-kit/ProofViewer"
import { Boundary, PageHead, Status } from "./ui"

/** The dealer's brands: only orders of active brands reach it. Brands are assigned by the Admin. */
export function Access() {
  const api = useApi()
  const notify = useNotify()
  const profile = useDealerProfile(api.dealer)
  const { setBrandActive } = useDealerActions(api.dealer)
  const [error, setError] = useTransient("", 10000)

  return <><PageHead title="Access & brands" body="Your mobile login can open only the brands and orders assigned to this dealership." />
    <QueryState query={profile} label="your brands">{dealer => {
      const activeCount = dealer.activeBrandIds.length
      return <>
        <section className="steps-strip" aria-label="Setup steps">
          <div><strong>1 · Dealer app access</strong><small>Restricted Dealer access received</small></div>
          <div><strong>2 · First-login password reset</strong><small>Password setup complete</small></div>
          <div><strong>3 · Activate assigned brands</strong><small>{activeCount} of {dealer.brands.length} active</small></div>
        </section>
        <section className="panel"><div className="panel-head"><div><h2>Brand activation</h2></div><Status warning={activeCount === 0}>{activeCount === 0 ? "Activate a brand to receive orders" : `${activeCount} active`}</Status></div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="brand-list">{dealer.brands.map(brand => { const active = dealer.activeBrandIds.includes(brand.id); return <div key={brand.id}>
            <span>{brand.name.split(/\s+/).map(word => word[0]).join("").slice(0, 2).toUpperCase()}</span><p><strong>{brand.name}</strong><small>{brand.code} · Assigned by Admin</small></p>
            <button type="button" role="switch" className="toggle" aria-checked={active} aria-label={`${brand.name} active`} disabled={setBrandActive.isPending} aria-busy={setBrandActive.isPending}
              onClick={() => void setBrandActive.mutateAsync({ brandId: brand.id, active: !active }).then(() => notify.success(`${brand.name} is ${active ? "switched off" : "active"}.`), caught => setError(formError(caught)))} /></div> })}</div>
        </section>
        <section className="panel"><div className="panel-head"><div><h2>Dealer ID proof image</h2></div></div>
          {dealer.idProofUrl ? <ProofViewer src={dealer.idProofUrl} name={dealer.name} Icon={LocalIcon} demo={false} fileName={`${dealer.code}-id-proof`} /> : <Boundary icon="FileX">No ID proof has been uploaded for this dealership yet.</Boundary>}
        </section></>
    }}</QueryState></>
}
