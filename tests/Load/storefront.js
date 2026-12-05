// Shoppers browsing the store, signed out: categories, brands, product lists with filters,
// product pages, offers. The busiest traffic once the site is public.
import { sleep } from "k6"
import { getJson, json, stages, thresholds } from "./lib.js"

export const options = { scenarios: { shoppers: { executor: "ramping-vus", stages: stages() } }, thresholds }

export function setup() {
  const products = json(getJson("/api/store/products?pageSize=50"))
  return { productIds: (products?.items || []).map((p) => p.id) }
}

export default function (data) {
  getJson("/api/store/categories")
  getJson("/api/store/brands")
  getJson("/api/store/banners")
  sleep(1)
  getJson("/api/store/products?pageSize=20", { name: "/api/store/products" })
  getJson("/api/store/products?pageSize=20&sort=NameDescending", { name: "/api/store/products (sorted)" })
  getJson("/api/store/products/filters")
  sleep(1)
  if (data.productIds.length) {
    const id = data.productIds[Math.floor(Math.random() * data.productIds.length)]
    getJson(`/api/store/products/${id}`, { name: "/api/store/products/{id}" })
  }
  getJson("/api/store/offers")
  getJson("/api/store/pincodes/400001", { name: "/api/store/pincodes/{code}" })
  sleep(2)
}
