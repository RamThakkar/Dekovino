import { describe, expect, it } from "vitest"
import { payOnce } from "./payments"

describe("payOnce", () => {
  it("ignores a second tap while a payment is still starting or open", async () => {
    let release: (value: string) => void = () => undefined
    let started = 0
    const work = () => { started++; return new Promise<string>(resolve => { release = resolve }) }

    const first = payOnce(work)
    const second = payOnce(work)
    expect(await second).toBeUndefined()
    release("paid")
    expect(await first).toBe("paid")
    expect(started).toBe(1)
  })

  it("allows the next payment once the first has finished, even when it failed", async () => {
    const failed = await payOnce(() => Promise.reject(new Error("declined"))).catch((error: unknown) => error)
    expect((failed as Error).message).toBe("declined")
    expect(await payOnce(() => Promise.resolve("paid"))).toBe("paid")
  })
})
