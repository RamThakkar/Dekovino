import { describe, expect, it } from "vitest"
import { canUseAdmin } from "./can-use"

describe("canUseAdmin", () => {
  it("lets platform staff in", () => {
    expect(canUseAdmin({ permissions: ["SuperAdmin.Overview.View", "SuperAdmin.Users.View"] })).toBe(true)
  })
  it("keeps a designer out even with granted SuperAdmin work areas", () => {
    expect(canUseAdmin({ permissions: ["Designer.Workspace.View", "SuperAdmin.Products.View", "SuperAdmin.Banners.Edit"] })).toBe(false)
  })
  it("keeps dealers, clients and plain accounts out", () => {
    expect(canUseAdmin({ permissions: ["Dealer.Workspace.View", "SuperAdmin.Orders.View"] })).toBe(false)
    expect(canUseAdmin({ permissions: ["Client.Overview.View"] })).toBe(false)
    expect(canUseAdmin({ permissions: [] })).toBe(false)
  })
})
