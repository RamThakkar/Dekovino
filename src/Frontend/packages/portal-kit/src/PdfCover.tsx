import { useEffect, useRef, useState, type ReactNode } from "react"

/** First pages already drawn (or failed: null), so scrolling back or revisiting costs nothing. */
const covers = new Map<string, Promise<string | null>>()
const MAX_AT_ONCE = 2
let active = 0
const waiting: (() => void)[] = []

async function takeTurn() {
  if (active >= MAX_AT_ONCE) await new Promise<void>(resolve => waiting.push(resolve))
  active++
}
function giveTurn() {
  active--
  waiting.shift()?.()
}

function cover(url: string, width: number): Promise<string | null> {
  let found = covers.get(url)
  if (!found) {
    found = (async () => {
      await takeTurn()
      try {
        const { renderCover } = await import("./pdf-cover-render")
        return await renderCover(url, width)
      } catch {
        return null
      } finally {
        giveTurn()
      }
    })()
    covers.set(url, found)
  }
  return found
}

/**
 * The first page of a catalogue PDF as a picture, drawn when it scrolls into view
 * (PDF.js loads on first use). While it draws, or if the PDF can't be read, `fallback` shows.
 */
export function PdfCover({ url, alt, fallback, width = 480 }: { url: string; alt: string; fallback: ReactNode; width?: number }) {
  const holder = useRef<HTMLSpanElement>(null)
  const [near, setNear] = useState(false)
  const [picture, setPicture] = useState<string | null>(null)

  useEffect(() => {
    const element = holder.current?.parentElement
    if (!element || typeof IntersectionObserver === "undefined") { setNear(true); return }
    const observer = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) { setNear(true); observer.disconnect() } }, { rootMargin: "200px" })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!near) return
    let cancelled = false
    void cover(url, width).then(result => { if (!cancelled) setPicture(result) })
    return () => { cancelled = true }
  }, [near, url, width])

  return <span ref={holder} style={{ display: "contents" }}>{picture ? <img src={picture} alt={alt} /> : fallback}</span>
}
