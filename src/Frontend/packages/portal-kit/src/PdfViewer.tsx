import { Suspense, lazy, useCallback, useEffect, useRef, useState, type MouseEvent } from "react"
import { PdfLoading, PdfShell, type PdfFile } from "./pdf-shell"
import "./pdf-viewer.css"

export type { PdfFile } from "./pdf-shell"

// The PDF library (about 1 MB) loads only when a catalogue is opened.
const PdfDocument = lazy(() => import("./pdf-document"))

/**
 * A catalogue PDF in a full-screen popup that follows the app's colours (light and dark):
 * the name, page "3 of 24", previous and next, zoom, Download and Close. Pages are drawn
 * by PDF.js, so it looks and works the same in every browser and on phones (where the
 * browser's own viewer often only downloads the file). Escape or Close shuts it.
 */
export function PdfViewer({ file, onClose }: { file: PdfFile; onClose: () => void }) {
  const dialog = useRef<HTMLDivElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const titleId = useRef(`pdf-title-${Math.random().toString(36).slice(2, 8)}`).current

  // Focus moves into the popup and back to where it was; the page behind doesn't scroll.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    closeButton.current?.focus()
    return () => { document.body.style.overflow = overflow; previous?.focus?.() }
  }, [])

  // Escape closes; Tab stays inside the popup.
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return }
      if (event.key !== "Tab" || !dialog.current) return
      const focusable = [...dialog.current.querySelectorAll<HTMLElement>("button:not([disabled]), a[href], input, [tabindex]:not([tabindex='-1'])")]
      const first = focusable[0], last = focusable.at(-1)
      if (!first || !last) return
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener("keydown", keys)
    return () => document.removeEventListener("keydown", keys)
  }, [onClose])

  return (
    <div className="pdf-viewer-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
      <div ref={dialog} className="pdf-viewer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <Suspense fallback={<PdfShell file={file} titleId={titleId} closeButton={closeButton} onClose={onClose}><PdfLoading /></PdfShell>}>
          <PdfDocument file={file} titleId={titleId} closeButton={closeButton} onClose={onClose} />
        </Suspense>
      </div>
    </div>
  )
}

/**
 * Opens catalogue PDFs in the popup: `viewer.open({ url, title })`, and render
 * `viewer.element` once anywhere on the screen. `viewer.link(file)` gives a link's
 * `href` and `onClick`: a normal click opens the popup, while Ctrl/Cmd-click or
 * middle-click still opens the PDF in a new tab.
 */
export function usePdfViewer() {
  const [file, setFile] = useState<PdfFile | null>(null)
  const close = useCallback(() => setFile(null), [])
  const link = (target: PdfFile) => ({
    href: target.url,
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      setFile(target)
    },
  })
  return {
    open: setFile,
    close,
    link,
    isOpen: file !== null,
    element: file ? <PdfViewer key={file.url} file={file} onClose={close} /> : null,
  }
}
