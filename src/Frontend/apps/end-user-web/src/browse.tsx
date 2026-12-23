import {
  useStoreBanners, useStoreBrands, useStoreCatalogues, useStoreCategories, useStoreFilters, useStoreOffers, useStoreProduct, useStoreProducts,
  type StoreCategory, type StoreOffer, type StoreProduct, type StoreProductParams,
} from "@dekovino/api-client"
import { fieldError, formError, useApi, useNotify, useTransient } from "@dekovino/app-shell"
import { pageItems } from "@dekovino/portal-kit/Pagination"
import { PdfCover } from "@dekovino/portal-kit/PdfCover"
import { usePdfViewer } from "@dekovino/portal-kit/PdfViewer"
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { recordViewed } from "./recent-store"
import { useCustomer } from "./customer"
import {
  discountLabel, Empty, EmptyPage, FlowPath, FormError, go, Icon, LoadError, Loading, SectionTitle, Select, Sheet, Stepper, Title, withQuery, day, useLiveSearch, type Place,
} from "./ui"

const categoryImage = (slug: string) => `./assets/categories/${slug}.jpg`
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

/** The category for a route segment: its slug (as the approved site links it) or its id. */
function useCategory(key: string | undefined) {
  const categories = useStoreCategories(useApi().store)
  return { categories, category: categories.data?.find(item => item.slug === key || item.id === key) }
}

/** The search on the designs page: results follow the text as it is typed. */
export function LiveSearchBox({ place }: { place: Place }) {
  const live = useLiveSearch(place)
  return <form className="search-wrap" role="search" onSubmit={live.submit}>
    <label className="sr-only" htmlFor="global-search">Search designs, IDs, groups and finish</label>
    <div className="search-field"><Icon name="Search" /><input id="global-search" name="q" {...live.inputProps} placeholder="Search design name, ID or finish" />{SHORTCUT}</div>
  </form>
}

const SHORTCUT = <span className="tiny"><Icon name="Command" size={16} /></span>

/** The home page search: matching designs are suggested as you type; Enter opens the designs page with the results. */
export function SearchBox({ value = "", hint }: { value?: string; hint?: string }) {
  const api = useApi()
  const [text, setText] = useState(value)
  const [term, setTerm] = useState("")
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setTerm(text.trim().length >= 2 ? text.trim() : ""), 250)
    return () => clearTimeout(timer)
  }, [text])
  const found = useStoreProducts(api.store, { search: term || undefined, pageSize: 5 }, !!term)
  const showing = open && !!term && term === text.trim() && !found.isPending
  return <form className="search-wrap" role="search" onSubmit={event => {
    event.preventDefault()
    const typed = text.trim()
    go(`#designs${typed ? `?q=${encodeURIComponent(typed)}` : ""}`)
  }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}>
    <label className="sr-only" htmlFor="global-search">Search designs, IDs, groups and finish</label>
    <div className="search-field"><Icon name="Search" /><input id="global-search" name="q" type="search" autoComplete="off" value={text} onFocus={() => setOpen(true)} onChange={event => { setText(event.target.value); setOpen(true) }} placeholder="Search design name, ID or finish" />{SHORTCUT}</div>
    <div className="suggestions" id="suggestions" hidden={!showing}>
      {found.data?.items.length
        ? found.data.items.map(item => <button key={item.id} type="button" onClick={() => go(`#product/${item.id}`)}><Icon name="Search" size={16} /> {item.name}{item.designCode ? ` · ${item.designCode}` : ""}</button>)
        : <p className="tiny muted" style={{ margin: 0, padding: 12 }}>No results. <a className="text-link" href="#enquiries">View enquiries</a></p>}
    </div>
    {hint && <p className="tiny muted" style={{ margin: "12px 0 0" }}>{hint}</p>}
  </form>
}

/** A design in a grid: image, wishlist heart, add to cart (or its quantity), details and the visualizer. */
export function ProductCard({ product, back }: { product: StoreProduct; back?: string }) {
  const customer = useCustomer()
  const [busy, setBusy] = useState(false)
  const href = `#product/${product.id}${back ? `?return=${encodeURIComponent(back)}` : ""}`
  const quantity = customer.cartQuantity(product.id)
  const saved = customer.isSaved(product.id)
  const finish = product.finishes[0] ?? null
  const offer = discountLabel(product.discountType, product.discountValue)
  const change = (next: number) => customer.whenSignedIn(() => {
    setBusy(true)
    void customer.setCartLine(product.id, next, finish, product.name).finally(() => setBusy(false))
  })
  return <article className="product-card">
    <a className="product-image" href={href}><img src={product.imageUrl} alt={`${product.name} · ${product.designCode}`} loading="lazy" /></a>
    <button type="button" className="icon-button card-heart" aria-label={`${saved ? "Remove" : "Save"} ${product.name} ${saved ? "from" : "to"} wishlist`} aria-pressed={saved} onClick={() => customer.toggleSaved(product.id, product.name)}><Icon name="Heart" /></button>
    <div className="product-body">
      <span className="tag">{product.brand.name} · {product.designCode}</span>{offer && <> <span className="tag offer-tag">{offer}</span></>}
      <h3><a href={href}>{product.name}</a></h3>
      <p>{product.group} · {product.inStock ? "Price on request" : "Currently unavailable"}</p>
      <div className="product-actions">
        {quantity
          ? <Stepper label={product.name} value={quantity} min={0} busy={busy} onChange={change} />
          : <button type="button" className="btn" disabled={busy || !product.inStock} onClick={() => change(1)}><Icon name="ShoppingBag" size={16} /> Add to cart</button>}
        <a className="btn-outline" href={href}>Details</a>
        <a className="text-link" href={`#visualizer/${product.id}?return=${encodeURIComponent(back ?? location.hash ?? "#designs")}`}><Icon name="ScanEye" size={16} /> View in visualiser</a>
      </div>
    </div>
  </article>
}

