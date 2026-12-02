import { completeDemoProduct, fillDemoFields } from "./demo-records"
import { FileUpload } from "./FileUpload"
import { SelectControl as CatalogueSelect } from "./SelectControl"
import { usePartners, useDesignerGrants, permitted } from './feedback-state'
import { ModuleTitle } from "./ModuleTitle"
import { useEffect, useRef, useState, type ComponentType, type FormEvent } from 'react'
import { assetUrl, rawCatalogue, readCatalogue, removeRecord, saveImage, saveRecord, subscribe, type CatalogueRecord, type CatalogueCategory, type CatalogueBrand } from './catalogue-store.js'
import './catalogue-console.css'

type Kind = 'products' | 'banners'
type IconType = ComponentType<{ name: string; size?: number }>
type ConsoleProps = { kind: Kind; Icon: IconType; defaultView?: 'gallery' | 'list' }
function scopeKey() { const params = new URLSearchParams(location.hash.split('?')[1]); return [params.get('client') || '', params.get('category') || '', params.get('brand') || ''].join(':') }
export function CatalogueConsole(props: ConsoleProps) {
  const [context, setContext] = useState(scopeKey)
  useEffect(() => { const sync = () => setContext(scopeKey()); addEventListener('hashchange', sync); addEventListener('popstate', sync); return () => { removeEventListener('hashchange', sync); removeEventListener('popstate', sync) } }, [])
  return <CatalogueWorkspace key={props.kind + ':' + context} {...props} />
}
function CatalogueWorkspace({ kind, Icon, defaultView = 'gallery' }: ConsoleProps) {
  const [partners] = usePartners()
  const profile = useDesignerGrants()
  const allowed = (action: 'view' | 'edit' | 'add') => !location.pathname.includes('/designer/') || permitted(profile, kind, action)
  const preferenceKey = kind === 'products' ? kind + ':' + scopeKey() : kind
  const [categories, setCategories] = useState<CatalogueCategory[]>([])
  const [brands, setBrands] = useState<CatalogueBrand[]>([])
  const [formCategory, setFormCategory] = useState('')
  const [formBrand, setFormBrand] = useState('')
  const [rows, setRows] = useState<CatalogueRecord[]>([])
  const [query, setQuery] = useState(() => sessionStorage.getItem('dk-catalogue-query-' + preferenceKey) || '')
  const [statusFilter, setStatusFilter] = useState(() => sessionStorage.getItem('dk-catalogue-status-' + preferenceKey) || 'all')
  const [groupFilter, setGroupFilter] = useState(() => sessionStorage.getItem('dk-catalogue-group-' + preferenceKey) || 'all')
  const [sort, setSort] = useState(() => sessionStorage.getItem('dk-catalogue-sort-' + preferenceKey) || 'featured')
  const [view, setView] = useState(() => sessionStorage.getItem('dk-catalogue-view-' + kind) || defaultView)
  const [preview, setPreview] = useState<CatalogueRecord | null>(null)
  const previewDialog = useRef<HTMLDialogElement>(null)
  const [page, setPage] = useState(() => Math.max(1, Number(sessionStorage.getItem('dk-catalogue-page-' + preferenceKey)) || 1))
  const [selectedId, setSelected] = useState<string | null>(() => new URLSearchParams(location.hash.split("?")[1]).get("record"))
  const [editing, setEditing] = useState<CatalogueRecord | 'new' | null>(null)
  function select(id: string | null) { const [path, search] = location.hash.split("?"); const params = new URLSearchParams(search); if (kind === 'products' && categoryId && brandId) { params.set('client', clientId); params.set('category', categoryId); params.set('brand', brandId) } if (id) params.set("record", id); else params.delete("record"); params.delete("edit"); history.pushState(null, "", path + (params.size ? "?" + params : "")); setSelected(id) }
  function edit(value: CatalogueRecord | "new" | null) { const [path, search] = location.hash.split("?"); const params = new URLSearchParams(search); if (value && !allowed(value === 'new' ? 'add' : 'edit')) return; if (value) params.set("edit", value === "new" ? "new" : value.id); else params.delete("edit"); history.pushState(null, "", path + (params.size ? "?" + params : "")); setEditing(value) }
  const [confirm, setConfirm] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const label = kind === 'products' ? 'product' : 'banner'
  useEffect(() => { sessionStorage.setItem('dk-catalogue-view-' + kind, view) }, [kind, view])
  useEffect(() => { if (preview && !previewDialog.current?.open) previewDialog.current?.showModal() }, [preview])
  useEffect(() => {
    let active = true
    const refresh = () => { readCatalogue().then(data => { if (active) { setCategories(data.categories); setBrands(data.brands); setRows(data[kind].filter(row => row.status !== 'Removed').map((row,index)=>kind === 'products' ? completeDemoProduct(row,index) : fillDemoFields(row,{body:'Demo banner: explore surface designs for your next interior project.',action:'Explore',href:'#designs',sequence:1,expires:'2027-12-31'}))); setLoading(false) } }).catch(reason => { if (active) { setError(String(reason.message)); setLoading(false) } }) }
    refresh(); const off = subscribe(refresh)
    return () => { active = false; off() }
  }, [kind])
  useEffect(() => { sessionStorage.setItem('dk-catalogue-query-' + preferenceKey, query); sessionStorage.setItem('dk-catalogue-status-' + preferenceKey, statusFilter); sessionStorage.setItem('dk-catalogue-group-' + preferenceKey, groupFilter); sessionStorage.setItem('dk-catalogue-sort-' + preferenceKey, sort); sessionStorage.setItem('dk-catalogue-page-' + preferenceKey, String(page)) }, [kind, preferenceKey, query, statusFilter, groupFilter, sort, page])
  useEffect(() => { const sync = () => { const params = new URLSearchParams(location.hash.split('?')[1]); setSelected(params.get('record')); const mode = params.get('edit'); setEditing(mode === 'new' ? 'new' : rows.find(row => row.id === mode && (kind !== 'products' || String(row.clientId || 'CLI-001') === (new URLSearchParams(location.hash.split('?')[1]).get('client') || 'CLI-001'))) || null) }; sync(); addEventListener('popstate', sync); addEventListener('hashchange', sync); return () => { removeEventListener('popstate', sync); removeEventListener('hashchange', sync) } }, [rows])
  const clientParams = new URLSearchParams(location.hash.split('?')[1])
  const linkedProduct = rows.find(row=>row.id === (clientParams.get('record') || clientParams.get('edit')))
  const clientId = clientParams.get('client') || (kind === 'products' && (clientParams.has('category') || linkedProduct) ? String(linkedProduct?.clientId || 'CLI-001') : '')
  const client = partners.clients.find(x => x.id === clientId)
  const clientRows = kind === 'products' ? rows.filter(row => String(row.clientId || 'CLI-001') === clientId) : rows
  const selected = clientRows.find(row => row.id === selectedId)
  const params = new URLSearchParams(location.hash.split('?')[1])
  const categoryId = selected?.categoryId || (editing && editing !== 'new' ? editing.categoryId : '') || params.get('category') || ''
  const brandId = selected?.brandId || (editing && editing !== 'new' ? editing.brandId : '') || params.get('brand') || (selected ? 'unassigned' : '')
  const category = categories.find(item => item.id === categoryId)
  const brand = brands.find(item => item.id === brandId && item.categoryIds.includes(categoryId))
  const scopeRows = kind === 'products' ? clientRows.filter(row => (row.categoryId || 'laminates') === categoryId && (row.brandId || 'unassigned') === brandId) : rows
  const brandOrder = (id: string) => id === 'bravia' ? 0 : id === 'unassigned' ? 1 : 2
  const availableBrands = brands.filter(item => item.categoryIds.includes(categoryId)).sort((a, b) => categoryId === 'laminates' ? brandOrder(a.id) - brandOrder(b.id) : 0)
  function chooseScope(nextCategory = '', nextBrand = '', nextClient = clientId) { const next = new URLSearchParams(); if (nextClient) next.set('client', nextClient); if (nextCategory) next.set('category', nextCategory); if (nextBrand) next.set('brand', nextBrand); location.hash = 'products' + (next.size ? '?' + next : '') }
  useEffect(() => { setFormCategory(editing && editing !== 'new' ? editing.categoryId || 'laminates' : categoryId); setFormBrand(editing && editing !== 'new' ? editing.brandId || 'unassigned' : brandId) }, [editing, categoryId, brandId])
  function goBack() {
    setError(''); setConfirm(false)
    if (editing) edit(null)
    else if (selected) select(null)
    else if (kind === 'products' && brandId) chooseScope(categoryId)
    else if (kind === 'products' && categoryId) chooseScope()
    else if (kind === 'products' && clientId) chooseScope('', '', '')
    else location.assign('#overview')
  }
  const backLabel = editing ? `Back to ${selected ? label : kind}` : selected ? `Back to ${kind}` : kind === 'products' && brandId ? 'Back to brands' : kind === 'products' && categoryId ? 'Back to categories' : kind === 'products' && clientId ? 'Back to clients' : location.pathname.includes('/admin/') ? 'Back to dashboard' : 'Back to work desk'
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('')
    const form = new FormData(event.currentTarget)
    try {
      if (!allowed(editing === 'new' ? 'add' : 'edit')) throw new Error('This action is not granted.');
      const previous = editing !== 'new' && editing ? rawCatalogue()[kind].find(row => row.id === editing.id) : null
      const name = String(form.get('name') || '').trim()
      if (!name) throw new Error('Enter a name.')
      const file = form.get('image') as File
      const image = file?.size ? await saveImage(file) : previous?.image || ''
      if (!image) throw new Error('Choose an image before saving.')
      const record: CatalogueRecord = { ...previous, id: previous?.id || label + '-' + crypto.randomUUID(), name, image, status: String(form.get('status')) }
      if (kind === 'products') {
        if (!client) throw new Error('Choose a client before saving.');
        if(previous && String(previous.clientId || 'CLI-001') !== clientId) throw new Error('This product belongs to another client.');
        const quantityText = String(form.get('quantity') || '').trim(); const quantity = Number(quantityText);
        const discount = String(form.get('discount') || 'No'), discountType = String(form.get('discountType') || 'Percentage'), discountValue = Number(form.get('discountValue'));
        if (quantityText && (!Number.isInteger(quantity) || quantity < 0)) throw new Error('Available Qty must be a non-negative whole number.');
        if (discount === 'Yes' && (!Number.isFinite(discountValue) || discountValue < 0 || discountType === 'Percentage' && discountValue > 100)) throw new Error('Enter a valid discount; percentages must be between 0 and 100.');
        Object.assign(record, { clientId, quantity: quantityText, discount, discountType: discount === 'Yes' ? discountType : '', discountValue: discount === 'Yes' ? String(discountValue) : '', discountBrandId: discount === 'Yes' ? formBrand : '' });
        const source = String(form.get('source') || '').trim()
        if (!source) throw new Error('Enter a sample or design code.')
        if (rawCatalogue().products.some(row => row.id !== record.id && row.status !== 'Removed' && row.source?.toLowerCase() === source.toLowerCase())) throw new Error('That sample code already exists.')
        if (!categories.some(item => item.id === formCategory) || !brands.some(item => item.id === formBrand && item.categoryIds.includes(formCategory))) throw new Error('Choose a valid category and brand.');
        if (previous && (previous.categoryId !== formCategory || (previous.brandId || 'unassigned') !== formBrand)) record.catalogueId = undefined;
        Object.assign(record, { source, categoryId: formCategory, brandId: formBrand, group: String(form.get('group') || 'Supplied samples'), description: String(form.get('description') || '').trim(), dimensions: String(form.get('dimensions') || '').trim(), finishes: String(form.get('finishes') || 'To be confirmed').split(',').map(value => value.trim()).filter(Boolean) })
        if (file?.size) record.thumbnail = undefined
      } else {
        const href = String(form.get('href') || '#designs').trim()
        if (!/^#[a-z][a-z0-9/?=&%:._-]*$/i.test(href)) throw new Error('Choose an internal destination beginning with #, such as #designs.')
        Object.assign(record, { title: name, body: String(form.get('description') || ''), action: String(form.get('action') || 'Explore'), href, sequence: Number(form.get('sequence')), expires: String(form.get('expires') || '') })
      }
      saveRecord(kind, record);
      if (kind === 'products') { const next = new URLSearchParams({ client: clientId, category: formCategory, brand: formBrand, record: record.id }); location.hash = 'products?' + next; setSelected(record.id); setEditing(null); }
      else { select(record.id); edit(null); }
      setMessage(`${name} saved.`)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Saving failed. Please retry.') }
    finally { setBusy(false) }
  }
  const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
  const groups = [...new Set(scopeRows.map(row => row.group || 'Supplied samples'))].sort(collator.compare)
  const featured = ['607', 'b-506', '216', '104']
  const featuredRank = (row: CatalogueRecord) => featured.includes(row.id) ? featured.indexOf(row.id) : featured.length
  const visible = scopeRows.filter(row => `${row.name} ${row.id} ${row.source || ''} ${row.group || ''}`.toLowerCase().includes(query.toLowerCase()) && (statusFilter === 'all' || row.status === statusFilter) && (groupFilter === 'all' || (row.group || 'Supplied samples') === groupFilter)).sort((a, b) => sort === 'name' ? collator.compare(a.name, b.name) : sort === 'updated' ? String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')) || collator.compare(a.source || a.name, b.source || b.name) : (sort === 'featured' ? featuredRank(a) - featuredRank(b) : 0) || collator.compare(a.source || a.name, b.source || b.name))
  const pageSize = 12
  const pages = Math.max(1, Math.ceil(visible.length / pageSize))
  const currentPage = Math.min(page, pages)
  const pageRows = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const published = scopeRows.filter(row => row.status === 'Published').length
  return <section className="shared-catalogue">
    <header className="catalogue-heading"><div><p className="eyebrow">{kind === 'products' ? 'The surface library' : 'Storefront content'}</p><ModuleTitle Icon={Icon} onBack={goBack} label={backLabel}>{kind === 'products' ? !client ? 'Clients' : brand ? brand.name + ' products' : category ? category.name + ' brands' : client.name + ' products' : 'Banners'}</ModuleTitle><p>{kind === 'products' ? brand ? 'Manage products in ' + category?.name + ' / ' + brand.name + '.' : category ? 'Choose a brand to view or add its products.' : client ? 'Choose a category, then a brand to manage its products.' : 'Choose a client to manage their products.' : 'Manage storefront imagery, display order and visibility.'}</p></div>{allowed('add') && !editing && !selected && (kind === 'banners' || (client && category && brand)) && <button className="catalogue-button" onClick={() => { edit('new'); setError(''); setMessage('') }}><Icon name="Plus" size={18} />Add {label}</button>}</header>
    {kind === 'products' && <nav className="catalogue-breadcrumb" aria-label="Product management path"><button onClick={() => chooseScope('', '', '')}>Clients</button>{client && <><Icon name="ChevronRight" size={14}/><button onClick={() => chooseScope()}>{client.name}</button></>}{category && <><Icon name="ChevronRight" size={14} /><button onClick={() => chooseScope(categoryId)}>{category.name}</button></>}{brand && <><Icon name="ChevronRight" size={14} /><button onClick={() => chooseScope(categoryId, brandId)}>{brand.name}</button></>}</nav>}
    {message && <p role="status" className="catalogue-notice">{message}</p>}
    {error && <p role="alert" className="catalogue-error">{error}</p>}
    {editing && allowed(editing === 'new' ? 'add' : 'edit') && (kind === 'banners' || (client && category && brand)) ? <form key={editing === 'new' ? 'new' : editing.id} className="catalogue-editor" onSubmit={submit}>
      <h2>{editing === 'new' ? 'Add' : 'Edit'} {label}</h2>
      <label>Name<input name="name" required defaultValue={editing === 'new' ? '' : editing.name} /></label>
      {kind === 'products' && <><label>Category<CatalogueSelect Icon={Icon} aria-label="Category" name="categoryId" required value={formCategory} onChange={event => { setFormCategory(event.target.value); setFormBrand('') }}><option value="">Choose category</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</CatalogueSelect></label><label>Brand<CatalogueSelect Icon={Icon} aria-label="Brand" name="brandId" required value={formBrand} onChange={event => setFormBrand(event.target.value)}><option value="">Choose brand</option>{brands.filter(item => item.categoryIds.includes(formCategory)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</CatalogueSelect></label><label>Client<input readOnly value={client?.name || ''}/></label><label>Available Qty<input name="quantity" type="number" min="0" step="1" defaultValue={editing === 'new' ? '' : String(editing.quantity || '')}/></label><label>Discount applicable<CatalogueSelect Icon={Icon} aria-label="Discount applicable" name="discount" defaultValue={editing === 'new' ? 'No' : String(editing.discount || 'No')}><option>No</option><option>Yes</option></CatalogueSelect></label><label>Discount Brand<input readOnly value={brands.find(x=>x.id===formBrand)?.name || ''}/></label><label>Discount type<CatalogueSelect Icon={Icon} aria-label="Discount type" name="discountType" defaultValue={editing === 'new' ? 'Percentage' : String(editing.discountType || 'Percentage')}><option value="Percentage">%</option><option>Amount</option></CatalogueSelect></label><label>Discount value<input name="discountValue" type="number" min="0" step="any" defaultValue={editing === 'new' ? '' : String(editing.discountValue || '')}/></label><label>Sample code<input name="source" required defaultValue={editing === 'new' ? '' : editing.source} /></label><label>Surface group<input name="group" defaultValue={editing === 'new' ? 'Supplied samples' : editing.group} /></label><label>Dimensions<input name="dimensions" defaultValue={editing === 'new' ? '' : editing.dimensions} placeholder="Leave blank when unconfirmed" /></label><label>Finishes, separated by commas<input name="finishes" defaultValue={editing === 'new' ? 'To be confirmed' : editing.finishes?.join(', ')} /></label></>}
      <label>Description<textarea name="description" defaultValue={editing === 'new' ? '' : editing.description || editing.body} /></label>
      <label>Image (JPG, PNG or WebP)<FileUpload Icon={Icon} aria-label="Image (JPG, PNG or WebP)" name="image" accept="image/jpeg,image/png,image/webp" placeholder="Attach an image" helper="JPG, PNG or WebP · maximum 12 MB" /></label>
      {editing !== 'new' && <img className="catalogue-edit-preview" src={editing.image} alt={editing.name} />}
      <label>Status<CatalogueSelect Icon={Icon} aria-label="Status" name="status" defaultValue={editing === 'new' ? 'Draft' : editing.status}><option>Draft</option><option>Published</option></CatalogueSelect></label>
      {kind === 'banners' && <><label>Display order<input name="sequence" type="number" min="1" required defaultValue={editing === 'new' ? 1 : editing.sequence} /></label><label>Expiry date<input name="expires" type="date" defaultValue={editing === 'new' ? '' : editing.expires} /></label><label>Destination<input name="href" required defaultValue={editing === 'new' ? '#designs' : editing.href} /></label><label>Button label<input name="action" defaultValue={editing === 'new' ? 'Explore' : editing.action} /></label></>}
      <div className="catalogue-actions"><button className="catalogue-button" disabled={busy} type="submit"><Icon name="Save" size={18} />{busy ? 'Saving…' : 'Save changes'}</button><button type="button" disabled={busy} onClick={() => edit(null)}>Cancel</button></div>
    </form> : selected ? <article className="catalogue-detail">
      <img src={selected.image} alt={selected.name} /><div><p>{kind === 'products' ? `${selected.source} · ${selected.status} · Demo specifications` : `${selected.status} · Demo banner`}</p><h2>{selected.name}</h2>{kind === 'products' && <p className="catalogue-association">{category?.name} / {brand?.name}</p>}<p>{selected.description || selected.body}</p>{kind === 'products' ? <><p>Available Qty: {String(selected.quantity)}</p><p>Discount: {selected.discount === 'Yes' ? String(selected.discountValue) + (selected.discountType === 'Percentage' ? '%' : ' amount') : 'Not applicable'}</p><p>{selected.dimensions}</p><p>{selected.finishes?.join(', ')}</p></> : <><p>Sequence: {String(selected.sequence)}</p><p>Destination: {String(selected.href)}</p><p>Expiry date: {String(selected.expires)}</p></>}<div className="catalogue-actions">{allowed('edit') && <><button className="catalogue-button" onClick={() => { edit(selected); setError('') }}><Icon name="Pencil" size={18} />Edit {label}</button><button onClick={() => setConfirm(true)}><Icon name="Trash2" size={18} />Remove {label}</button></>}</div>
      {allowed('edit') && confirm && <div className="catalogue-confirm" role="group" aria-label="Confirm removal"><p>Remove {selected.name} from the shared catalogue? It will no longer appear to Customers.</p><button onClick={() => { try { removeRecord(kind, selected.id); select(null); setConfirm(false); setMessage(`${selected.name} removed from the shared catalogue.`) } catch { setError('Removal failed. Please retry.') } }}>Confirm removal</button><button onClick={() => setConfirm(false)}>Cancel</button></div>}</div>
    </article> : kind === 'products' && !client ? <><label className="catalogue-search directory-search">Search clients<input type="search" value={query} placeholder="Client name or ID" onChange={e=>setQuery(e.target.value)}/></label><section className="catalogue-directory" aria-label="Choose client">{partners.clients.filter(item=>`${item.name} ${item.id}`.toLowerCase().includes(query.trim().toLowerCase())).map(item=><button key={item.id} onClick={()=>chooseScope('', '', item.id)}><Icon name="Building2" size={26}/><span><strong>{item.name}</strong><small>{item.id}</small></span><Icon name="ChevronRight" size={18}/></button>)}</section>{!partners.clients.some(item=>`${item.name} ${item.id}`.toLowerCase().includes(query.trim().toLowerCase())) && <p>No matching clients.</p>}</> : kind === 'products' && (!category || !brand) ? <><label className="catalogue-search directory-search">Search {category ? 'brands' : 'categories'}<input type="search" value={query} placeholder={category ? "Brand name or ID" : "Category name or ID"} onChange={e=>setQuery(e.target.value)}/></label><section className="catalogue-directory" aria-label={category ? 'Choose brand' : 'Choose category'}>
      {loading ? <p role="status">Loading categories…</p> : (category ? availableBrands : categories).filter(item=>`${item.name} ${item.id}`.toLowerCase().includes(query.trim().toLowerCase())).map(item => {
        const count = clientRows.filter(row => (row.categoryId || 'laminates') === (category ? categoryId : item.id) && (!category || (row.brandId || 'unassigned') === item.id)).length
        const image = clientRows.find(row => (row.categoryId || 'laminates') === (category ? categoryId : item.id) && (!category || (row.brandId || 'unassigned') === item.id))
        const preview = category ? image?.thumbnail || image?.image : assetUrl('assets/verified/' + item.id + '.jpg')
        return <button key={item.id} onClick={() => category ? chooseScope(categoryId, item.id) : chooseScope(item.id)}>{preview ? <img src={preview} alt="" title={category ? undefined : item.name + ' representative preview'} /> : <span className="catalogue-directory-icon"><Icon name="Building2" size={26} /></span>}<span><strong>{item.name}</strong>{category && <small>Brand ID: {item.id}</small>}<small>{count} {count === 1 ? 'product' : 'products'}{!category ? ' · ' + brands.filter(brand => brand.categoryIds.includes(item.id)).length + ' brands' : ''}</small></span><Icon name="ChevronRight" size={18} /></button>
      })}
    </section>{!loading && !(category ? availableBrands : categories).some(item=>`${item.name} ${item.id}`.toLowerCase().includes(query.trim().toLowerCase())) && <p>No matching {category ? 'brands' : 'categories'}.</p>}</> : kind === 'products' ? <>
      <div className="catalogue-overview-strip"><p><strong>{scopeRows.length}</strong> surfaces in your catalogue</p><span>{published} published · {scopeRows.length - published} drafts</span></div>
      <nav className="catalogue-material-tabs" aria-label="Browse surface groups"><button aria-pressed={groupFilter === 'all'} onClick={() => { setGroupFilter('all'); setPage(1) }}><Icon name="Layers3" size={18} />All surfaces<span>{scopeRows.length}</span></button>{groups.map(group => <button key={group} aria-pressed={groupFilter === group} onClick={() => { setGroupFilter(group); setPage(1) }}><img src={scopeRows.find(row => (row.group || 'Supplied samples') === group)?.thumbnail || scopeRows.find(row => (row.group || 'Supplied samples') === group)?.image} alt="" />{group}<span>{scopeRows.filter(row => (row.group || 'Supplied samples') === group).length}</span></button>)}</nav>
      <section className={`catalogue-library ${view === 'gallery' ? 'is-gallery' : ''}`} aria-label="Product catalogue">
        <div className="catalogue-toolbar">
          <label className="catalogue-search">Search products<div className="catalogue-search-control"><Icon name="Search" size={18} /><input type="search" value={query} placeholder="Search by name or sample code" onChange={event => { setQuery(event.target.value); setPage(1) }} /></div></label>
          <label>Status<CatalogueSelect Icon={Icon} aria-label="Filter by status" value={statusFilter} onChange={event => { setStatusFilter(event.target.value); setPage(1) }}><option value="all">All statuses</option><option>Published</option><option>Draft</option></CatalogueSelect></label>
          <label>Surface group<CatalogueSelect Icon={Icon} aria-label="Filter by surface group" value={groupFilter} onChange={event => { setGroupFilter(event.target.value); setPage(1) }}><option value="all">All groups</option>{groups.map(group => <option key={group}>{group}</option>)}</CatalogueSelect></label>
          <label>Sort by<CatalogueSelect Icon={Icon} aria-label="Sort products" value={sort} onChange={event => { setSort(event.target.value); setPage(1) }}><option value="featured">Featured materials</option><option value="code">Sample code</option><option value="name">Name A–Z</option><option value="updated">Recently updated</option></CatalogueSelect></label>
        </div>
        <div className="catalogue-list-heading"><span role="status">{loading ? 'Loading products…' : `${visible.length} ${visible.length === 1 ? 'product' : 'products'}${groupFilter !== 'all' ? ' · ' + groupFilter : ''}`}</span><div className="catalogue-view-switch" role="group" aria-label="Product display"><button aria-label="Gallery view" aria-pressed={view === 'gallery'} onClick={() => setView('gallery')}><Icon name="LayoutGrid" size={18} /></button><button aria-label="List view" aria-pressed={view === 'list'} onClick={() => setView('list')}><Icon name="List" size={18} /></button></div></div>
        {(query || statusFilter !== 'all' || groupFilter !== 'all') && <div className="catalogue-active-filters"><span>Filtered results</span>{query && <button onClick={() => { setQuery(''); setPage(1) }}>Search: {query}<Icon name="X" size={14} /></button>}{statusFilter !== 'all' && <button onClick={() => { setStatusFilter('all'); setPage(1) }}>{statusFilter}<Icon name="X" size={14} /></button>}{groupFilter !== 'all' && <button onClick={() => { setGroupFilter('all'); setPage(1) }}>{groupFilter}<Icon name="X" size={14} /></button>}</div>}
        {view === 'gallery' ? <div className="catalogue-gallery">{pageRows.map(row => <article className="catalogue-gallery-card" key={row.id}>
          <div className="catalogue-gallery-media"><button className="catalogue-product-open catalogue-swatch-open" onClick={() => { select(row.id); setConfirm(false) }} aria-label={`Open ${row.name}`}><img src={row.image} alt={`${row.name} · supplied sample ${row.source}`} loading="lazy" /><span className="sr-only">{row.name}</span></button><span className="gallery-sample-code">{row.source}</span><span className={`catalogue-record-status gallery-status ${row.status === 'Published' ? 'is-published' : ''}`}>{row.status}</span></div>
          <div className="catalogue-gallery-copy"><p>{row.group || 'Supplied samples'}</p><h2><button onClick={() => { select(row.id); setConfirm(false) }}>{row.name}</button></h2><div className="catalogue-gallery-actions"><button onClick={() => setPreview(row)}><Icon name="ScanEye" size={18} />Quick view</button>{allowed('edit') && <button aria-label={`Edit ${row.name}`} onClick={() => { select(row.id); edit(row) }}><Icon name="Pencil" size={18} />Edit</button>}</div></div>
        </article>)}</div> : <div className="catalogue-table-wrap"><table className="catalogue-table"><thead><tr><th scope="col">Product</th><th scope="col" className="catalogue-code-cell">Code</th><th scope="col" className="catalogue-group-cell">Surface group</th><th scope="col">Status</th><th scope="col" className="catalogue-updated-cell">Last updated</th><th scope="col"><span className="sr-only">Open product</span></th></tr></thead><tbody>{pageRows.map(row => <tr key={row.id}>
          <td><button className="catalogue-product-open" onClick={() => { select(row.id); setConfirm(false) }} aria-label={`Open ${row.name}`}><img src={row.thumbnail || row.image} alt="" loading="lazy" /><span><strong>{row.name}</strong><small>{row.source}</small></span></button></td>
          <td className="catalogue-code-cell">{row.source}</td><td className="catalogue-group-cell">{row.group || 'Supplied samples'}</td><td><span className={`catalogue-record-status ${row.status === 'Published' ? 'is-published' : ''}`}>{row.status}</span></td>
          <td className="catalogue-updated-cell">{typeof row.updatedAt === 'string' ? new Date(row.updatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : <span title="No edit date recorded">—</span>}</td><td><button className="catalogue-row-action" aria-label={`View details for ${row.name}`} onClick={() => { select(row.id); setConfirm(false) }}><Icon name="ChevronRight" size={18} /></button></td>
        </tr>)}</tbody></table></div>}
        {!loading && !visible.length && <div className="catalogue-empty"><Icon name="SearchX" size={28} /><h3>No matching products</h3><p>Change your search or clear the filters.</p><button onClick={() => { setQuery(''); setStatusFilter('all'); setGroupFilter('all'); setPage(1) }}>Clear filters</button></div>}
        <footer className="catalogue-pagination"><span>{visible.length ? `${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, visible.length)} of ${visible.length}` : '0 products'}</span><div><button aria-label="Previous product page" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}><Icon name="ChevronLeft" size={18} /></button><span>Page {currentPage} of {pages}</span><button aria-label="Next product page" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}><Icon name="ChevronRight" size={18} /></button></div></footer>
      </section>
    </> : <><label className="catalogue-search">Search {kind}<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label><p role="status">{loading ? 'Loading supplied catalogue…' : `${visible.length} ${kind}`}</p><div className="catalogue-items">{visible.map(row => <button key={row.id} onClick={() => { select(row.id); setConfirm(false) }}><img src={row.thumbnail || row.image || assetUrl('assets/interior.jpg')} alt="" loading="lazy" /><span><strong>{row.name}</strong><small>{row.source} · {row.status}</small></span><Icon name="ChevronRight" size={18} /></button>)}</div>{!loading && !visible.length && <p>No matching {kind}. Change your search or add a {label}.</p>}</>}
    <dialog className="catalogue-quick-view" ref={previewDialog} onClose={() => setPreview(null)} onClick={event => { if (event.target === event.currentTarget) previewDialog.current?.close() }} aria-label={preview ? `Quick view of ${preview.name}` : 'Product quick view'}>{preview && <><header><div><p className="eyebrow">Sample {preview.source}</p><h2>{preview.name}</h2></div><button aria-label="Close quick view" onClick={() => previewDialog.current?.close()}><Icon name="X" size={20} /></button></header><img src={preview.image} alt={preview.name} /><p>{preview.group || 'Supplied samples'} · {preview.finishes?.join(', ') || 'Finish to be confirmed'}</p><p className="quick-view-note">Confirm colour, scale and finish with a physical sample.</p><button className="catalogue-button" onClick={() => { previewDialog.current?.close(); select(preview.id) }}>Open product details<Icon name="ArrowRight" size={18} /></button></>}</dialog>
  </section>
}
