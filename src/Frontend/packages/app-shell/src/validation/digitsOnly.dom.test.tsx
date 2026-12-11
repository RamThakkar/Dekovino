import { useState } from "react"
import { describe, expect, it } from "vitest"
import { render, screen, userEvent } from "@dekovino/testing"
import { installDigitsOnly } from "./digitsOnly"

function Field({ kind }: { kind: string }) {
  const [value, setValue] = useState("")
  return <label>Number<input data-digits={kind} value={value} onChange={event => setValue(event.target.value)} /></label>
}

describe("installDigitsOnly", () => {
  it("drops letters and extra digits as the person types, in a controlled field", async () => {
    installDigitsOnly()
    const user = userEvent.setup()
    render(<Field kind="pincode" />)
    await user.type(screen.getByLabelText("Number"), "38a0b0097")
    expect((screen.getByLabelText("Number") as HTMLInputElement).value).toBe("380009")
  })

  it("keeps a mobile to 10 digits", async () => {
    installDigitsOnly()
    const user = userEvent.setup()
    render(<Field kind="mobile" />)
    await user.type(screen.getByLabelText("Number"), "98765x432109")
    expect((screen.getByLabelText("Number") as HTMLInputElement).value).toBe("9876543210")
  })
})