export function ProductGrid({ products, back, list }: { products: StoreProduct[]; back?: string; list?: boolean }) {
  return <div className="grid" style={list ? { gridTemplateColumns: "1fr" } : undefined}>{products.map(product => <ProductCard key={product.id} product={product} back={back} />)}</div>
}

/** Numbered page links under a product grid (the page lives in the address, so links can be shared). */
const PAGE_SIZES = [12, 24, 48]

/** Paging state kept in the address (?page=2&size=24); 12 rows a page as in the approved design. */
function usePaging(place: Place) {
  const size = Number(place.query.get("size"))
  const pageSize = PAGE_SIZES.includes(size) ? size : 12
  const page = Math.max(1, Number(place.query.get("page") ?? 1) || 1)
  return { page, pageSize, slice: <T,>(rows: T[]) => rows.slice((page - 1) * pageSize, page * pageSize) }
}

/** "1–12 of 68 · Per page 12/24/48 · Previous 1 2 … 6 Next", the approved design's pager. */
function Pager({ place, total, label }: { place: Place; total: number; label: string }) {
  const { page: asked, pageSize } = usePaging(place)
  if (total === 0 || total <= Math.min(...PAGE_SIZES)) return null // everything fits on one page: no controls
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(asked, pages)
  const to = (changes: Record<string, string | null>) => { go(withQuery(place, changes)); scrollTo({ top: 0 }) }
  const target = (n: number) => to({ page: n > 1 ? String(n) : null })
  const from = (page - 1) * pageSize + 1
  const step = (n: number, name: string, disabled: boolean, children: ReactNode) =>
    <li data-slot="pagination-item"><a data-slot="pagination-link" aria-label={name} href="#" aria-disabled={disabled} tabIndex={disabled ? -1 : undefined} data-variant="ghost" data-size="default" onClick={event => { event.preventDefault(); if (!disabled) target(n) }}>{children}</a></li>
  return <div className="record-pagination">
    <span role="status">{from.toLocaleString("en-IN")}–{Math.min(page * pageSize, total).toLocaleString("en-IN")} of {total.toLocaleString("en-IN")}<span className="sr-only"> {label}</span></span>
    <label>Per page<span className="catalogue-select-control">
      <select aria-label="Listing per page" value={pageSize} onChange={event => to({ size: event.target.value === "12" ? null : event.target.value, page: null })}>{PAGE_SIZES.map(size => <option key={size} value={size}>{size}</option>)}</select>
      <Icon name="ChevronDown" /></span></label>
    <nav role="navigation" aria-label="Listing pagination" data-slot="pagination" className="mx-auto flex w-full justify-center"><ul data-slot="pagination-content" className="flex items-center gap-1">
      {step(page - 1, "Previous listing page", page <= 1, <><Icon name="ChevronLeft" /><span className="pagination-direction-text">Previous</span></>)}
      {pageItems(page, pages).map((item, i) => item === "gap"
        ? <li key={`gap-${i}`} data-slot="pagination-item"><span aria-hidden="true" data-slot="pagination-ellipsis"><Icon name="Ellipsis" /><span className="sr-only">More pages</span></span></li>
        : <li key={item} data-slot="pagination-item"><a data-slot="pagination-link" aria-current={item === page ? "page" : undefined} data-active={item === page} aria-label={`Listing page ${item}`} href="#" data-variant={item === page ? "outline" : "ghost"} data-size="icon" onClick={event => { event.preventDefault(); target(item) }}>{item}</a></li>)}
      {step(page + 1, "Next listing page", page >= pages, <><span className="pagination-direction-text">Next</span><Icon name="ChevronRight" /></>)}
    </ul></nav>
  </div>
}

function offerHref(offer: StoreOffer) {
  return `#product/${offer.productId}${offer.kind === "PromoCode" ? `?offer=${encodeURIComponent(offer.name)}` : ""}`
}

