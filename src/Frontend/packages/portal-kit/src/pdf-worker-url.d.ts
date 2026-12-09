// Vite turns this import into the worker file's URL (apps get this from vite/client; packages
// type-checked on their own don't).
declare module "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url" {
  const url: string
  export default url
}
