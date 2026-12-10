// Vite turns image imports into their URL (apps get this from vite/client; the package
// type-checked on its own doesn't).
declare module '*.jpg' {
  const url: string;
  export default url;
}
declare module '*.png' {
  const url: string;
  export default url;
}
