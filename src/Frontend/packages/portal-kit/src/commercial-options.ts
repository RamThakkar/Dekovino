import type { CatalogueSnapshot } from "./catalogue-store.js";
import type { Partner } from "./feedback-state";
export type CommercialScope = {
  clientId: string;
  categoryId: string;
  brandId: string;
  catalogueId: string;
  productId: string;
};
export type CommercialChoice = {
  id: string;
  name: string;
  demo?: boolean;
  file?: string;
};
const previewNames: Record<string, string[]> = {
  laminates: ["Natural Walnut", "Soft Ivory", "Classic Oak"],
  "pvc-doors": ["Plain PVC Door", "Woodgrain PVC Door", "Decorative PVC Door"],
  "door-skins": ["Teak Door Skin", "Oak Door Skin", "Ivory Door Skin"],
  "wpc-doors": ["Solid WPC Door", "Panel WPC Door", "Woodgrain WPC Door"],
  "door-frames": [
    "Standard Door Frame",
    "Wide Door Frame",
    "Woodgrain Door Frame",
  ],
  "plywood-mdf-boards": [
    "Interior MDF Board",
    "Exterior Plywood",
    "Pre-laminated Board",
  ],
  "decorative-veneers": ["Natural Oak Veneer", "Walnut Veneer", "Teak Veneer"],
  "pvc-wpc-wall-panels": [
    "Fluted Wall Panel",
    "Woodgrain Wall Panel",
    "Stone Wall Panel",
  ],
  "acrylic-sheets": [
    "Gloss Ivory Acrylic",
    "Gloss Walnut Acrylic",
    "Matte Grey Acrylic",
  ],
  "edge-banding": ["Ivory Edge Band", "Walnut Edge Band", "Oak Edge Band"],
};
/** Preview choices stay inside the management form and never enter the Customer catalogue. */
export function commercialChoices(
  snapshot: CatalogueSnapshot | null,
  uploads: Partner[],
  scope: CommercialScope,
) {
  const categories: CommercialChoice[] = snapshot?.categories || [];
  const actualProducts = (snapshot?.products || []).filter(
    (x) =>
      x.status !== "Removed" &&
      String(x.clientId || "CLI-001") === scope.clientId,
  );
  const brands: CommercialChoice[] = (snapshot?.brands || [])
    .filter((x) => x.categoryIds.includes(scope.categoryId))
    .map((x) => ({
      ...x,
      demo: !actualProducts.some(
        (p) => p.categoryId === scope.categoryId && p.brandId === x.id,
      ),
    }))
    .sort(
      (a, b) => Number(a.demo) - Number(b.demo) || a.name.localeCompare(b.name),
    );
  const brand = brands.find((x) => x.id === scope.brandId);
  const category = categories.find((x) => x.id === scope.categoryId);
  const catalogues: CommercialChoice[] = [
    ...(snapshot?.catalogues || []),
    ...uploads,
  ]
    .filter(
      (x) =>
        String(x.clientId || "CLI-001") === scope.clientId &&
        x.categoryId === scope.categoryId &&
        x.brandId === scope.brandId,
    )
    .map((x) => ({
      id: String(x.id),
      name: String(x.name),
      file: String(x.file || ""),
    }));
  if (
    scope.clientId === "CLI-001" &&
    scope.categoryId === "laminates" &&
    scope.brandId === "bravia" &&
    !catalogues.some((x) => x.id === "bravia-acrylic")
  )
    catalogues.push({
      id: "bravia-acrylic",
      name: "Bravia Acrylic",
      file: "assets/catalogues/bravia-acrylic.pdf",
    });
  const prefix = `demo-${scope.clientId}-${scope.categoryId}-${scope.brandId}`;
  if (brand && scope.clientId && !catalogues.length)
    catalogues.push({
      id: prefix + "-catalogue",
      name: `${brand.name} ${category?.name || ""} Collection`,
      demo: true,
    });
  const products: CommercialChoice[] = actualProducts
    .filter(
      (x) => x.categoryId === scope.categoryId && x.brandId === scope.brandId,
    )
    .map((x) => ({ id: x.id, name: x.name }));
  if (brand && scope.clientId && !products.length)
    (
      previewNames[scope.categoryId] || [
        "Classic Finish",
        "Natural Finish",
        "Contemporary Finish",
      ]
    ).forEach((name, index) =>
      products.push({
        id: prefix + "-product-" + (index + 1),
        name,
        demo: true,
      }),
    );
  return { categories, brands, catalogues, products };
}
export function choiceLabel(choice: CommercialChoice) {
  return choice.name + (choice.demo ? " (Demo)" : "");
}
