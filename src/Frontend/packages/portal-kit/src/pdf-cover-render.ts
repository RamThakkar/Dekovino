/// <reference path="./pdf-worker-url.d.ts" />
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs"
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"

GlobalWorkerOptions.workerSrc = workerUrl

/** Draws page 1 of a PDF to a JPEG data address at the given width. Loaded lazily by PdfCover. */
export async function renderCover(url: string, width: number): Promise<string> {
  const task = getDocument({ url })
  const doc = await task.promise
  try {
    const page = await doc.getPage(1)
    const base = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: width / base.width })
    const canvas = document.createElement("canvas")
    canvas.width = Math.floor(viewport.width)
    canvas.height = Math.floor(viewport.height)
    await page.render({ canvas, viewport }).promise
    return canvas.toDataURL("image/jpeg", 0.82)
  } finally {
    void task.destroy()
  }
}
