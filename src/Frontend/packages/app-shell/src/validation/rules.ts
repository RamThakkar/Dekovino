/**
 * Input rules shared by every app. Each one mirrors the API's rule (same limits, same
 * messages where possible), so a form catches the mistake before it is sent. The API still
 * checks everything: these are for the user, not for security.
 */

/** FluentValidation's EmailAddress rule: one "@" with text on both sides. */
export function isEmail(value: string): boolean {
  return /^[^@\s]+@[^@\s]+$/.test(value.trim())
}

/**
 * The API's PhoneNumber rule: a 10-digit mobile (spaces, dashes and brackets allowed). A number
 * already stored with a +91, 91 or 0 prefix stays valid.
 */
export function isPhone(value: string): boolean {
  const trimmed = value.trim()
  if (!/^\+?[\d\s()-]+$/.test(trimmed)) return false
  const digits = trimmed.replace(/\D/g, "")
  return digits.length === 10 || (digits.length === 12 && digits.startsWith("91")) || (digits.length === 11 && digits.startsWith("0"))
}

/** An Indian mobile as customers type it: exactly 10 digits, starting 6-9 (a +91 or 0 prefix is allowed). */
export function isIndianMobile(value: string): boolean {
  const digits = value.replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, "")
  return /^[6-9]\d{9}$/.test(digits)
}

/** Six digits, not starting with 0 (the API's Pincode rule). */
export function isPincode(value: string): boolean {
  return /^[1-9]\d{5}$/.test(value.trim())
}

const GST_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"

/** Indian GSTIN with its check digit, as the API checks it (e.g. 27AAPFU0939F1ZV). */
export function isGstin(value: string): boolean {
  const gstin = value.trim().toUpperCase()
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) return false
  let sum = 0
  for (let i = 0; i < 14; i++) {
    const product = GST_ALPHABET.indexOf(gstin.charAt(i)) * (i % 2 === 0 ? 1 : 2)
    sum += Math.floor(product / 36) + (product % 36)
  }
  return gstin.charAt(14) === GST_ALPHABET.charAt((36 - (sum % 36)) % 36)
}

/** The sign-in password policy (IdentityPolicy in the API's settings). */
export const PASSWORD_MIN_LENGTH = 12
export const PASSWORD_MAX_LENGTH = 128
export const PASSWORD_RULE = `Use ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters with an upper-case letter, a lower-case letter, a number and a symbol.`

/** The reason a new password is refused, or null when it meets the policy. */
export function passwordProblem(value: string): string | null {
  if (
    value.length < PASSWORD_MIN_LENGTH ||
    value.length > PASSWORD_MAX_LENGTH ||
    !/[A-Z]/.test(value) ||
    !/[a-z]/.test(value) ||
    !/\d/.test(value) ||
    !/[^A-Za-z0-9]/.test(value)
  ) {
    return PASSWORD_RULE
  }
  return null
}

/** Largest rupee amount the API accepts (₹10 crore), with at most 2 decimals. */
export const MAX_AMOUNT = 100_000_000

/**
 * True for an amount as typed ("1250", "99.5", "0.75") that the API stores as is: not
 * negative, at most 2 decimals and at most ₹10 crore. Checked on the text, because
 * floating-point numbers can't tell 0.1 from 0.10000000000000001.
 */
export function isMoney(value: string): boolean {
  const trimmed = value.trim()
  return /^\d+(\.\d{1,2})?$/.test(trimmed) && Number(trimmed) <= MAX_AMOUNT
}

/** True when the yyyy-mm-dd date is today or later (local time). */
export function isTodayOrLater(value: string): boolean {
  return value >= new Date().toLocaleDateString("en-CA")
}

export type FileRule = { types: readonly string[]; maxBytes: number; label: string }

const MB = 1024 * 1024
const IMAGES = ["image/jpeg", "image/png", "image/webp"] as const

/** The API's upload policies (Storage:UploadPolicies), one per purpose. */
export const FILE_RULES = {
  image: { types: IMAGES, maxBytes: 12 * MB, label: "a JPG, PNG or WebP image up to 12 MB" },
  thumbnail: { types: IMAGES, maxBytes: 5 * MB, label: "a JPG, PNG or WebP image up to 5 MB" },
  idProof: { types: [...IMAGES, "application/pdf"], maxBytes: 5 * MB, label: "a JPG, PNG, WebP or PDF file up to 5 MB" },
  pdf: { types: ["application/pdf"], maxBytes: 20 * MB, label: "a PDF up to 20 MB" },
} as const satisfies Record<string, FileRule>

/** The reason a chosen file is refused, or null when it fits the rule. */
export function fileProblem(file: File, rule: FileRule): string | null {
  if (!rule.types.includes(file.type) || file.size > rule.maxBytes || file.size === 0) {
    return `Choose ${rule.label}.`
  }
  return null
}
