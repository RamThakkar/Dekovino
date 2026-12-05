import { fillDemoFields } from "@dekovino/portal-kit/demo-records"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import { Fragment, useEffect, useState, type FormEvent } from "react"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { productCatalogues, type Row } from "./data"

type Brand = {
  id: string
  clientId: string
  name: string
  categories: string
  onboarded: string
  validTill: string
  thumbnail: string
  status: "Active" | "Pending activation"
}

const storageKey = "dk-admin-brands-v1"
const catalogueCoverPhotos: Record<string, string> = {
  "BRD-001": "photo-1762978902169-e5789f7b56b8",
  "BRD-002": "photo-1621295693450-080546d2ec8e",
  "BRD-003": "photo-1678794792916-e5cb1217bed1",
  "BRD-004": "photo-1759078145149-ff7d5f5ebe6e",
  "BRD-005": "photo-1566041510394-cf7c8fe21800",
}
const catalogueCover = (id: string) => catalogueCoverPhotos[id] ? `https://images.unsplash.com/${catalogueCoverPhotos[id]}?auto=format&fit=crop&w=512&h=512&q=80` : ""
const isSampleCover = (brand: Brand) => brand.thumbnail.startsWith("https://images.unsplash.com/")
const today = () => new Date().toLocaleDateString("en-CA")
const formatDate = (value: string) => value ? new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "Pending"
const brandStatus = (brand: Brand) => brand.status === "Pending activation" || !brand.validTill ? "Pending activation" : brand.validTill < today() ? "Expired" : "Active"
const brandPath = () => { const params = new URLSearchParams(location.hash.split("?")[1] || ""); return { clientId: params.get("client") || "", brandId: params.get("brand") || "" } }

function readBrands(clients: Row[]): Brand[] {
  let brands: Brand[] = []
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || "null")
    if (Array.isArray(stored)) brands = stored.filter(item => item && typeof item.id === "string" && typeof item.clientId === "string") as Brand[]
  } catch { /* Use client records when the browser copy cannot be read. */ }
  for (const item of productCatalogues) {
    if (!brands.some(brand => brand.id === item.id || brand.clientId === "CLI-0001" && brand.name.toLowerCase() === item.name.toLowerCase())) {
      brands.push({ id: item.id, clientId: "CLI-0001", name: item.name, categories: item.category, onboarded: "", validTill: "", thumbnail: catalogueCover(item.id), status: "Pending activation" })
    }
  }
  let next = Math.max(0, ...brands.map(item => Number(item.id.split("-").at(-1)) || 0)) + 1
  for (const client of clients) {
    for (const name of (client.brands || "").split(",").map(value => value.trim()).filter(Boolean)) {
      if (!brands.some(brand => brand.clientId === client.id && brand.name.toLowerCase() === name.toLowerCase())) {
        brands.push({ id: `BRD-${String(next++).padStart(3, "0")}`, clientId: client.id, name, categories: "", onboarded: client.onboarded || "", validTill: client.validTill || "", thumbnail: "", status: "Active" })
      }
    }
  }
  return brands.map(brand=>fillDemoFields(brand,{categories:"Laminates",onboarded:"2026-11-01",validTill:"2027-11-01"})).map(brand => brand.clientId === "CLI-0001" && !brand.thumbnail && catalogueCoverPhotos[brand.id] ? { ...brand, thumbnail: catalogueCover(brand.id) } : brand)
}

async function imageData(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Choose a PNG, JPEG or WebP image.")
  if (file.size > 5_000_000) throw new Error("Choose an image smaller than 5 MB.")
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 320 / bitmap.width, 240 / bitmap.height)
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL("image/jpeg", .78)
}

function Thumbnail({ brand }: { brand: Brand }) {
  const [failed, setFailed] = useState(false)
  return brand.thumbnail && !failed ? <img className="brand-thumbnail" src={brand.thumbnail} alt={isSampleCover(brand) ? `Illustrative cover for ${brand.name}` : `${brand.name} thumbnail`} onError={() => setFailed(true)} /> : <img className="brand-thumbnail" src="../assets/supplied/607-thumb.jpg" alt="Illustrative surface sample; brand artwork not supplied" />
}

