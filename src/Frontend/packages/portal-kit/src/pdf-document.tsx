/// <reference path="./pdf-worker-url.d.ts" />
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type RenderTask } from "pdfjs-dist/legacy/build/pdf.mjs"
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"
import { useCallback, useEffect, useRef, useState } from "react"
import { PdfLoading, PdfShell, pdfIcons, type PdfFile } from "./pdf-shell"

// The legacy build also runs on older phones (iOS 15, older Android browsers).
GlobalWorkerOptions.workerSrc = workerUrl

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3]
/** Pages this far from the one on screen are drawn; the rest are cleared to save memory. */
const KEEP = 2

type Size = { width: number; height: number }

/** One page: a placeholder of the right size, drawn when it comes near the screen. */
function Page({ doc, number, width, visible, onSeen }: { doc: PDFDocumentProxy; number: number; width: number; visible: boolean; onSeen: (n: number, ratio: number) => void }) {
  const holder = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState<Size | null>(null)

  useEffect(() => {
    let cancelled = false
    void doc.getPage(number).then(page => {
      if (cancelled) return
      const base = page.getViewport({ scale: 1 })
      setSize({ width: base.width, height: base.height })
    })
    return () => { cancelled = true }
  }, [doc, number])

  useEffect(() => {
    const element = holder.current
    if (!element || typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver(([entry]) => entry && onSeen(number, entry.intersectionRatio), { threshold: [0, 0.25, 0.5, 0.75, 1] })
    observer.observe(element)
    return () => observer.disconnect()
  }, [number, onSeen])

  useEffect(() => {
    const target = canvas.current
    if (!visible || !size || !target) {
      if (target) { target.width = 0; target.height = 0 }
      return
    }
    let task: RenderTask | null = null
    let cancelled = false
    void doc.getPage(number).then(page => {
      if (cancelled) return
      const scale = width / size.width
      // Sharp on high-density screens, but capped so cheap phones don't run out of memory.
      const density = Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.5 : 2)
      const viewport = page.getViewport({ scale: scale * density })
      target.width = Math.floor(viewport.width)
      target.height = Math.floor(viewport.height)
      task = page.render({ canvas: target, viewport })
      task.promise.catch(() => undefined)
    })
    return () => { cancelled = true; task?.cancel() }
  }, [doc, number, size, visible, width])

  const height = size ? (width * size.height) / size.width : width * 1.414
  return <div ref={holder} className="pdf-viewer-page" data-page={number} style={{ width, height }} aria-label={`Page ${number}`} role="img">
    <canvas ref={canvas} style={{ width, height }} />
  </div>
}