export function Home({ pin }: { pin: string }) {
  const api = useApi()
  const viewer = usePdfViewer()
  const banners = useStoreBanners(api.store)
  const offers = useStoreOffers(api.store)
  const catalogues = useStoreCatalogues(api.store)
  const slides = [...(banners.data ?? [])].filter(banner => banner.status === "Published").sort((a, b) => a.sequence - b.sequence)
  const [slide, setSlide] = useState(0)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused || slides.length < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const timer = setInterval(() => setSlide(value => value + 1), 7000)
    return () => clearInterval(timer)
  }, [paused, slides.length])
  const banner = slides.length ? slides[slide % slides.length] : undefined
  const featured = catalogues.data?.[0]

  return <>
    <section className="hero" aria-label="Featured stories"><div className="hero-grid">
      <div className="hero-copy">
        <div className="eyebrow">The DEKOVINO edit</div>
        <h1>{banner?.link ? <a href={banner.link}>{banner.name}</a> : banner?.name ?? "Thoughtful surfaces for spaces that feel like home."}</h1>
        <p>{banner?.description ?? "Browse laminates and surfaces from trusted brands, and try them in a room."}</p>
        <a className="btn" href={banner?.link ?? "#categories"}>{banner?.actionLabel ?? "Explore Products"} <Icon name="ArrowRight" /></a>
        {slides.length > 1 && <div className="hero-controls">
          <button type="button" aria-label="Previous banner" onClick={() => setSlide(value => value + slides.length - 1)}><Icon name="ArrowLeft" size={18} /></button>
          <span className="hero-count">{(slide % slides.length) + 1} / {slides.length}</span>
          <button type="button" aria-label="Next banner" onClick={() => setSlide(value => value + 1)}><Icon name="ArrowRight" size={18} /></button>
          <button type="button" aria-label={`${paused ? "Play" : "Pause"} banner rotation`} onClick={() => setPaused(value => !value)}><Icon name={paused ? "Play" : "Pause"} size={18} /></button>
        </div>}
      </div>
      <div className="hero-photo">{banner?.link ? <a href={banner.link} aria-label={banner.name}><img src={banner.imageUrl} alt={banner.name} /></a> : <img src={banner?.imageUrl ?? "./assets/interior.jpg"} alt={banner?.name ?? "Furnished living room with laminate surfaces"} />}</div>
    </div></section>

    <section className="wrap section-sm"><SearchBox hint={pin ? `Pincode ${pin} saved for delivery checks.` : "Set a pincode to check delivery to your area."} /></section>

    <section className="wrap section category-section"><div className="category-feature">
      <div className="category-feature-media"><img src="./assets/materials/607.jpg" alt="Warm woodgrain laminate sample" /></div>
      <div className="category-feature-copy"><h2>Explore Products</h2><p>Choose a product category, then a brand and its available products.</p><a className="btn" href="#categories">Explore Products <Icon name="ArrowRight" /></a></div>
    </div></section>

    <section className="wrap section-sm promotions" aria-labelledby="offers-title">
      <div className="eyebrow">Brand offers</div><h2 id="offers-title">Promotions & offers.</h2>
      {offers.data?.length
        ? <div className="source-product-grid">{offers.data.map(offer => <a key={offer.id} className="panel promotion-card" href={offerHref(offer)}>
          <span className="tag">{offer.brandName}</span>
          <h3>{discountLabel(offer.discountType, offer.discountValue)} · {offer.productName}</h3>
          {offer.kind === "PromoCode" && <p>Code: <strong>{offer.name}</strong></p>}
          {offer.condition && <p className="tiny">{offer.condition}</p>}
          <p>Valid until {day(offer.validTill)}</p>
          <span className="text-link">View eligible product <Icon name="ArrowRight" size={16} /></span>
        </a>)}</div>
        : <div className="offer-empty"><Icon name="BadgePercent" size={24} /><div><h3>No active offers right now.</h3><p>Check back for brand promotions. Prices and availability are confirmed by the dealer.</p></div></div>}
    </section>

    <section className="dark-block section"><div className="wrap split">
      <div><div className="eyebrow">Room preview</div><h2>Picture it in your space.</h2><p>Apply a design to a room photograph. The result is a concept and cannot show exact colour, scale or finish.</p><a className="btn" href="#visualizer">Try the visualizer <Icon name="ArrowRight" /></a></div>
      <img className="feature-photo" src="./assets/interior.jpg" alt="Furnished living room" />
    </div></section>

    {featured && <section className="wrap section">
      <SectionTitle kicker="From the library" title="A catalogue to browse" body="Open a brand's full catalogue as a PDF." action={<a className="btn-outline" href="#catalogues">Open catalogues</a>} />
      <div className="catalogue-card split"><a className="catalogue-cover" {...viewer.link({ url: featured.downloadUrl, title: featured.name, subtitle: featured.brand.name })} target="_blank" rel="noopener noreferrer" aria-label={`Open ${featured.brand.name} ${featured.name} catalogue`}><PdfCover url={featured.downloadUrl} alt={`${featured.brand.name} ${featured.name} catalogue cover`} fallback={<span className="catalogue-cover-placeholder"><Icon name="BookOpen" size={48} /></span>} /></a><div style={{ padding: 28 }}>
        <span className="tag">E-catalogue</span><h3>{featured.brand.name} · {featured.name}</h3><p>View or download the brand's catalogue.</p>
        <a className="text-link" {...viewer.link({ url: featured.downloadUrl, title: featured.name, subtitle: featured.brand.name })} target="_blank" rel="noopener noreferrer">Open PDF <Icon name="ExternalLink" size={16} /></a>
      </div></div>
    </section>}
    {viewer.element}
  </>
}

export function Categories({ place }: { place: Place }) {
  const categories = useStoreCategories(useApi().store)
  const paging = usePaging(place)
  return <section className="wrap section directory-page">
    <FlowPath steps={[{ label: "Explore Products" }]} />
    <div className="directory-heading"><div><div className="eyebrow">Browse by material</div><Title back="#home">Explore Products</Title><p>Choose a category to see its available brands and products.</p><a className="text-link" href="#designs">Browse all designs</a></div></div>
    {categories.isPending ? <Loading label="categories" /> : categories.isError ? <LoadError error={categories.error} retry={() => void categories.refetch()} />
      : <><div className="category-directory">{paging.slice(categories.data).map(category => <a key={category.id} className="category-directory-card" href={`#category/${category.slug}`}>
        <span className="category-directory-photo"><img src={category.thumbnailUrl ?? categoryImage(category.slug)} alt={`${category.name} range preview`} loading="lazy" onError={event => { event.currentTarget.src = "./assets/materials/607.jpg" }} /></span>
        <span className="category-directory-copy"><strong>{category.name}</strong><small>{category.brandCount ? `${plural(category.brandCount, "available brand")}` : "No brands yet"}</small></span>
        <Icon name="ArrowRight" />
      </a>)}</div><Pager place={place} total={categories.data.length} label="categories" /></>}
  </section>
}

