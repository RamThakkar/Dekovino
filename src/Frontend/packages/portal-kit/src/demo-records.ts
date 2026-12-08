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
/** Sample order values for the Payments preview (the one screen still on sample data). */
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
