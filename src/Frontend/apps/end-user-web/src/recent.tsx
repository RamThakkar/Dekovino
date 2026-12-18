import { useCustomerMutation, useStoreProductsById } from "@dekovino/api-client"
import { useApi, useNotify, useTransient } from "@dekovino/app-shell"
import { useState, type FormEvent } from "react"
import { ProductCard } from "./browse"
import { useCustomer } from "./customer"
import { clearViewed, readViewed } from "./recent-store"
import { Empty, FormError, Icon, Sheet, Title } from "./ui"

/** "Recently viewed": the last designs this browser opened, as the approved design lists them. */
export function RecentlyViewed() {
  const api = useApi()
  const [ids, setIds] = useState(readViewed)
  const found = useStoreProductsById(api.store, ids)
  const products = ids.flatMap(id => found[id] ? [found[id]] : [])
  return <section className="wrap section">
    <div className="eyebrow">Your activity</div><Title back="#account">Recently viewed</Title>
    {products.length
      ? <><div className="grid">{products.map(product => <ProductCard key={product.id} product={product} back="#recent" />)}</div>
          <p><button type="button" className="text-link" onClick={() => { clearViewed(); setIds([]) }}>Clear recently viewed</button></p></>
      : <Empty icon="History" title="Nothing viewed yet." body="Designs you open appear here, newest first."><a className="btn" href="#categories">Explore products</a></Empty>}
  </section>
}

/** "Rate your experience": 1 to 5 stars and an optional comment, sent to the team as feedback. */
export function RatingSheet({ onClose }: { onClose: () => void }) {
  const api = useApi()
  const notify = useNotify()
  const customer = useCustomer()
  const [stars, setStars] = useState(0)
  const [error, setError] = useTransient("", 10000)
  const send = useCustomerMutation(({ note }: { note: string }) => api.customer.sendFeedback("Rating", note))
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!stars) { setError("Choose a rating from 1 to 5 stars."); return }
    const comment = String(new FormData(event.currentTarget).get("comment") ?? "").trim()
    try {
      await send.mutateAsync({ note: `${stars} of 5 stars${comment ? `: ${comment}` : ""}` })
      notify.success("Thank you for rating your experience.")
      onClose()
    } catch { setError("We could not send your rating. Please try again.") }
  }
  if (!customer.signedIn) return null
  return <Sheet title="Rate your experience" onClose={onClose}>
    <form className="form" noValidate onSubmit={event => void submit(event)}>
      <div className="rating-stars" role="radiogroup" aria-label="Your rating">
        {[1, 2, 3, 4, 5].map(value => <button key={value} type="button" role="radio" aria-checked={stars === value} aria-label={`${value} ${value === 1 ? "star" : "stars"}`}
          className={value <= stars ? "star on" : "star"} onClick={() => { setStars(value); setError("") }}><Icon name="Star" size={30} /></button>)}
      </div>
      <div className="form-field"><label htmlFor="rating-comment">Tell us more (optional)</label><textarea id="rating-comment" name="comment" maxLength={900} /></div>
      <FormError message={error} />
      <button type="submit" className="btn" disabled={send.isPending} aria-busy={send.isPending}>{send.isPending ? "Sending…" : "Send rating"}</button>
    </form>
  </Sheet>
}
