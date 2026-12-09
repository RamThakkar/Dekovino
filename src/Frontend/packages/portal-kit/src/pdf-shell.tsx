import { useEffect, type ReactNode, type RefObject } from "react"

export type PdfFile = {
  /** The PDF's address (the catalogue's downloadUrl). */
  url: string
  /** Shown in the header, e.g. the catalogue name. */
  title: string
  /** A second line, e.g. "Alpha Gloss · Laminates". */
  subtitle?: string
  /** Name for Download; defaults to the title. */
  fileName?: string
}

const svg = (path: ReactNode) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{path}</svg>
)
export const pdfIcons = {
  close: svg(<path d="M18 6 6 18M6 6l12 12" />),
  previous: svg(<path d="m15 18-6-6 6-6" />),
  next: svg(<path d="m9 18 6-6-6-6" />),
  zoomOut: svg(<><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3M8 11h6" /></>),
  zoomIn: svg(<><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3M8 11h6M11 8v6" /></>),
  fit: svg(<path d="M3 8V5a2 2 0 0 1 2-2h3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M21 16v3a2 2 0 0 1-2 2h-3" />),
  download: svg(<><path d="M12 3v12M7 10l5 5 5-5" /><path d="M5 21h14" /></>),
}

/** The header and body frame, shared by the loading state and the document. */
export function PdfShell({ file, titleId, closeButton, onClose, controls, children }: {
  file: PdfFile; titleId: string; closeButton: RefObject<HTMLButtonElement | null>; onClose: () => void; controls?: ReactNode; children: ReactNode
}) {
  // The loading frame is swapped for the document's frame once PDF.js arrives; keep focus on Close.
  useEffect(() => {
    const active = document.activeElement
    if (!active || active === document.body) closeButton.current?.focus()
  }, [closeButton])
  return <>
    <header className="pdf-viewer-head">
      <div className="pdf-viewer-title"><h2 id={titleId}>{file.title}</h2>{file.subtitle && <p>{file.subtitle}</p>}</div>
      <div className="pdf-viewer-controls">
        {controls}
        <a className="pdf-viewer-button pdf-viewer-download" href={file.url} download={file.fileName ?? `${file.title}.pdf`} aria-label="Download PDF">
          {pdfIcons.download}<span>Download</span>
        </a>
        <button ref={closeButton} type="button" className="pdf-viewer-button" onClick={onClose} aria-label="Close">{pdfIcons.close}</button>
      </div>
    </header>
    <div className="pdf-viewer-body">{children}</div>
  </>
}

export function PdfLoading({ progress }: { progress?: number }) {
  return <div className="pdf-viewer-state" role="status">
    <span className="pdf-viewer-spinner" aria-hidden="true" />
    <p>Opening the catalogue{progress !== undefined ? ` · ${Math.round(progress * 100)}%` : "…"}</p>
    {progress !== undefined && <div className="pdf-viewer-progress"><span style={{ width: `${Math.round(progress * 100)}%` }} /></div>}
  </div>
}

