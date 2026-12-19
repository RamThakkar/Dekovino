import { describe, expect, it } from "vitest"
import { cleanDigits } from "./digitsOnly"

describe("cleanDigits", () => {
  it("keeps pincodes to 6 digits", () => {
    expect(cleanDigits("pincode", "38a0 009x1")).toBe("380009")
  })
  it("keeps mobiles to 10 digits and drops a pasted +91, 91 or 0", () => {
    expect(cleanDigits("mobile", "98a76-54321")).toBe("987654321")
    expect(cleanDigits("mobile", "98765432101234")).toBe("9876543210")
    expect(cleanDigits("mobile", "+91 98765 43210")).toBe("9876543210")
    expect(cleanDigits("mobile", "919876543210")).toBe("9876543210")
    expect(cleanDigits("mobile", "09876543210")).toBe("9876543210")
  })
  it("keeps a sign-in code to 6 digits", () => {
    expect(cleanDigits("otp", "12ab34cd56ef78")).toBe("123456")
    expect(cleanDigits("otp", "1234567890")).toBe("123456")
    expect(cleanDigits("otp", "abc")).toBe("")
  })
  it("keeps a list of pincodes to digits, commas and spaces", () => {
    expect(cleanDigits("pincodes", "380009, 380x015")).toBe("380009, 380015")
  })
})
