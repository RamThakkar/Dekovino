import { describe, expect, it } from "vitest"
import { FILE_RULES, fileProblem, isEmail, isGstin, isIndianMobile, isMoney, isPhone, isPincode, passwordProblem } from "./rules"

describe("input rules (mirror the API's validators)", () => {
  it("accepts an email with text on both sides of one @", () => {
    expect(isEmail("riya@example.com")).toBe(true)
    expect(isEmail(" riya@example.com ")).toBe(true)
    expect(isEmail("riya.example.com")).toBe(false)
    expect(isEmail("@example.com")).toBe(false)
    expect(isEmail("riya@")).toBe(false)
  })

  it("accepts phone numbers with exactly 10 digits (a stored +91 or 0 prefix is tolerated)", () => {
    expect(isPhone("98765 43210")).toBe(true)
    expect(isPhone("(98765) 43210")).toBe(true)
    expect(isPhone("+91 98765 43210")).toBe(true)
    expect(isPhone("12345")).toBe(false)
    expect(isPhone("98765+43210")).toBe(false)
    expect(isPhone("987654321012")).toBe(false)
    expect(isPhone("9876543210123456")).toBe(false)
    expect(isPhone("(079) 2654-32")).toBe(false)
  })

  it("accepts Indian mobiles with or without +91 or 0", () => {
    expect(isIndianMobile("9876543210")).toBe(true)
    expect(isIndianMobile("+91 98765 43210")).toBe(true)
    expect(isIndianMobile("09876543210")).toBe(true)
    expect(isIndianMobile("5876543210")).toBe(false)
    expect(isIndianMobile("987654321")).toBe(false)
  })

  it("accepts six-digit pincodes that don't start with 0", () => {
    expect(isPincode("380009")).toBe(true)
    expect(isPincode("080009")).toBe(false)
    expect(isPincode("38000")).toBe(false)
  })

  it("checks the GSTIN pattern and its check digit", () => {
    expect(isGstin("27AAPFU0939F1ZV")).toBe(true)
    expect(isGstin("27aapfu0939f1zv")).toBe(true)
    expect(isGstin("27AAPFU0939F1ZX")).toBe(false)
    expect(isGstin("27AAPFU0939F1Z")).toBe(false)
  })

  it("refuses passwords that miss the policy", () => {
    expect(passwordProblem("Sample-Pass-2026!")).toBeNull()
    expect(passwordProblem("short")).toMatch(/12 to 128/)
    expect(passwordProblem("Aa1!" + "x".repeat(124))).toBeNull() // 128 characters
    expect(passwordProblem("Aa1!" + "x".repeat(125))).toMatch(/12 to 128/) // 129
    expect(passwordProblem("sample-pass-2026!")).not.toBeNull()
    expect(passwordProblem("Sample-Pass-twenty")).not.toBeNull()
    expect(passwordProblem("SamplePass2026")).not.toBeNull()
  })

  it("accepts amounts with at most 2 decimals up to ₹10 crore", () => {
    expect(isMoney("1499")).toBe(true)
    expect(isMoney("0.1")).toBe(true)
    expect(isMoney("99.99")).toBe(true)
    expect(isMoney("99.999")).toBe(false)
    expect(isMoney("-5")).toBe(false)
    expect(isMoney("1e3")).toBe(false)
    expect(isMoney("100000000")).toBe(true)
    expect(isMoney("100000000.01")).toBe(false)
  })

  it("checks a file's type and size against its upload rule", () => {
    const png = new File(["x"], "a.png", { type: "image/png" })
    const gif = new File(["x"], "a.gif", { type: "image/gif" })
    expect(fileProblem(png, FILE_RULES.image)).toBeNull()
    expect(fileProblem(gif, FILE_RULES.image)).toMatch(/JPG, PNG or WebP/)
    expect(fileProblem(png, FILE_RULES.pdf)).toMatch(/PDF/)
    const big = new File([new Uint8Array(FILE_RULES.thumbnail.maxBytes + 1)], "big.png", { type: "image/png" })
    expect(fileProblem(big, FILE_RULES.thumbnail)).toMatch(/5 MB/)
  })
})