export function BrandManagement({ clients, products }: { clients: Row[]; products: Row[] }) {
  const [brands, setBrands] = useState<Brand[]>(() => readBrands(clients))
  const [path, setPath] = useState(brandPath)
  const [query, setQuery] = useState("")
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState("")
  const [thumbnail, setThumbnail] = useState("")
  const [thumbnailName, setThumbnailName] = useState("")
  const [renewId, setRenewId] = useState("")
  const [renewDate, setRenewDate] = useState("")
  const [message, setMessage] = useState("")
  const client = clients.find(item => item.id === path.clientId)
  const brand = brands.find(item => item.id === path.brandId && item.clientId === path.clientId)
  const clientBrands = brands.filter(item => item.clientId === path.clientId)
  const catalogs = brand && client ? [...new Map(products.filter(item => item.client === client.name && (item.brandId === brand.id || item.brand?.trim().toLowerCase() === brand.name.toLowerCase()) && item.catalogueId).map(item => [item.catalogueId, item])).values()] : []
  const search = query.trim().toLowerCase()
  const matchingClients = clients.filter(item => `${item.id} ${item.name}`.toLowerCase().includes(search))
  const matchingBrands = clientBrands.filter(item => `${item.id} ${item.name} ${item.categories}`.toLowerCase().includes(search))
  const matchingCatalogs = catalogs.filter(item => `${item.catalogueId} ${item.catalogue} ${item.category}`.toLowerCase().includes(search))

  useEffect(() => { localStorage.setItem(storageKey, JSON.stringify(brands)) }, [brands])
  useEffect(() => {
    const update = () => { setPath(brandPath()); setAdding(false); setRenewId(""); setQuery("") }
    window.addEventListener("hashchange", update)
    window.addEventListener("popstate", update)
    return () => { window.removeEventListener("hashchange", update); window.removeEventListener("popstate", update) }
  }, [])

  function navigate(clientId = "", brandId = "") {
    const params = new URLSearchParams()
    if (clientId) params.set("client", clientId)
    if (brandId) params.set("brand", brandId)
    window.history.pushState(null, "", `#brand-management${params.size ? `?${params}` : ""}`)
    setPath({ clientId, brandId }); setAdding(false); setThumbnail(""); setThumbnailName(""); setRenewId(""); setQuery(""); setError(""); setMessage("")
  }

  function closeAdd() { setAdding(false); setThumbnail(""); setThumbnailName(""); setError("") }

  function addBrand(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!client) return
    const values = new FormData(event.currentTarget)
    const name = String(values.get("name") || "").trim()
    const categories = String(values.get("categories") || "").split(",").map(value => value.trim()).filter(Boolean).join(", ")
    const onboarded = String(values.get("onboarded") || "")
    const validTill = String(values.get("validTill") || "")
    if (!name || !categories || !onboarded || !validTill) { setError("Complete all required fields."); return }
    if (validTill < onboarded) { setError("Access validity must be on or after the onboard date."); return }
    if (clientBrands.some(item => item.name.toLowerCase() === name.toLowerCase())) { setError("This client already has a brand with that name."); return }
    const next = Math.max(0, ...brands.map(item => Number(item.id.split("-").at(-1)) || 0)) + 1
    const created: Brand = { id: `BRD-${String(next).padStart(3, "0")}`, clientId: client.id, name, categories, onboarded, validTill, thumbnail, status: "Pending activation" }
    setBrands(current => [...current, created]); setAdding(false); setThumbnail(""); setThumbnailName(""); setError(""); setMessage(`${name} added. Activate access when ready.`)
  }

  function activateBrand(item: Brand) {
    if (!renewDate || renewDate < today()) { setError("Choose today or a later access validity date."); return }
    setBrands(current => current.map(value => value.id === item.id ? { ...value, validTill: renewDate, status: "Active" } : value))
    setRenewId(""); setRenewDate(""); setError(""); setMessage(`${item.name} access is active until ${formatDate(renewDate)}.`)
  }

  const empty = (title: string, description: string) => <div className="product-empty"><LocalIcon name="PackageOpen" size={25} /><h2>{title}</h2><p>{description}</p></div>
  const back = (label: string, onClick: () => void) => <Button variant="outline" className="product-back" onClick={onClick}><LocalIcon name="ArrowLeft" size={18} data-icon="inline-start" />{label}</Button>

  return <section className="product-workspace brand-workspace">
    <div className="section-heading"><div><p className="eyebrow">Client management</p><ModuleTitle Icon={LocalIcon} onBack={() => { location.hash = "overview" }}>Brand Management</ModuleTitle><p>Browse clients, manage their brands and review catalogs assigned to each brand.</p></div>{client && !brand && !adding && <Button onClick={() => { setAdding(true); setThumbnail(""); setThumbnailName(""); setMessage("") }}><LocalIcon name="Plus" size={18} data-icon="inline-start" />Add New Brand</Button>}</div>
    <nav className="product-crumbs" aria-label="Brand location"><button type="button" onClick={() => navigate()}>Clients</button>{client && <><LocalIcon name="ChevronRight" size={15} />{brand || adding ? <button type="button" onClick={() => navigate(client.id)}>{client.name}</button> : <span aria-current="page">{client.name}</span>}</>}{brand && <><LocalIcon name="ChevronRight" size={15} /><span aria-current="page">{brand.name}</span></>}{adding && <><LocalIcon name="ChevronRight" size={15} /><span aria-current="page">Add New Brand</span></>}</nav>
    {message && <p className="brand-message" role="status"><LocalIcon name="CircleCheck" size={18} />{message}</p>}
    {adding && client ? <div className="product-detail-page">{back(`Back to ${client.name}`, closeAdd)}<Card><CardHeader><CardTitle>Add New Brand</CardTitle><CardDescription>For {client.name} · Brand ID is generated on save.</CardDescription></CardHeader><CardContent><form onSubmit={addBrand}><div className="brand-form-grid"><label>Brand Name *<Input name="name" required maxLength={100} /></label><label>Product Categories *<Input name="categories" required placeholder="Decorative Laminates, Compact Laminates" /></label><label>Onboard Date *<Input name="onboarded" type="date" defaultValue={today()} required /></label><label>Brand Access Validity Date *<Input name="validTill" type="date" required /></label><div className="brand-image-field"><label htmlFor="brand-thumbnail-upload">Thumbnail Image</label><div className="upload-control"><LocalIcon name="Paperclip" size={20} /><span className="upload-copy"><strong>{thumbnailName || "Attach an image"}</strong><small>{thumbnailName ? "Choose a different image" : "PNG, JPG or WebP · up to 5 MB"}</small></span><span className="upload-browse">Browse</span><Input id="brand-thumbnail-upload" type="file" accept="image/png,image/jpeg,image/webp" aria-describedby="brand-thumbnail-help" onChange={async event => { const file = event.target.files?.[0]; if (!file) return; try { setThumbnail(await imageData(file)); setThumbnailName(file.name); setError("") } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not read image.") } }} /></div><small id="brand-thumbnail-help">The image is saved in this browser and shown in the brand list.</small></div>{thumbnail && <img className="brand-form-preview" src={thumbnail} alt="New brand thumbnail preview" />}</div>{error && <p className="brand-error" role="alert">{error}</p>}<div className="form-actions"><Button type="submit"><LocalIcon name="Save" size={18} data-icon="inline-start" />Save Brand</Button><Button type="button" variant="outline" onClick={closeAdd}>Cancel</Button></div></form></CardContent></Card></div>
      : brand && client ? <div className="product-detail-page">{back(`Back to ${client.name} brands`, () => navigate(client.id))}<div className="product-list-head"><div className="brand-catalog-heading"><Thumbnail brand={brand} /><div><h2>{brand.name} · Catalogs</h2><p>{brand.id} · {catalogs.length} {catalogs.length === 1 ? "catalog" : "catalogs"} assigned{isSampleCover(brand) ? " · Illustrative image" : ""}</p></div></div><Badge variant="outline">{brandStatus(brand)}</Badge></div><div className="product-toolbar"><label htmlFor="brand-search">Search catalogs</label><div className="product-search-field"><LocalIcon name="Search" size={18} /><Input id="brand-search" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search catalogs" /></div></div><div className="product-table-wrap"><table className="product-table"><thead><tr><th>Catalog ID</th><th>Catalog Name</th><th>Product Category</th><th>Designs</th></tr></thead><tbody>{matchingCatalogs.map(item => <tr key={item.catalogueId}><td>{item.catalogueId}</td><td>{item.catalogue}</td><td>{item.category}</td><td>{products.filter(product => product.client === client.name && product.catalogueId === item.catalogueId && (product.brandId === brand.id || product.brand?.trim().toLowerCase() === brand.name.toLowerCase())).length}</td></tr>)}</tbody></table>{!matchingCatalogs.length && empty(search ? "No matching catalogs" : "No catalogs assigned", search ? "Try a different catalog name or ID." : "Catalogs appear here when products are explicitly assigned to this brand.")}</div></div>
      : client ? <div className="product-detail-page">
        {back("Back to clients", () => navigate())}
        <div className="product-list-head"><div><h2>{client.name} · Brands</h2><p>{client.id} · {clientBrands.length} {clientBrands.length === 1 ? "brand" : "brands"}</p></div><Badge variant="outline">Admin sample data</Badge></div>
        <div className="product-toolbar"><label htmlFor="brand-search">Search brands</label><div className="product-search-field"><LocalIcon name="Search" size={18} /><Input id="brand-search" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search brands" /></div></div>
        <div className="product-table-wrap"><table className="product-table brand-table"><thead><tr><th>Brand</th><th>Product Categories</th><th>Onboard Date</th><th>Access Validity</th><th>Action</th></tr></thead><tbody>{matchingBrands.map(item => <Fragment key={item.id}><tr>
          <td><div className="brand-identity"><Thumbnail brand={item} /><span><button type="button" className="product-table-link" onClick={() => navigate(client.id, item.id)}>{item.name}</button><small>{item.id}{isSampleCover(item) ? " · Sample cover" : ""}</small></span></div></td>
          <td>{item.categories || "Pending"}</td><td>{formatDate(item.onboarded)}</td><td><div className="brand-access"><strong>{formatDate(item.validTill)}</strong><Badge variant={brandStatus(item) === "Active" ? "secondary" : "outline"}>{brandStatus(item)}</Badge></div></td>
          <td><Button variant="outline" size="sm" onClick={() => { setRenewId(renewId === item.id ? "" : item.id); setRenewDate(item.validTill >= today() ? item.validTill : ""); setError("") }}>{brandStatus(item) === "Pending activation" ? "Activate" : "Renew"}</Button></td>
        </tr>{renewId === item.id && <tr><td colSpan={5}><div className="brand-renew"><label htmlFor={`renew-${item.id}`}>{brandStatus(item) === "Pending activation" ? "Activate access until" : "Renew access until"}</label><Input id={`renew-${item.id}`} type="date" min={today()} value={renewDate} onChange={event => setRenewDate(event.target.value)} /><Button size="sm" onClick={() => activateBrand(item)}>Save access</Button><Button size="sm" variant="ghost" onClick={() => { setRenewId(""); setError("") }}>Cancel</Button>{error && <span role="alert">{error}</span>}</div></td></tr>}</Fragment>)}</tbody></table>{!matchingBrands.length && empty(search ? "No matching brands" : "No brands yet", search ? "Try another brand name or ID." : "Add the first brand for this client.")}</div>
      </div>
      : <><div className="product-list-head"><div><h2>Clients</h2><p>{clients.length} {clients.length === 1 ? "client" : "clients"} in this directory</p></div><Badge variant="outline">Admin sample data</Badge></div><div className="product-toolbar"><label htmlFor="brand-search">Search clients</label><div className="product-search-field"><LocalIcon name="Search" size={18} /><Input id="brand-search" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search clients" /></div></div><div className="product-table-wrap"><table className="product-table"><thead><tr><th>Client ID</th><th>Client Name</th><th>Brands</th><th><span className="sr-only">Open client</span></th></tr></thead><tbody>{matchingClients.map(item => <tr key={item.id}><td>{item.id}</td><td><button type="button" className="product-table-link" onClick={() => navigate(item.id)}>{item.name}</button></td><td>{brands.filter(brand => brand.clientId === item.id).length}</td><td><button type="button" className="product-open" aria-label={`Open ${item.name} brands`} onClick={() => navigate(item.id)}><LocalIcon name="ArrowRight" size={17} /></button></td></tr>)}</tbody></table>{!matchingClients.length && empty(search ? "No matching clients" : "No clients yet", search ? "Try another client name or ID." : "Onboard a client to manage its brands.")}</div></>}
  </section>
}