/** The opened document: pages stacked in a scrolling column, with paging and zoom in the header. */
export default function PdfDocument({ file, titleId, closeButton, onClose }: {
  file: PdfFile; titleId: string; closeButton: React.RefObject<HTMLButtonElement | null>; onClose: () => void
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [progress, setProgress] = useState<number | undefined>(undefined)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [page, setPage] = useState(1)
  const [zoom, setZoom] = useState<number | "fit">("fit")
  const [fitWidth, setFitWidth] = useState(800)
  const [pageWidth, setPageWidth] = useState(612)
  const seen = useRef(new Map<number, number>())

  useEffect(() => {
    let alive = true
    setFailed(false)
    setDoc(null)
    const task = getDocument({ url: file.url, withCredentials: false })
    task.onProgress = ({ loaded, total }: { loaded: number; total: number }) => { if (alive && total > 0) setProgress(Math.min(1, loaded / total)) }
    task.promise.then(async opened => {
      if (!alive) return
      const first = await opened.getPage(1)
      setPageWidth(first.getViewport({ scale: 1 }).width)
      setDoc(opened)
    }, () => { if (alive) setFailed(true) })
    return () => { alive = false; void task.destroy() }
  }, [file.url, attempt])

  // "Fit": the page fills the popup's width (minus padding), at most 1100 px.
  useEffect(() => {
    const element = scroller.current
    if (!element) return
    const measure = () => setFitWidth(Math.max(240, Math.min(1100, element.clientWidth - 32)))
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [doc])

  // The page most on screen is the current one.
  const onSeen = useCallback((number: number, ratio: number) => {
    seen.current.set(number, ratio)
    let best = 1, bestRatio = -1
    for (const [n, r] of seen.current) if (r > bestRatio) { best = n; bestRatio = r }
    if (bestRatio > 0) setPage(best)
  }, [])

  const pages = doc?.numPages ?? 0
  const width = zoom === "fit" ? fitWidth : pageWidth * zoom
  const percent = Math.round((width / pageWidth) * 100)
  const goTo = (n: number) => {
    const target = Math.min(Math.max(1, n), pages)
    scroller.current?.querySelector(`[data-page="${target}"]`)?.scrollIntoView({ block: "start" })
    setPage(target)
  }
  const step = (direction: 1 | -1) => {
    const current = zoom === "fit" ? width / pageWidth : zoom
    const next = direction > 0 ? ZOOMS.find(z => z > current + 0.01) : [...ZOOMS].reverse().find(z => z < current - 0.01)
    if (next) setZoom(next)
  }

  // Arrow keys and Page Up/Down move between pages; + and - zoom.
  useEffect(() => {
    if (!doc) return
    const keys = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).tagName === "INPUT") return
      if (event.key === "ArrowRight" || event.key === "PageDown") { event.preventDefault(); goTo(page + 1) }
      else if (event.key === "ArrowLeft" || event.key === "PageUp") { event.preventDefault(); goTo(page - 1) }
      else if (event.key === "+" || event.key === "=") step(1)
      else if (event.key === "-") step(-1)
    }
    document.addEventListener("keydown", keys)
    return () => document.removeEventListener("keydown", keys)
  })

  const controls = doc && <>
    <div className="pdf-viewer-group" role="group" aria-label="Pages">
      <button type="button" className="pdf-viewer-button" onClick={() => goTo(page - 1)} disabled={page <= 1} aria-label="Previous page">{pdfIcons.previous}</button>
      <span className="pdf-viewer-count" aria-live="polite">Page {page} of {pages}</span>
      <button type="button" className="pdf-viewer-button" onClick={() => goTo(page + 1)} disabled={page >= pages} aria-label="Next page">{pdfIcons.next}</button>
    </div>
    <div className="pdf-viewer-group pdf-viewer-zoom" role="group" aria-label="Zoom">
      <button type="button" className="pdf-viewer-button" onClick={() => step(-1)} disabled={width / pageWidth <= ZOOMS[0]! + 0.01} aria-label="Zoom out">{pdfIcons.zoomOut}</button>
      <span className="pdf-viewer-count">{percent}%</span>
      <button type="button" className="pdf-viewer-button" onClick={() => step(1)} disabled={width / pageWidth >= ZOOMS.at(-1)! - 0.01} aria-label="Zoom in">{pdfIcons.zoomIn}</button>
      <button type="button" className="pdf-viewer-button" onClick={() => setZoom("fit")} aria-pressed={zoom === "fit"} aria-label="Fit to width">{pdfIcons.fit}</button>
    </div>
  </>

  return <PdfShell file={file} titleId={titleId} closeButton={closeButton} onClose={onClose} controls={controls}>
    <div ref={scroller} className="pdf-viewer-pages">
      {failed ? <div className="pdf-viewer-state" role="alert">
          <p>This catalogue couldn't be opened here.</p>
          <div className="pdf-viewer-state-actions">
            <button type="button" className="pdf-viewer-button pdf-viewer-primary" onClick={() => setAttempt(n => n + 1)}>Try again</button>
            <a className="pdf-viewer-button" href={file.url} target="_blank" rel="noopener noreferrer">Open in the browser</a>
          </div>
        </div>
        : !doc ? <PdfLoading progress={progress} />
        : Array.from({ length: pages }, (_, i) => i + 1).map(n =>
            <Page key={n} doc={doc} number={n} width={width} visible={Math.abs(n - page) <= KEEP} onSeen={onSeen} />)}
    </div>
  </PdfShell>
}