export function CategoryPage({ slug }: { slug: string | undefined }) {
  const api = useApi()
  const { categories, category } = useCategory(slug)
  const brands = useStoreBrands(api.store, { categoryId: category?.id, sort: "Featured" }, !!category)
  if (categories.isPending) return <section className="wrap section"><Loading label="the category" /></section>
  if (!category) return <EmptyPage title="Category not found" body="Choose a product category." href="#categories" />
  const rows = brands.data ?? []
  return <section className="wrap section directory-page">
    <FlowPath steps={[{ label: "Explore Products", href: "#categories" }, { label: category.name }]} />
    <div className="directory-heading">
      <div><div className="eyebrow">Product category</div><Title back="#categories">{category.name} brands</Title><p>Select a brand to explore its available products in {category.name}.</p></div>
      <div className="directory-stat"><strong>{rows.length}</strong><span>available {rows.length === 1 ? "brand" : "brands"}</span></div>
    </div>
    {brands.isPending ? <Loading label="brands" /> : brands.isError ? <LoadError error={brands.error} retry={() => void brands.refetch()} />
      : rows.length ? <div className="brand-directory-grid">{rows.map(brand => <a key={brand.id} className="brand-directory-card" href={`#category-brand/${category.slug}/${brand.id}`}>
        <span className="brand-directory-photo">{brand.thumbnailUrl ? <img src={brand.thumbnailUrl} alt={`${brand.name} range preview`} loading="lazy" /> : <span className="brand-letter" aria-hidden="true">{brand.name[0]}</span>}</span>
        <span className="brand-card-content"><strong>{brand.name}</strong><small>{brand.productCount ? plural(brand.productCount, "product") : "Products coming soon"}{brand.catalogueCount ? ` · ${plural(brand.catalogueCount, "catalogue")}` : ""}</small></span>
        <Icon name="ArrowRight" />
      </a>)}</div>
        : <div className="empty"><h2>No brands for {category.name} yet.</h2><p>Choose another category while this directory grows.</p><a className="btn-outline" href="#categories">Change product category</a></div>}
    <p className="category-back"><a className="text-link" href="#categories">Change product category</a></p>
  </section>
}

const sorts: { value: NonNullable<StoreProductParams["sort"]>; label: string }[] = [
  { value: "Name", label: "Name: A to Z" }, { value: "NameDescending", label: "Name: Z to A" }, { value: "Newest", label: "Newest first" },
]
/** Browsers ignore "download" on images from another address, so fetch the picture and save it; if that is blocked, open it instead. */
async function saveImage(url: string, name: string) {
  try {
    const response = await fetch(url, { mode: "cors" })
    if (!response.ok) throw new Error("download failed")
    const link = document.createElement("a")
    link.href = URL.createObjectURL(await response.blob()); link.download = name
    document.body.append(link); link.click(); link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
  } catch { window.open(url, "_blank", "noopener,noreferrer") }
}
const readSort = (value: string | null) => sorts.find(item => item.value === value)?.value

export function CategoryBrandPage({ place }: { place: Place }) {
  const api = useApi()
  const [slug, brandId] = place.segments
  const { categories, category } = useCategory(slug)
  const brands = useStoreBrands(api.store, { categoryId: category?.id }, !!category)
  const brand = brands.data?.find(item => item.id === brandId)
  const term = place.query.get("q") ?? ""
  const finish = place.query.get("finish") ?? ""
  const group = place.query.get("group") ?? ""
  const { page, pageSize } = usePaging(place)
  const params: StoreProductParams = { categoryId: category?.id, brandId, search: term || undefined, finish: finish || undefined, group: group || undefined, sort: readSort(place.query.get("sort")) ?? "Name", pageNumber: page, pageSize }
  const products = useStoreProducts(api.store, params, !!category && !!brand)
  const listingSearch = useLiveSearch(place)
  const filters = useStoreFilters(api.store, { categoryId: category?.id, brandId })
  const catalogues = useStoreCatalogues(api.store, { categoryId: category?.id, brandId })
  const filterPanel = useRef<HTMLDetailsElement>(null)
  // The Filter panel closes when the shopper clicks anywhere else (including the Sort box) or presses Escape.
  useEffect(() => {
    const close = () => filterPanel.current?.removeAttribute("open")
    const outside = (event: PointerEvent) => { if (!filterPanel.current?.contains(event.target as Node)) close() }
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape" && filterPanel.current?.open) { close(); filterPanel.current.querySelector("summary")?.focus() } }
    document.addEventListener("pointerdown", outside); document.addEventListener("keydown", escape)
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape) }
  }, [])

  if (categories.isPending || (category && brands.isPending)) return <section className="wrap section"><Loading label="the brand" /></section>
  if (!category || !brand) return <EmptyPage title="Brand not available" body="Choose another brand in this category." href={category ? `#category/${category.slug}` : "#categories"} />
  const reset = `#category-brand/${category.slug}/${brand.id}`
  const back = `${reset}${place.query.size ? `?${place.query}` : ""}`
  const active = [group, finish].filter(Boolean)

  return <section className="wrap section directory-page">
    <FlowPath steps={[{ label: "Explore Products", href: "#categories" }, { label: category.name, href: `#category/${category.slug}` }, { label: brand.name }]} />
    <div className="directory-heading"><div><div className="eyebrow">{category.name} · {brand.name}</div><Title back={`#category/${category.slug}`}>{brand.name} {category.name}</Title><p>Explore source-linked products and ranges. Check individual listings for specifications and availability.</p></div></div>
    <form className="listing-toolbar" onSubmit={listingSearch.submit}>
      <div><label htmlFor="listing-search">Search products and ranges</label><input id="listing-search" name="q" {...listingSearch.inputProps} placeholder={`Search within ${brand.name} ${category.name}`} /></div>
      <button type="submit" className="btn-outline"><Icon name="Search" /> Search</button>
      <div><Select id="listing-sort" label="Sort" value={params.sort ?? "Name"} onChange={value => go(withQuery(place, { sort: value, page: null }))}>{sorts.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</Select></div>
      <details className="listing-filters" ref={filterPanel}><summary><Icon name="SlidersHorizontal" /> Filter{active.length ? ` (${active.length})` : ""}</summary><div className="filter-options">
        {!!filters.data?.groups.length && <fieldset><legend>Surface style</legend><label className="choice-row"><input type="radio" name="group" checked={!group} onChange={() => go(withQuery(place, { group: null, page: null }))} /><span>All</span></label>{filters.data.groups.map(value => <label key={value} className="choice-row"><input type="radio" name="group" checked={group === value} onChange={() => go(withQuery(place, { group: value, page: null }))} /><span>{value}</span></label>)}</fieldset>}
        {!!filters.data?.finishes.length && <fieldset><legend>Finish</legend><label className="choice-row"><input type="radio" name="finish" checked={!finish} onChange={() => go(withQuery(place, { finish: null, page: null }))} /><span>All</span></label>{filters.data.finishes.map(value => <label key={value} className="choice-row"><input type="radio" name="finish" checked={finish === value} onChange={() => go(withQuery(place, { finish: value, page: null }))} /><span>{value}</span></label>)}</fieldset>}
        {!filters.data?.groups.length && !filters.data?.finishes.length && <p>No filter values available.</p>}
        {(group || finish) && <a className="text-link" href={withQuery(place, { group: null, finish: null, page: null })}>Clear filters</a>}
      </div></details>
    </form>
    <div className="active-filters">{active.map(value => <span key={value} className="tag">{value}</span>)}{(term || active.length > 0) && <a className="text-link" href={reset}>Clear all</a>}</div>
    {products.isPending ? <Loading label="products" /> : products.isError ? <LoadError error={products.error} retry={() => void products.refetch()} /> : <>
      <p role="status">{plural(products.data.totalCount, "product")}</p>
      {products.data.items.length ? <ProductGrid products={products.data.items} back={back} />
        : <div className="empty"><h2>{term || active.length ? "No matching products." : "No products yet."}</h2><p>{term || active.length ? "Try another search or clear the filters." : "Products for this brand will appear here soon."}</p>{term || active.length ? <a className="btn-outline" href={reset}>Clear all</a> : <a className="btn-outline" href={`#category/${category.slug}`}>Change brand</a>}</div>}
      <Pager place={place} total={products.data.totalCount} label="products" />
    </>}
    {!!catalogues.data?.length && <div className="directory-section-head"><h2>Available e-catalogues</h2><a className="text-link" href={`#catalogues?brand=${brand.id}&category=${category.id}`}>Open catalogue library</a></div>}
    <p className="category-back"><a className="text-link" href={`#category/${category.slug}`}>Change brand</a></p>
  </section>
}

