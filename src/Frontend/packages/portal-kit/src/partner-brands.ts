import { demoBrandId, demoBrandRecords } from "./demo-records";
import { readJSON, type Partner, type Partners } from "./feedback-state";
export type BrandReference = { id: string; name: string };
type Catalogue = {
  brands: { id: string; name: string }[];
  products: { clientId?: unknown; brandId?: string }[];
};
const names = (value = "") =>
  value
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
export function partnerBrands(
  client: Partner,
  partners: Partners,
  catalogue: Catalogue | null,
): BrandReference[] {
  const managed = readJSON<
    Array<{ id: string; name: string; clientId: string }>
  >("dk-admin-brands-v1", []);
  const known = [
    ...managed.filter((x) => x.clientId === client.id),
    ...demoBrandRecords.filter(x=>x.clientId===client.id),
    ...(catalogue?.brands || []),
  ];
  const result: BrandReference[] = [];
  const add = (name: string, id = "") => {
    if (!name) return;
    const match = known.find((x) =>
      id ? x.id === id : x.name.toLowerCase() === name.toLowerCase(),
    );
    const value = { name: match?.name || name, id: (match?.id === "unassigned" ? demoBrandId(name) : match?.id) || id || demoBrandId(name) };
    if (!result.some((x) => x.name.toLowerCase() === value.name.toLowerCase()))
      result.push(value);
  };
  managed
    .filter((x) => x.clientId === client.id)
    .forEach((x) => add(x.name, x.id));
  (catalogue?.products || [])
    .filter((x) => String(x.clientId || "CLI-001") === client.id)
    .forEach((x) => {
      const brand = known.find((b) => b.id === x.brandId);
      if (brand) add(brand.name, brand.id);
    });
  names(client.brands).forEach((x) => add(x));
  partners.dealers
    .filter((x) => x.clientId === client.id || x.client === client.name)
    .forEach((x) =>
      names(x.brand).forEach((name) =>
        add(name, names(x.brand).length === 1 ? x.brandId : ""),
      ),
    );
  return result;
}
export function dealerBrands(
  dealer: Partner,
  catalogue: Catalogue | null,
): string {
  const managed = readJSON<BrandReference[]>("dk-admin-brands-v1", []);
  return (
    names(dealer.brand)
      .map((name) => {
        const match = [...managed, ...demoBrandRecords, ...(catalogue?.brands || [])].find(
          (x) =>
            (names(dealer.brand).length === 1 && x.id === dealer.brandId) ||
            x.name.toLowerCase() === name.toLowerCase(),
        );
        return `${name} · Brand ID: ${match?.id || (names(dealer.brand).length === 1 ? dealer.brandId : "") || demoBrandId(name)}`;
      })
      .join("; ") || "Not provided"
  );
}
