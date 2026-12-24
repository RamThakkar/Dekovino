import {
  useBrandCatalogues,
  useBrands,
  useCatalogueMutation,
  useCategories,
  useClient,
  useClients,
  type Brand,
  type Category,
} from "@dekovino/api-client"
import { can, useClientBrands } from "@dekovino/admin-console"
import { FILE_RULES, QueryState, fileProblem, formError, useApi, useListPage, useNotify, useSession, useTransient, useClearOnChange } from "@dekovino/app-shell"
import { CheckboxDropdown } from "@dekovino/portal-kit/CheckboxDropdown"
import { Pagination } from "@dekovino/portal-kit/Pagination"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import { usePdfViewer } from "@dekovino/portal-kit/PdfViewer"
import { Fragment, useEffect, useState, type FormEvent } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"

const statusLabels: Record<Brand["status"], string> = { PendingActivation: "Pending activation", Active: "Active", Expired: "Expired", Revoked: "Revoked" }
const today = () => new Date().toLocaleDateString("en-CA")
const addDays = (days: number) => { const date = new Date(); date.setDate(date.getDate() + days); return date.toLocaleDateString("en-CA") }
const tomorrow = () => addDays(1)
const defaultEndDate = () => addDays(10)
const formatDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
const formatSize = (bytes: number) => bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`
const brandPath = () => { const params = new URLSearchParams(location.hash.split("?")[1] || ""); return { clientId: params.get("client") || "", brandId: params.get("brand") || "" } }

function Thumbnail({ brand }: { brand: Brand }) {
  const [failed, setFailed] = useState(false)
  return brand.thumbnailUrl && !failed
    ? <img className="brand-thumbnail" src={brand.thumbnailUrl} alt={`${brand.name} thumbnail`} onError={() => setFailed(true)} />
    : <span className="brand-thumbnail brand-thumbnail-empty" role="img" aria-label="No thumbnail"><LocalIcon name="Image" size={20} /></span>
}

/**
 * Brand Management on the API: choose a client, see and search their brands, register a brand
 * (categories, dates and a thumbnail upload), activate or renew its access, and list the
 * e-catalogues assigned to a brand. What a user may do follows SuperAdmin.Brands.*.
 */
export function BrandManagement() {
  const api = useApi()
  const notify = useNotify()
  const { user } = useSession()
  const canAdd = can(user, "Brands", "Add")
  const canEdit = can(user, "Brands", "Edit")
  const [path, setPath] = useState(brandPath)
  const viewer = usePdfViewer()
  const [adding, setAdding] = useState(false)
  const [error, setError] = useTransient("", 10000)
  useClearOnChange(setError, adding)
  const [renewId, setRenewId] = useState("")
  const [renewDate, setRenewDate] = useState("")
  const [thumbnail, setThumbnail] = useState<File | null>(null)
  const [chosenCategory, setChosenCategory] = useState("")
  const [categoryImage, setCategoryImage] = useState<File | null>(null)
  // "Add new category" inside the Product Category list, as in the design.
  const [newCategory, setNewCategory] = useState<string | null>(null)
  // Edit (rename) or remove a category from the same list: one row at a time.
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)

  // One search box and pager: the clients, or the chosen client's brands.
  const listPage = useListPage({ resetOn: [path.clientId] })
  const search = listPage.search ?? ""
  const clients = useClients(api.partners, { ...(!path.clientId ? { search: listPage.search, ...listPage.page } : { pageSize: 1 }) })
  const client = useClient(api.partners, path.clientId || undefined)
  const brands = useBrands(api.catalogue, path.clientId || undefined, search, listPage.page)
  // A brand opened from the list is on its page; a link straight to a brand looks in the first 100.
  const brandLookup = useBrands(api.catalogue, path.brandId ? path.clientId : undefined, "", { pageSize: 100 })
  const brand = brands.data?.items.find(item => item.id === path.brandId) ?? brandLookup.data?.items.find(item => item.id === path.brandId)
  const catalogues = useBrandCatalogues(api.catalogue, path.brandId || undefined)
  const categories = useCategories(api.catalogue)

  const createCategory = useCatalogueMutation((name: string) => api.catalogue.createCategory({ name, slug: null, sortOrder: (categories.data?.length ?? 0) + 1 }))
  const addCategory = () => {
    const name = (newCategory ?? "").trim()
    if (!name) { setError("Enter the category name."); return }
    createCategory.mutate(name, { onSuccess: created => { setChosenCategory(created.id); setCategoryImage(null); setNewCategory(null); setError("") }, onError: problem => setError(problem instanceof Error ? problem.message : "The category could not be added.") })
  }
  const changeCategory = useCatalogueMutation(({ category, name, isActive }: { category: Category; name: string; isActive: boolean }) =>
    api.catalogue.updateCategory(category.id, { name, sortOrder: category.sortOrder, isActive }))
  const saveCategoryName = (category: Category) => {
    const name = (editing?.name ?? "").trim()
    if (!name) { setError("Enter the category name."); return }
    changeCategory.mutate({ category, name, isActive: true }, { onSuccess: updated => { setEditing(null); setError(""); notify.success(`Category renamed to ${updated.name}.`) }, onError: problem => setError(formError(problem)) })
  }
  const removeCategory = (category: Category) => changeCategory.mutate({ category, name: category.name, isActive: false }, {
    onSuccess: () => { setRemoving(null); setError(""); notify.success(`${category.name} is removed.`); if (chosenCategory === category.id) { setChosenCategory(""); setCategoryImage(null) } },
    onError: problem => { setRemoving(null); setError(formError(problem)) },
  })
  const register = useCatalogueMutation(async ({ form, category }: { form: FormData; category?: Category }) => {
    // The category's shared picture is saved on the category first, so it is there when the brand shows up on the storefront.
    if (category && categoryImage) {
      const key = await api.files.upload("category-thumbnail", categoryImage)
      await api.catalogue.updateCategory(category.id, { name: category.name, sortOrder: category.sortOrder, isActive: category.isActive, thumbnailUploadKey: key })
    }
    const thumbnailUploadKey = thumbnail ? await api.files.upload("brand-thumbnail", thumbnail) : null
    return api.catalogue.registerBrand(path.clientId, {
      name: String(form.get("name") ?? "").trim(),
      categoryIds: [String(form.get("categoryIds") ?? "")],
      onboardedOn: String(form.get("onboarded") ?? ""),
      accessValidTill: String(form.get("validTill") ?? ""),
      thumbnailUploadKey,
    })
  })
  const revoke = useCatalogueMutation((id: string) => api.catalogue.revokeBrand(id))
  const [revokeId, setRevokeId] = useState("")
  const activate = useCatalogueMutation(({ id, date }: { id: string; date: string }) => api.catalogue.activateBrand(id, date))

  const setSearchText = listPage.setQuery
  useEffect(() => {
    const update = () => { setPath(brandPath()); setAdding(false); setRenewId(""); setSearchText(""); setError("") }
    window.addEventListener("hashchange", update)
    window.addEventListener("popstate", update)
    return () => { window.removeEventListener("hashchange", update); window.removeEventListener("popstate", update) }
  }, [setSearchText, setError])

  function navigate(clientId = "", brandId = "") {
    const params = new URLSearchParams()
    if (clientId) params.set("client", clientId)
    if (brandId) params.set("brand", brandId)
    window.history.pushState(null, "", `#brand-management${params.size ? `?${params}` : ""}`)
    setPath({ clientId, brandId }); setAdding(false); setThumbnail(null); setRenewId(""); if (!brandId) listPage.setQuery(""); setError("")
  }

  function closeAdd() { setAdding(false); setThumbnail(null); setChosenCategory(""); setCategoryImage(null); setError("") }

  async function addBrand(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get("name") ?? "").trim()
    const onboarded = String(form.get("onboarded") ?? "")
    const validTill = String(form.get("validTill") ?? "")
    if (!name) { setError("Enter the brand name."); return }
    if (!onboarded) { setError("Choose the onboard date."); return }
    if (!validTill) { setError("Choose the access validity date."); return }
    if (!form.get("categoryIds")) { setError("Choose the product category."); return }
    if (onboarded < today()) { setError("The onboard date cannot be in the past."); return }
    if (validTill < onboarded) { setError("Access validity must be on or after the onboard date."); return }
    const badFile = (thumbnail && fileProblem(thumbnail, FILE_RULES.thumbnail)) || (categoryImage && fileProblem(categoryImage, FILE_RULES.thumbnail))
    if (badFile) { setError(badFile); return }
    setError("")
    try {
      const created = await register.mutateAsync({ form, category: categories.data?.find(item => item.id === chosenCategory) })
      setAdding(false)
      setThumbnail(null)
      notify.success(`${created.name} added (${created.code}). Activate access when ready.`)
    } catch (caught) {
      setError(formError(caught))
    }
  }

  async function activateBrand(item: Brand) {
    if (!renewDate || renewDate <= today()) { setError("Choose an access validity date after today."); return }
    setError("")
    try {
      await activate.mutateAsync({ id: item.id, date: renewDate })
      setRenewId(""); setRenewDate("")
      notify.success(`${item.name} access is active until ${formatDate(renewDate)}.`)
    } catch (caught) {
      setError(formError(caught))
    }
  }

  async function revokeBrand(item: Brand) {
    setError("")
    try {
      await revoke.mutateAsync(item.id)
      setRevokeId("")
      notify.success(`${item.name} access is revoked. It is hidden from customers until you restore it.`)
    } catch (caught) {
      setError(formError(caught))
    }
  }

  const empty = (title: string, description: string) => <div className="product-empty"><LocalIcon name="PackageOpen" size={25} /><h2>{title}</h2><p>{description}</p></div>
  const back = (label: string, onClick: () => void) => <Button variant="outline" className="product-back" onClick={onClick}><LocalIcon name="ArrowLeft" size={18} data-icon="inline-start" />{label}</Button>
  const searchBox = (label: string) => <div className="product-toolbar"><label htmlFor="brand-search">{label}</label><div className="product-search-field"><LocalIcon name="Search" size={18} /><Input id="brand-search" {...listPage.searchProps} placeholder={label} /></div></div>
  const owner = client.data
  const brandCounts = useClientBrands(!path.clientId ? (clients.data?.items ?? []).map(item => item.id) : [])

  return <section className="product-workspace brand-workspace">
    <div className="section-heading"><div><p className="eyebrow">Client management</p><ModuleTitle Icon={LocalIcon} onBack={() => { location.hash = "overview" }}>Brand Management</ModuleTitle><p>Browse clients, manage their brands and review catalogs assigned to each brand.</p></div>{owner && !path.brandId && !adding && canAdd && <Button onClick={() => { setAdding(true); setError("") }}><LocalIcon name="Plus" size={18} data-icon="inline-start" />Add New Brand</Button>}</div>
    {path.clientId && <nav className="product-crumbs" aria-label="Brand location"><button type="button" onClick={() => navigate()}>Clients</button>{owner && <><LocalIcon name="ChevronRight" size={15} />{path.brandId || adding ? <button type="button" onClick={() => navigate(owner.id)}>{owner.name}</button> : <span aria-current="page">{owner.name}</span>}</>}{brand && <><LocalIcon name="ChevronRight" size={15} /><span aria-current="page">{brand.name}</span></>}{adding && <><LocalIcon name="ChevronRight" size={15} /><span aria-current="page">Add New Brand</span></>}</nav>}

    {adding && owner ? <div className="product-detail-page">{back(`Back to ${owner.name}`, closeAdd)}<Card><CardHeader><CardTitle>Add New Brand</CardTitle><CardDescription>For {owner.name} · Brand ID is generated on save.</CardDescription></CardHeader><CardContent>
      <form noValidate data-validate onSubmit={event => void addBrand(event)}>
        <div className="brand-form-grid">
          <label>Brand Name *<Input name="name" required maxLength={100} /></label>
          <div className="brand-categories" role="group" aria-labelledby="brand-categories-label"><span id="brand-categories-label">Product Category *</span>
            <QueryState query={categories} label="the categories">{items =>
              <CheckboxDropdown Icon={LocalIcon} closeOnChange placeholder="Choose product category *" summary={items.find(category => category.id === chosenCategory)?.name ?? ""}>
                {items.map(category => editing?.id === category.id
                  ? <div key={category.id} className="brand-category-row brand-category-edit">
                    <Input aria-label={`Rename ${category.name}`} value={editing.name} maxLength={100} autoFocus
                      onChange={event => { event.stopPropagation(); setEditing({ id: category.id, name: event.target.value }) }}
                      onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); saveCategoryName(category) } }} />
                    <Button type="button" onClick={() => saveCategoryName(category)} disabled={changeCategory.isPending}>Save</Button>
                    <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                  </div>
                  : removing === category.id
                    ? <div key={category.id} className="brand-category-row brand-category-confirm" role="alertdialog" aria-label={`Remove ${category.name}`}>
                      <span>Remove "{category.name}"? It is removed from every list.</span>
                      <Button type="button" variant="destructive" onClick={() => removeCategory(category)} disabled={changeCategory.isPending}>Remove</Button>
                      <Button type="button" variant="outline" onClick={() => setRemoving(null)}>Cancel</Button>
                    </div>
                    : <div key={category.id} className="brand-category-row">
                      <label title={category.name}><input type="radio" name="categoryIds" value={category.id} checked={chosenCategory === category.id}
                        onChange={() => { setChosenCategory(category.id); setCategoryImage(null) }} /><span>{category.name}</span></label>
                      <span className="brand-category-actions">
                        <button type="button" className="brand-category-icon" aria-label={`Edit ${category.name}`} onClick={() => { setRemoving(null); setEditing({ id: category.id, name: category.name }) }}><LocalIcon name="Pencil" size={16} /></button>
                        <button type="button" className="brand-category-icon" aria-label={`Delete ${category.name}`} onClick={() => { setEditing(null); setRemoving(category.id) }}><LocalIcon name="Trash2" size={16} /></button>
                      </span>
                    </div>)}
                {newCategory === null
                  ? <button type="button" className="brand-category-add" onClick={() => setNewCategory("")}><LocalIcon name="Plus" size={18} />Add new category</button>
                  : <div className="brand-category-new">
                    <Input aria-label="New category name" placeholder="New category name" value={newCategory} maxLength={100} autoFocus
                      onChange={event => { event.stopPropagation(); setNewCategory(event.target.value) }}
                      onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); addCategory() } }} />
                    <Button type="button" onClick={addCategory} disabled={createCategory.isPending}>Add item</Button>
                    <Button type="button" variant="outline" onClick={() => setNewCategory(null)}>Cancel</Button>
                  </div>}
              </CheckboxDropdown>}</QueryState>
          </div>
          {(() => {
            const picked = categories.data?.find(category => category.id === chosenCategory)
            return picked ? <div className="category-thumbnails"><div className="category-thumbnail-row">
              {picked.thumbnailUrl && !categoryImage && <img src={picked.thumbnailUrl} alt={`${picked.name} category thumbnail`} />}
              <div className="brand-image-field"><label htmlFor="category-thumbnail-upload">{picked.name} · Category thumbnail</label>
                <div className="upload-control"><LocalIcon name="Paperclip" size={20} /><span className="upload-copy"><strong>{categoryImage?.name ?? (picked.thumbnailUrl ? "Replace the category image" : "Attach category image")}</strong>
                  <small>{categoryImage ? "Choose a different image" : "Separate from the brand thumbnail · PNG, JPG or WebP · up to 5 MB"}</small></span><span className="upload-browse">Browse</span>
                  <Input id="category-thumbnail-upload" type="file" accept="image/png,image/jpeg,image/webp" onChange={event => setCategoryImage(event.target.files?.[0] ?? null)} /></div>
                <small>Shared category image, shown on the storefront's category cards.</small></div>
            </div></div> : null
          })()}
          <label>Onboard Date *<Input name="onboarded" type="date" min={today()} defaultValue={today()} required /></label>
          <label>Brand Access Validity Date *<Input name="validTill" type="date" min={tomorrow()} defaultValue={defaultEndDate()} required /></label>
          <div className="brand-image-field"><label htmlFor="brand-thumbnail-upload">Thumbnail Image</label><div className="upload-control"><LocalIcon name="Paperclip" size={20} /><span className="upload-copy"><strong>{thumbnail?.name ?? "Attach an image"}</strong><small>{thumbnail ? "Choose a different image" : "PNG, JPG or WebP · up to 5 MB"}</small></span><span className="upload-browse">Browse</span><Input id="brand-thumbnail-upload" type="file" accept="image/png,image/jpeg,image/webp" onChange={event => setThumbnail(event.target.files?.[0] ?? null)} /></div></div>
        </div>
        {error && <p className="brand-error" role="alert">{error}</p>}
        <div className="form-actions"><Button type="submit" disabled={register.isPending}><LocalIcon name="Save" size={18} data-icon="inline-start" />{register.isPending ? "Saving…" : "Save Brand"}</Button><Button type="button" variant="outline" onClick={closeAdd}>Cancel</Button></div>
      </form>
    </CardContent></Card></div>

    : path.brandId && path.clientId ? <div className="product-detail-page">{back(`Back to ${owner?.name ?? "client"} brands`, () => navigate(path.clientId))}
      <QueryState query={brandLookup} label="the brand">{() => brand ? <>
        <div className="product-list-head"><div className="brand-catalog-heading"><Thumbnail brand={brand} /><div><h2>{brand.name} · Catalogs</h2><p>{brand.code} · {catalogues.data?.length ?? 0} {catalogues.data?.length === 1 ? "catalog" : "catalogs"} assigned</p></div></div><Badge variant="outline">{statusLabels[brand.status]}</Badge></div>
        <QueryState query={catalogues} label="the catalogs">{items => <div className="product-table-wrap"><table className="product-table"><thead><tr><th>Catalog ID</th><th>Catalog Name</th><th>Product Category</th><th>Designs</th><th>File</th></tr></thead><tbody>{items.map(item => <tr key={item.id}><td>{item.code}</td><td>{item.name}</td><td>{item.category?.name ?? "Not set"}</td><td>{item.productCount}</td><td><button type="button" className="pdf-open-link" onClick={() => viewer.open({ url: item.downloadUrl, title: item.name, subtitle: [brand.name, item.category?.name].filter(Boolean).join(" · ") })}>PDF · {formatSize(item.sizeBytes)}</button></td></tr>)}</tbody></table>{!items.length && empty("No catalogs assigned", "Catalogs appear here when an e-catalogue is uploaded for this brand.")}</div>}</QueryState>
      </> : empty("Brand not found", "This brand does not belong to the chosen client.")}</QueryState>
    </div>

    : path.clientId ? <div className="product-detail-page">
      {back("Back to clients", () => navigate())}
      <div className="product-list-head"><div><h2>{owner?.name ?? "Client"} · Brands</h2><p>{owner?.code} · {brands.data?.totalCount ?? 0} {brands.data?.totalCount === 1 ? "brand" : "brands"}</p></div></div>
      {searchBox("Search brands")}
      {error && !adding && !renewId && <p className="brand-error" role="alert">{error}</p>}
      <QueryState query={brands} label="the brands">{page => <div className="product-table-wrap"><table className="product-table brand-table"><thead><tr><th>Brand</th><th>Product Categories</th><th>Onboard Date</th><th>Access Validity</th><th>Action</th></tr></thead><tbody>{page.items.map(item => <Fragment key={item.id}><tr>
        <td><div className="brand-identity"><Thumbnail brand={item} /><span><button type="button" className="product-table-link" onClick={() => navigate(path.clientId, item.id)}>{item.name}</button><small>{item.code} · {item.productCount} {item.productCount === 1 ? "product" : "products"}</small></span></div></td>
        <td>{item.categories.map(category => category.name).join(", ") || "None"}</td><td>{formatDate(item.onboardedOn)}</td><td><div className="brand-access"><strong>{formatDate(item.accessValidTill)}</strong><Badge variant={item.status === "Active" ? "secondary" : "outline"}>{statusLabels[item.status]}</Badge></div></td>
        <td><div className="brand-actions">{canEdit && <Button variant="outline" size="sm" onClick={() => { setRenewId(renewId === item.id ? "" : item.id); setRenewDate(item.accessValidTill > today() ? item.accessValidTill : defaultEndDate()); setError("") }}>{item.status === "PendingActivation" ? "Activate" : item.status === "Revoked" ? "Restore" : "Renew"}</Button>}{canEdit && item.status !== "PendingActivation" && item.status !== "Revoked" && <Button variant="outline" size="sm" className="brand-revoke" onClick={() => { setRevokeId(revokeId === item.id ? "" : item.id); setRenewId(""); setError("") }}>Revoke access</Button>}</div></td>
      </tr>{revokeId === item.id && <tr><td colSpan={5}><div className="brand-renew"><strong>Revoke {item.name}?</strong><span>Its products leave the storefront at once. Orders already paid are not affected. You can restore it later.</span><Button size="sm" disabled={revoke.isPending} onClick={() => void revokeBrand(item)}>Yes, revoke access</Button><Button size="sm" variant="ghost" onClick={() => { setRevokeId(""); setError("") }}>Cancel</Button>{error && <span role="alert">{error}</span>}</div></td></tr>}{renewId === item.id && <tr><td colSpan={5}><div className="brand-renew"><label htmlFor={`renew-${item.id}`}>{item.status === "PendingActivation" ? "Activate access until" : item.status === "Revoked" ? "Restore access until" : "Renew access until"}</label><Input id={`renew-${item.id}`} type="date" min={tomorrow()} value={renewDate} onChange={event => setRenewDate(event.target.value)} /><Button size="sm" disabled={activate.isPending} onClick={() => void activateBrand(item)}>Save access</Button><Button size="sm" variant="ghost" onClick={() => { setRenewId(""); setError("") }}>Cancel</Button>{error && <span role="alert">{error}</span>}</div></td></tr>}</Fragment>)}</tbody></table>{!page.items.length && empty(search ? "No matching brands" : "No brands yet", search ? "Try another brand name or ID." : "Add the first brand for this client.")}
        <Pagination label="brands" pageNumber={listPage.pageNumber} pageSize={listPage.pageSize} totalCount={page.totalCount} onPage={listPage.setPage} onPageSize={listPage.setPageSize} busy={brands.isPlaceholderData} /></div>}</QueryState>
    </div>

    : <><div className="product-list-head"><div><h2>Clients</h2><p>{clients.data?.totalCount ?? 0} {clients.data?.totalCount === 1 ? "client" : "clients"} in this directory</p></div></div>
      {searchBox("Search clients")}
      <QueryState query={clients} label="the clients">{page => <div className="product-table-wrap"><table className="product-table"><thead><tr><th>Client ID</th><th>Client Name</th><th>Brands</th><th><span className="sr-only">Open client</span></th></tr></thead><tbody>{page.items.map(item => <tr key={item.id}><td>{item.code}</td><td><button type="button" className="product-table-link" onClick={() => navigate(item.id)}>{item.name}</button></td><td>{brandCounts.get(item.id)?.total ?? "…"}</td><td><button type="button" className="product-open" aria-label={`Open ${item.name} brands`} onClick={() => navigate(item.id)}><LocalIcon name="ArrowRight" size={17} /></button></td></tr>)}</tbody></table>{!page.items.length && empty(search ? "No matching clients" : "No clients yet", search ? "Try another client name or ID." : "Onboard a client to manage its brands.")}
        <Pagination label="clients" pageNumber={listPage.pageNumber} pageSize={listPage.pageSize} totalCount={page.totalCount} onPage={listPage.setPage} onPageSize={listPage.setPageSize} busy={clients.isPlaceholderData} /></div>}</QueryState>
    </>}
    {viewer.element}
  </section>
}