export function Designs({ place }: { place: Place }) {
  const api = useApi()
  const q = place.query
  const term = q.get("q") ?? ""
  const list = q.get("view") === "list"
  const { page, pageSize } = usePaging(place)
  const params: StoreProductParams = {
    search: term || undefined, categoryId: q.get("category") || undefined, brandId: q.get("brand") || undefined, catalogueId: q.get("catalogue") || undefined,
    group: q.get("group") || undefined, finish: q.get("finish") || undefined, discountedOnly: q.get("offers") === "1" || undefined, sort: readSort(q.get("sort")), pageNumber: page, pageSize,
  }
  const products = useStoreProducts(api.store, params)
  const categories = useStoreCategories(api.store)
  const brands = useStoreBrands(api.store, { categoryId: params.categoryId })
  const catalogues = useStoreCatalogues(api.store, { categoryId: params.categoryId, brandId: params.brandId })
  const filters = useStoreFilters(api.store, { categoryId: params.categoryId, brandId: params.brandId })
  const set = (key: string) => (value: string) => go(withQuery(place, { [key]: value || null, page: null }))
  const back = `#designs${q.size ? `?${q}` : ""}`
  const catalogue = catalogues.data?.find(item => item.id === params.catalogueId)

  return <>
    <div className="wrap">
      <FlowPath steps={[{ label: "Explore Products", href: "#categories" }, { label: "Designs" }]} />
      <div className="page-title"><div className="eyebrow">Design library</div><Title back="#categories">Choose a design</Title>
        <p>{catalogue ? `Designs in the ${catalogue.brand.name} ${catalogue.name} catalogue. ` : "Browse every design across brands. "}Select a design to choose its texture and finish.</p>
        <LiveSearchBox place={place} />
      </div>
    </div>
    <div className="filters"><div className="wrap filters-inner">
      <Select id="design-category-filter" label="Category" hidden value={params.categoryId ?? ""} onChange={value => go(withQuery(place, { category: value || null, brand: null, catalogue: null, page: null }))}><option value="">All categories</option>{categories.data?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>
      <Select id="design-brand-filter" label="Brand" hidden value={params.brandId ?? ""} onChange={value => go(withQuery(place, { brand: value || null, catalogue: null, page: null }))}><option value="">All brands</option>{brands.data?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>
      <Select id="design-catalogue-filter" label="Catalogue" hidden value={params.catalogueId ?? ""} onChange={set("catalogue")}><option value="">All catalogues</option>{catalogues.data?.map(item => <option key={item.id} value={item.id}>{item.brand.name} {item.name}</option>)}</Select>
      <Select id="group-filter" label="Surface style" hidden value={params.group ?? ""} onChange={set("group")}><option value="">All styles</option>{filters.data?.groups.map(item => <option key={item}>{item}</option>)}</Select>
      <Select id="finish-filter" label="Finish" hidden value={params.finish ?? ""} onChange={set("finish")}><option value="">All finishes</option>{filters.data?.finishes.map(item => <option key={item}>{item}</option>)}</Select>
      <Select id="sort-filter" label="Sort" hidden value={params.sort ?? ""} onChange={set("sort")}><option value="">Featured</option>{sorts.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</Select>
      <button type="button" className="chip chip-labelled" aria-pressed={!!params.discountedOnly} onClick={() => go(withQuery(place, { offers: params.discountedOnly ? null : "1", page: null }))}><Icon name="BadgePercent" size={16} /> On offer</button>
      <a className="chip" href="#designs">Clear filters</a>
      <button type="button" className="chip" aria-label={`Switch to ${list ? "grid" : "list"} view`} onClick={() => go(withQuery(place, { view: list ? null : "list" }))}><Icon name={list ? "LayoutGrid" : "List"} /></button>
    </div></div>
    <section className="wrap section-sm">
      {products.isPending ? <Loading label="designs" /> : products.isError ? <LoadError error={products.error} retry={() => void products.refetch()} /> : <>
        <p role="status">{plural(products.data.totalCount, "design")} found{params.finish ? ` · ${params.finish}` : ""}</p>
        {products.data.items.length ? <ProductGrid products={products.data.items} back={back} list={list} />
          : <Empty icon="SearchX" title="No matching designs." body="Try a different name or clear the filters."><div className="stack empty-actions"><a className="btn" href="#designs">Clear filters</a><a className="btn-outline" href="#catalogues">Browse catalogues</a></div></Empty>}
        <Pager place={place} total={products.data.totalCount} label="designs" />
      </>}
    </section>
  </>
}

/** "Ask about this product": the question goes to the brand's team, and the answer comes to the customer's enquiries. */
const ENQUIRY_MAX = 2000

export function EnquirySheet({ product, onClose }: { product: StoreProduct; onClose: () => void }) {
  const api = useApi()
  const [draft, setDraft] = useState("")
  const [trimmed, setTrimmed] = useState(false)
  const notify = useNotify()
  const [error, setError] = useTransient("", 10000)
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const question = String(form.get("question") ?? "").trim().slice(0, ENQUIRY_MAX)
    if (question.length < 10) { setError("Write your question in at least 10 characters."); return }
    if (form.get("consent") !== "on") { setError("Agree to be contacted so the team can answer you."); return }
    setBusy(true); setError("")
    try {
      const enquiry = await api.customer.askAboutProduct(product.id, question, true)
      notify.success(`Enquiry ${enquiry.code} sent. The answer will appear in your enquiries.`)
      onClose()
    } catch (caught) {
      setError(fieldError(caught, "question") ?? formError(caught))
      setBusy(false)
    }
  }
  return <Sheet title={`Enquire about ${product.name}`} onClose={onClose}>
    <div className="pdp-enquiry-product"><img src={product.imageUrl} alt="" /><span><strong>{product.name}</strong><small>{product.brand.name} · {product.designCode}</small></span></div>
    <form className="form pdp-enquiry-form" noValidate onSubmit={event => void submit(event)}>
      <div className="form-field"><label htmlFor="enquiry-question">Your question</label><textarea id="enquiry-question" name="question" value={draft} onChange={event => { const value = event.target.value; setTrimmed(value.length > ENQUIRY_MAX); setDraft(value.slice(0, ENQUIRY_MAX)) }} aria-describedby="enquiry-count" placeholder="Ask about sizes, finishes, stock or anything else." />
        <small id="enquiry-count" className={trimmed ? "field-hint is-limit" : "field-hint"} aria-live="polite">{trimmed ? `Trimmed to the ${ENQUIRY_MAX}-character limit. ` : ""}{draft.length} / {ENQUIRY_MAX}</small></div>
      <label className="choice-row"><input type="checkbox" name="consent" /><span>I agree to be contacted about this enquiry.</span></label>
      <FormError message={error} />
      <button className="btn" type="submit" disabled={busy} aria-busy={busy}>{busy ? "Sending…" : "Send enquiry"} <Icon name="ArrowRight" /></button>
    </form>
  </Sheet>
}

export function ProductPage({ place }: { place: Place }) {
  const api = useApi()
  const viewer = usePdfViewer()
  const notify = useNotify()
  const customer = useCustomer()
  const id = place.segments[0]
  const detail = useStoreProduct(api.store, id)
  const categories = useStoreCategories(api.store)
  const [finish, setFinish] = useState<string | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const [view, setView] = useState<"full" | "detail">("full")
  const [zoom, setZoom] = useState(false)
  const [fullSheet, setFullSheet] = useState(false)
  const viewedId = detail.data?.product.id
  useEffect(() => { if (viewedId) recordViewed(viewedId) }, [viewedId])

  if (detail.isPending) return <section className="wrap section"><Loading label="the design" /></section>
  if (detail.isError) return <section className="wrap section"><LoadError error={detail.error} retry={() => void detail.refetch()} /></section>
  const { product, description, catalogue, related } = detail.data
  const category: StoreCategory | undefined = categories.data?.find(item => item.id === product.category.id)
  const requested = place.query.get("return") ?? ""
  const listing = category ? `#category-brand/${category.slug}/${product.brand.id}` : "#designs"
  const back = /^#(?:designs|category-brand|saved|visualizer|home)[\w/?=&%:.,+-]*$/i.test(requested) ? requested : listing
  const chosen = finish ?? product.finishes[0] ?? null
  const inCart = customer.cartQuantity(product.id)
  const saved = customer.isSaved(product.id)
  const offer = discountLabel(product.discountType, product.discountValue)
  const promo = place.query.get("offer")
  // With no thumbnail uploaded the API hands back the main image, so there is no separate close-up to show.
  const hasCloseUp = product.thumbnailUrl !== product.imageUrl
  const image = view === "full" || !hasCloseUp ? product.imageUrl : product.thumbnailUrl

  const addToCart = () => customer.whenSignedIn(() => {
    setBusy(true)
    void customer.setCartLine(product.id, inCart + quantity, chosen, product.name).then(done => {
      if (done) notify.success(`${product.name} added to your cart.`)
    }).finally(() => setBusy(false))
  })
  const share = async () => {
    const url = location.href.split("?")[0] ?? location.href
    try {
      if (navigator.share) await navigator.share({ title: product.name, url })
      else { await navigator.clipboard.writeText(url); notify.success("Link copied.") }
    } catch { /* The customer closed the share sheet. */ }
  }

  return <section className="wrap section pdp pdp-design">
    <FlowPath steps={category ? [{ label: "Explore Products", href: "#categories" }, { label: category.name, href: `#category/${category.slug}` }, { label: product.brand.name, href: listing }, { label: product.name }] : [{ label: "Designs", href: "#designs" }, { label: product.name }]} />
    <div className="pdp-layout">
      <div className="pdp-identity">
        <div className="eyebrow">{product.category.name} · {product.brand.name}</div>
        <div className="pdp-title-row"><Title back={back} previous={false}>{product.name}</Title>
          <div className="pdp-utilities" role="group" aria-label="Save and share">
            <button type="button" className="icon-button" aria-label={saved ? "Remove from wishlist" : "Save to wishlist"} title={saved ? "Remove from wishlist" : "Save to wishlist"} aria-pressed={saved} onClick={() => customer.toggleSaved(product.id, product.name)}><Icon name="Heart" /></button>
            <button type="button" className="icon-button" aria-label="Share this product" title="Share this product" onClick={() => void share()}><Icon name="Share2" /></button>
          </div>
        </div>
        <p className="pdp-code">Design ID {product.designCode} · {product.group}{offer ? ` · ${offer}` : ""}</p>
        {!description && <p className="pdp-intro">Explore this design and confirm specifications, pricing and availability before ordering.</p>}
        {promo && <p className="notice">Use promo code <strong>{promo}</strong> when you pay for this order.</p>}
      </div>
      <div className="pdp-media">
        <button type="button" className="pdp-image-button" aria-label={`Zoom ${product.name}`} onClick={() => setZoom(true)}><img src={image} alt={`${product.name} · ${product.designCode}`} /><span className="pdp-zoom-cue"><Icon name="ZoomIn" size={18} /> Click to zoom</span></button>
        <div className="pdp-thumbnails" aria-label="Design views">
          <div className="pdp-thumb-item"><button className="pdp-thumb" type="button" aria-label="Full sheet view" aria-pressed={view === "full"} onClick={() => setView("full")}><img src={product.imageUrl} alt="" /></button><span className="pdp-thumb-caption">Sample</span></div>
          {hasCloseUp && <div className="pdp-thumb-item"><button className="pdp-thumb" type="button" aria-label="Close-up view" aria-pressed={view === "detail"} onClick={() => setView("detail")}><img src={product.thumbnailUrl} alt="" /></button><span className="pdp-thumb-caption">Close-up</span></div>}
          {product.fullSheetUrl && <div className="pdp-thumb-item"><button className="pdp-thumb pdp-thumb-sheet" type="button" aria-label="Open full sheet picture" aria-haspopup="dialog" title="View the full sheet" onClick={() => setFullSheet(true)}><img src={product.fullSheetUrl} alt="" /><span className="pdp-thumb-badge" aria-hidden="true"><Icon name="ZoomIn" size={14} /></span></button><span className="pdp-thumb-caption">Full sheet</span></div>}
        </div>
        <p className="pdp-media-note">Colour, scale and finish should be checked with a physical sample.</p>
      </div>
      <div className="pdp-summary">
        <div className="pdp-secondary"><a className="btn-outline" href={`#visualizer/${product.id}?return=${encodeURIComponent(location.hash)}`}><Icon name="ScanEye" /> Visualize in your space</a></div>
        <div className="pdp-purchase">
          <div className="form-field pdp-finish">{product.finishes.length
            ? <><Select id="detail-finish" label="Texture and finish" value={chosen ?? ""} onChange={setFinish}>{product.finishes.map(item => <option key={item}>{item}</option>)}</Select><p className="tiny muted">Check your selected finish with a physical sample.</p></>
            : <><span className="pdp-field-label">Texture and finish</span><p className="pdp-finish-status">Finish details pending</p><p className="tiny muted">Ask about available finishes before ordering.</p></>}</div>
          <div className="pdp-order-row">
            <div className="form-field" role="group" aria-labelledby="pdp-quantity-label"><span className="pdp-field-label" id="pdp-quantity-label">Quantity in sheets</span><Stepper label={product.name} value={quantity} onChange={setQuantity} /></div>
            <button type="button" className="btn" disabled={busy || !product.inStock} aria-describedby="pdp-order-note" onClick={addToCart}><Icon name="ShoppingBag" /> {product.inStock ? "Add to cart" : "Unavailable"}</button>
          </div>
          <p id="pdp-order-note" className="tiny muted">{inCart ? `${plural(inCart, "sheet")} already in your cart. ` : ""}Price and availability are confirmed by the dealer before payment.</p>
        </div>
        <div className="pdp-support">
          <button type="button" className="text-link" onClick={() => customer.whenSignedIn(() => setAsking(true))}><Icon name="MessageCircle" size={18} /> Ask about this product</button>
          <a className="text-link" href={product.imageUrl} download={`dekovino-${product.designCode}.jpg`} target="_blank" rel="noopener noreferrer" onClick={event => { event.preventDefault(); void saveImage(product.imageUrl, `dekovino-${product.designCode}.jpg`) }}><Icon name="Download" size={18} /> Download design image</a>
        </div>
        <dl className="pdp-specs">
          <div><dt>Design ID</dt><dd>{product.designCode}</dd></div>
          <div><dt>Material</dt><dd>{product.category.name}</dd></div>
          <div><dt>Brand</dt><dd>{product.brand.name}</dd></div>
          <div><dt>Size</dt><dd>{product.dimensions ?? "To be confirmed"}</dd></div>
          <div><dt>Price</dt><dd>On request</dd></div>
          {description && <div className="pdp-spec-description"><dt>Description</dt><dd>{description}</dd></div>}
        </dl>
        {catalogue ? <a className="text-link" {...viewer.link({ url: catalogue.downloadUrl, title: catalogue.name, subtitle: `${catalogue.brand.name} · ${product.category.name}` })} target="_blank" rel="noopener noreferrer"><Icon name="BookOpen" size={16} /> Open {catalogue.brand.name} {catalogue.name} PDF</a> : <p className="tiny muted"><a className="text-link" href="#catalogues">Browse catalogues</a></p>}
        <p><a className="text-link" href={back}><Icon name="ArrowLeft" size={16} /> Back to products</a></p>
      </div>
    </div>
    {related.length > 0 && <section className="pdp-related"><SectionTitle kicker="More to discover" title="Related designs" body="Compare other designs from this brand." /><ProductGrid products={related.slice(0, 4)} back={back} /></section>}
    {asking && <EnquirySheet product={product} onClose={() => setAsking(false)} />}
    {viewer.element}
    {fullSheet && product.fullSheetUrl && <Sheet title={`${product.name} · Full sheet view`} className="pdp-zoom" onClose={() => setFullSheet(false)}><img className="pdp-zoom-image" src={product.fullSheetUrl} alt={`${product.name} full sheet`} /></Sheet>}
    {zoom && <Sheet title={product.name} className="pdp-zoom" onClose={() => setZoom(false)}><img className="pdp-zoom-image" src={image} alt={`${product.name} enlarged`} /></Sheet>}
  </section>
}

export function Catalogues({ place }: { place: Place }) {
  const api = useApi()
  const paging = usePaging(place)
  const brand = place.query.get("brand") ?? ""
  const category = place.query.get("category") ?? ""
  const term = place.query.get("q") ?? ""
  const catalogues = useStoreCatalogues(api.store, { brandId: brand || undefined, categoryId: category || undefined, search: term || undefined })
  const catalogueSearch = useLiveSearch(place)
  const all = useStoreCatalogues(api.store)
  const categories = useStoreCategories(api.store)
  const brands = [...new Map((all.data ?? []).map(item => [item.brand.id, item.brand])).values()].sort((a, b) => a.name.localeCompare(b.name))
  const categoryOf = (id: string) => categories.data?.find(item => item.id === id)
  const viewer = usePdfViewer()

  return <section className="wrap section directory-page catalogue-library">
    <FlowPath steps={[{ label: "E-Catalogues" }]} />
    <div className="directory-heading"><div><div className="eyebrow">Material library</div><Title back="#home">E-Catalogues</Title><p>Browse full collections from each brand as PDF catalogues.</p></div></div>
    <form className="directory-toolbar catalogue-toolbar" role="search" onSubmit={catalogueSearch.submit}>
      <div className="form-field"><label htmlFor="catalogue-search">Search catalogues</label><input id="catalogue-search" name="q" {...catalogueSearch.inputProps} placeholder="Search catalogue or brand" /></div>
      <div className="form-field"><Select id="catalogue-brand" label="Brand" value={brand} onChange={value => go(withQuery(place, { brand: value || null }))}><option value="">All available brands</option>{brands.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></div>
      <div className="form-field catalogue-category"><Select id="catalogue-category" label="Product category" value={category} onChange={value => go(withQuery(place, { category: value || null }))}><option value="">All available categories</option>{categories.data?.filter(item => all.data?.some(c => c.categoryId === item.id)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></div>
    </form>
    {catalogues.isPending ? <Loading label="catalogues" /> : catalogues.isError ? <LoadError error={catalogues.error} retry={() => void catalogues.refetch()} /> : <>
      <p role="status">{plural(catalogues.data.length, "catalogue")} found{(term || brand || category) && <> · <a className="text-link" href="#catalogues">Clear filters</a></>}</p>
      {catalogues.data.length ? <><div className="catalogue-mock-grid catalogue-real-grid">{paging.slice(catalogues.data).map(item => {
        const itemCategory = categoryOf(item.categoryId)
        const pdf = viewer.link({ url: item.downloadUrl, title: item.name, subtitle: [item.brand.name, itemCategory?.name].filter(Boolean).join(" · "), fileName: `${item.brand.name} ${item.name}.pdf` })
        return <article key={item.id} className="catalogue-card catalogue-mock-card">
          <a className="catalogue-cover" {...pdf} target="_blank" rel="noopener noreferrer" aria-label={`Open ${item.brand.name} ${item.name} catalogue`}><PdfCover url={item.downloadUrl} alt={`${item.brand.name} ${item.name} catalogue cover`} fallback={<span className="catalogue-cover-placeholder"><Icon name="BookOpen" size={48} /><span>{item.brand.name}</span></span>} /></a>
          <div className="product-body">
            <span className="tag">{itemCategory?.name ?? "Catalogue"}</span>
            <h2>{item.brand.name}</h2>
            <p>{item.name} · {(item.sizeBytes / 1_048_576).toFixed(1)} MB</p>
            <div className="stack">
              <a className="btn" {...pdf} target="_blank" rel="noopener noreferrer"><Icon name="BookOpen" /> Open PDF</a>
              <a className="btn-outline" href={item.downloadUrl} download><Icon name="Download" /> Download</a>
            </div>
            {itemCategory && <a className="text-link catalogue-brand-link" href={`#category-brand/${itemCategory.slug}/${item.brand.id}`}>Browse {item.brand.name} products</a>}
          </div>
        </article>
      })}</div><Pager place={place} total={catalogues.data.length} label="catalogues" /></> : <div className="empty"><h2>No catalogues found.</h2><p>Try a different search or clear the filters.</p><a className="btn-outline" href="#catalogues">Show all catalogues</a></div>}
    </>}
    {viewer.element}
  </section>
}
