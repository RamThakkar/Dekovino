/**
 * Keeps number fields to digits while the person types or pastes. An input marked
 * `data-digits="mobile"` keeps 10 digits (a pasted +91 / 91 / 0 prefix is dropped);
 * `data-digits="pincode"` keeps 6 digits; `data-digits="otp"` keeps the 6 digits of a sign-in code; `data-digits="pincodes"` keeps digits, commas and spaces.
 */
export function cleanDigits(kind: string, raw: string): string {
  if (kind === "pincodes") return raw.replace(/[^\d,\s]/g, "")
  const digits = raw.replace(/\D/g, "")
  if (kind === "pincode" || kind === "otp") return digits.slice(0, 6)
  let local = digits
  if (/^\s*\+/.test(raw) && local.startsWith("91") && local.length > 10) local = local.slice(2)
  else if (local.length >= 12 && local.startsWith("91")) local = local.slice(2)
  else if (local.length === 11 && local.startsWith("0")) local = local.slice(1)
  return local.slice(0, 10)
}

let installed = false

/** Installs one listener for the whole page; safe to call more than once. */
export function installDigitsOnly(): void {
  if (installed || typeof document === "undefined") return
  installed = true
  document.addEventListener("input", event => {
    const target = event.target
    if (!(target instanceof HTMLInputElement)) return
    const kind = target.dataset.digits
    if (!kind) return
    const clean = cleanDigits(kind, target.value)
    if (clean === target.value) return
    // The native setter skips React's own value tracking, so a controlled input still gets its change event.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(target, clean)
  }, true)
}
