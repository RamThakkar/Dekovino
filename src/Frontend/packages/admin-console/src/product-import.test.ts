import { describe, expect, it } from "vitest"
import { importColumns, readImport } from "./ProductLibrary"

const png = (name: string) => new File([new Uint8Array([137, 80, 78, 71])], name, { type: "image/png" })
const header = importColumns.join(",")
const cat = "11111111-1111-4111-8111-111111111111", brand = "22222222-2222-4222-8222-222222222222"

describe("Import CSV", () => {
  it("has every field of the Add product form, and no surface group", () => {
    expect(importColumns).toEqual(["name", "designCode", "quantity", "discountApplicable", "discountType", "discountValue", "dimensions", "finishes", "description", "thumbnail", "image", "fullSheet", "status"])
  })

  it("reads discount, finishes, thumbnail and full sheet into the product", () => {
    const csv = `${header}\nWarm oak,OAK-001,120,Yes,Percentage,10,8 x 4 ft,Matt;Suede,Natural oak,oak-close.png,oak.png,oak-full.png,Published`
    const { rows, problems } = readImport(csv, [png("oak.png"), png("oak-close.png"), png("oak-full.png")], cat, brand)
    expect(problems).toEqual([])
    expect(rows).toHaveLength(1)
    expect(rows[0]!.input).toMatchObject({ name: "Warm oak", designCode: "OAK-001", quantity: 120, discountType: "Percentage", discountValue: 10, finishes: ["Matt", "Suede"], group: null, status: "Published" })
    expect(rows[0]!.thumbnail?.name).toBe("oak-close.png")
    expect(rows[0]!.fullSheet?.name).toBe("oak-full.png")
  })

  it("an old CSV without the new columns still imports, with no discount", () => {
    const { rows, problems } = readImport("name,designCode,image\nSoft stone,ST-1,st.png", [png("st.png")], cat, brand)
    expect(problems).toEqual([])
    expect(rows[0]!.input).toMatchObject({ discountType: null, discountValue: null, status: "Draft" })
    expect(rows[0]!.fullSheet).toBeNull()
  })

  it("refuses bad discounts and missing pictures, row by row", () => {
    const csv = [header,
      "A,A-1,,Yes,Percentage,150,,,,,a.png,,",
      "B,B-1,,Yes,,,,,,,b.png,,",
      "C,C-1,,No,Amount,5,,,,,c.png,,",
      "D,D-1,,Maybe,,,,,,,d.png,,",
      "E,E-1,,No,,,,,,,e.png,e-full.png,"].join("\n")
    const { rows, problems } = readImport(csv, ["a", "b", "c", "d", "e"].map(l => png(`${l}.png`)), cat, brand)
    expect(rows).toEqual([])
    expect(problems.join(" | ")).toContain("Row 2: a discount is 0 or more with at most 2 decimals; a percentage is at most 100")
    expect(problems.join(" | ")).toContain("Row 3: discountType is Percentage or Amount")
    expect(problems.join(" | ")).toContain("Row 4: set discountApplicable to Yes")
    expect(problems.join(" | ")).toContain("Row 5: discountApplicable is Yes or No")
    expect(problems.join(" | ")).toContain("Row 6: the full sheet view e-full.png is not among the chosen images")
  })
})
