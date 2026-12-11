/**
 * When a form error appears off-screen (the error sits at the top, the Save button at the
 * bottom), scrolls it into view so the person sees why nothing happened. Toasts are fixed on
 * screen already and are left alone.
 */
const ALERT = '[role="alert"]:not(.dk-toast)'

function reveal(element: Element): void {
  if (!(element instanceof HTMLElement) || element.closest('.dk-toast') || !element.textContent?.trim()) return
  const box = element.getBoundingClientRect()
  if (box.width === 0 && box.height === 0) return
  if (box.top >= 0 && box.bottom <= window.innerHeight) return
  element.scrollIntoView({ block: 'center', behavior: 'smooth' })
}

export function installScrollToErrors(): void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return
  const w = window as unknown as { __dkScrollErrors?: boolean }
  if (w.__dkScrollErrors) return
  w.__dkScrollErrors = true

  const check = (node: Node) => {
    const element = node instanceof Element ? node : node.parentElement
    if (!element) return
    const alert = element.closest(ALERT) ?? element.querySelector(ALERT)
    if (alert) reveal(alert)
  }
  new MutationObserver(records => {
    for (const record of records) {
      record.addedNodes.forEach(check)
      if (record.type === 'characterData') check(record.target)
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true })

  // The same error shown again changes no markup: look again just after a form is submitted.
  document.addEventListener('submit', () => {
    window.setTimeout(() => document.querySelectorAll(ALERT).forEach(reveal), 150)
  }, true)
}
