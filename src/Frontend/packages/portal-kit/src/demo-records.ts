/** Deterministic sample values for the browser-only prototype. Existing values win. */
export function missingDemoValue(value: unknown): boolean {
  return (
    value == null ||
    (typeof value === "string" &&
      /^(?:\s*|not provided|not assigned|not defined|to be confirmed|quote pending|—)$/i.test(
        value.trim(),
      ))
  );
}
export function fillDemoFields<T extends object>(
  row: T,
  defaults: Record<string, unknown>,
): T {
  let next: T | undefined;
  for (const [key, value] of Object.entries(defaults))
    if (missingDemoValue((row as Record<string, unknown>)[key])) {
      next ??= { ...row };
      (next as Record<string, unknown>)[key] = value;
    }
  return next || row;
}
const slug = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
export const demoBrandRecords = [
  { id: "BRD-DEMO-001", name: "Sample collection", clientId: "CLI-001" },
  { id: "BRD-DEMO-031", name: "Nordic Living", clientId: "CLI-031" },
  { id: "BRD-DEMO-032", name: "Arbor Studio", clientId: "CLI-031" },
  { id: "BRD-DEMO-022", name: "Wood Stories", clientId: "CLI-022" },
  { id: "BRD-ROY", name: "Royale Laminates", clientId: "CO-ROY-01" },
  { id: "BRD-RST", name: "Royale Studio", clientId: "CO-ROY-01" },
];
export function demoBrandId(name: string) {
  if (name === "Supplied samples") return "DEMO-SAMPLES";
  return (
    demoBrandRecords.find(
      (x) => x.name.toLowerCase() === name.trim().toLowerCase(),
    )?.id || "BRD-DEMO-" + slug(name).toUpperCase()
  );
}
const clientSamples: Record<string, Record<string, string>> = {
  "CLI-001": {
    brands: "Sample collection",
    onboarded: "2026-11-01",
    validTill: "2027-11-01",
  },
  "CLI-031": {
    brands: "Nordic Living, Arbor Studio",
    onboarded: "2026-03-03",
    validTill: "2027-12-31",
    email: "kavya@arbor.example.invalid",
  },
  "CLI-022": {
    brands: "Wood Stories",
    onboarded: "2026-04-12",
    validTill: "2027-12-31",
  },
  "CO-ROY-01": {
    brands: "Royale Laminates, Royale Studio",
    onboarded: "2026-09-01",
    validTill: "2027-09-01",
  },
};
type DemoPartner = {
  id: string;
  name: string;
  status: string;
  [key: string]: string;
};
type DemoPartners = { clients: DemoPartner[]; dealers: DemoPartner[] };
export function completeDemoPartners<T extends DemoPartners>(data: T): T {
  const clients = data.clients.map((row, index) =>
    fillDemoFields(row, {
      email: slug(row.name) + "@example.invalid",
      gst: "DEMO-GST-" + row.id,
      enquiryMobile: "+91 90000 " + String(11000 + index),
      salesMobile: "+91 90000 " + String(12000 + index),
      brands: row.name + " Collection",
      context: row.name + " · Demo company",
      onboarded: "2026-11-01",
      validTill: "2027-11-01",
      ...clientSamples[row.id],
    }),
  );
  const dealers = data.dealers.map((row, index) => {
    const owner = clients.find(
      (x) => x.id === row.clientId || x.name === row.client,
    );
    const brand =
      row.brand || owner?.brands?.split(",")[0]?.trim() || "Demo Collection";
    return fillDemoFields(row, {
      clientId:
        owner?.id ||
        row.clientId ||
        "DEMO-CLIENT-" + slug(row.client || "company"),
      client: owner?.name || row.client || "Demo Company",
      brand,
      brandId: demoBrandId(brand),
      mobile: "+91 90000 " + String(21000 + index),
      email: slug(row.name) + "@example.invalid",
      code: "DEMO-" + row.id,
      address: `${24 + index}, Demo Avenue, ${row.id === "DLR-081" ? "Bengaluru" : "Chennai"}`,
      gst: "DEMO-GST-" + row.id,
      pincodes: row.id === "DLR-081" ? "560038" : "600001",
      categoryId: "laminates",
      onboarded: owner?.onboarded || "2026-11-01",
      validTill: owner?.validTill || "2027-11-01",
      context: row.name + " · Demo dealership",
    });
  });
  return clients.some((x, i) => x !== data.clients[i]) ||
    dealers.some((x, i) => x !== data.dealers[i])
    ? { ...data, clients, dealers }
    : data;
}
export function completeDemoOrder<
  T extends { id: string; [key: string]: string },
>(row: T): T {
  return fillDemoFields(row, {
    dealerMobile: row.route === "Direct" ? "Not applicable" : "+91 90000 21000",
    brandName: "Sample collection · BRD-DEMO-001",
    deliveryAddress: "24, Demo Avenue, Chennai 600001",
    currentOrderStatus: "Order placed",
    total: row.route === "Direct" ? "1850" : "3700",
    dealer: row.route === "Direct" ? "Client fulfilment" : "Sample Dealer",
    placed: "2026-11-12",
  });
}
export function completeDemoProduct<
  T extends { id: string; [key: string]: unknown },
>(row: T, index = 0): T {
  const finishes =
    Array.isArray(row.finishes) &&
    row.finishes.length &&
    !row.finishes.every((value) => missingDemoValue(value))
      ? row.finishes
      : ["Matt (Demo)", "Gloss (Demo)"];
  const filled = fillDemoFields(row, {
    quantity: String(48 + (index % 5) * 12),
    discount: "No",
    discountType: "Percentage",
    discountValue: "0",
    dimensions: "2440 × 1220 mm (Demo)",
    description: `Demo specification: ${row.name || "Surface"} for furniture, cabinetry and interior panels.`,
    updatedAt: "2026-11-01T09:00:00.000Z",
    group: "Demo collection",
  });
  return finishes !== row.finishes ? { ...filled, finishes } : filled;
}
