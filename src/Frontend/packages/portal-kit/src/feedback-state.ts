import { completeDemoPartners } from "./demo-records";
import { demoProofPath } from "./demo-attachments";
import { useEffect, useState } from "react";
import { initialData } from "./demo-data/admin-data";
import { initialState } from "./demo-data/designer-data";
export type Partner = {
  id: string;
  name: string;
  status: string;
  [key: string]: string;
};
export type Partners = { clients: Partner[]; dealers: Partner[] };
export function readJSON<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function writeJSON(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
  dispatchEvent(new CustomEvent("dk-feedback-change", { detail: key }));
}
export function useLocalData<T>(
  key: string,
  initial: () => T,
): [T, (update: T | ((current: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => readJSON(key, initial()));
  useEffect(() => {
    const sync = () => setValue(readJSON(key, initial()));
    addEventListener("storage", sync);
    addEventListener("dk-feedback-change", sync);
    return () => {
      removeEventListener("storage", sync);
      removeEventListener("dk-feedback-change", sync);
    };
  }, [key]); // initial only supplies a migration fallback.
  return [
    value,
    (update) => {
      const latest = readJSON(key, initial());
      const next =
        typeof update === "function" ? (update as (v: T) => T)(latest) : update;
      writeJSON(key, next);
      setValue(next);
    },
  ];
}
export function partnerSeed(): Partners {
  const admin = readJSON("dk-admin-demo-v1", initialData);
  const designer = readJSON("dk-designer-workspace-v1", initialState);
  const client = readJSON<{ dealers: Array<Record<string, string | boolean>> }>(
    "dk-client-company-demo-v1",
    { dealers: [] },
  );
  const clients: Partner[] = [
    ...admin.clients.map((x) => ({
      ...x,
      name: x.name || x.id,
      status: x.status || "Active",
    })),
    ...designer.records.clients
      .filter((x) => !admin.clients.some((c) => c.name === x.name))
      .map((x) => ({
        id: x.id,
        name: x.name,
        status: x.status,
        context: x.meta,
        email: "",
        validTill: x.date || "",
      })),
    {
      id: "CO-ROY-01",
      name: "Royal Laminates Pvt. Ltd.",
      status: "Active",
      email: "priya@royalelaminates.example",
      context: "Royale Laminates · Royale Studio",
      validTill: "",
    },
  ];
  if (!client.dealers.length)
    client.dealers = [
      {
        id: "DLR-204",
        companyId: "CO-ROY-01",
        brand: "Royale Laminates",
        name: "Mahesh Décor Hub",
        contact: "+91 90000 20004",
        email: "orders@maheshdecor.example",
        pincode: "600042",
        gst: "33ABCDE1234F1Z5",
        active: false,
      },
      {
        id: "DLR-188",
        companyId: "CO-ROY-01",
        brand: "Royale Laminates",
        name: "Greenline Surfaces",
        contact: "+91 90000 20188",
        email: "sales@greenline.example",
        pincode: "600017",
        active: true,
      },
      {
        id: "DLR-176",
        companyId: "CO-ROY-01",
        brand: "Royale Studio",
        name: "Woodstory Chennai",
        contact: "+91 90000 20176",
        email: "hello@woodstory.example",
        pincode: "600020",
        active: false,
      },
    ];
  const dealers: Partner[] = [
    ...admin.dealers.map((x) => ({
      ...x,
      name: x.name || x.id,
      status: x.status || "Active",
    })),
    ...designer.records.dealers.map((x) => ({
      id: x.id,
      name: x.name,
      status: x.status,
      client: x.meta.split(" · ")[0],
      brand: "",
      context: x.meta,
      mobile: "",
      onboarded: "",
    })),
    ...client.dealers.map((x) => ({
      id: String(x.id),
      name: String(x.name),
      status: x.active ? "Active" : "Pending activation",
      client: "Royal Laminates Pvt. Ltd.",
      clientId: String(x.companyId),
      brand: String(x.brand),
      mobile: String(x.contact),
      email: String(x.email),
      pincodes: String(x.pincode),
      gst: String(x.gst || ""),
      categoryId: "laminates",
    })),
  ];
  return { clients, dealers };
}
function withDemoAttachments(input: Partners): Partners {
  const data = completeDemoPartners(input);
  let changed = data !== input;
  const dealers = data.dealers.map(dealer => {
    const proof = demoProofPath(dealer.id);
    if (dealer.idProof || !proof) return dealer;
    changed = true;
    return {...dealer, idProof: proof};
  });
  return changed ? {...data, dealers} : data;
}
export function usePartners() {
  const [data, setData] = useLocalData<Partners>("dk-feedback-partners-v1", () => withDemoAttachments(partnerSeed()));
  const enriched = withDemoAttachments(data);
  useEffect(() => {
    if (enriched !== data) setData(current => withDemoAttachments(current));
  }, [data]);
  return [enriched, setData] as const;
}
export type DemoNotice = {
  id: string;
  text: string;
  time: string;
  recipient: string;
};
export function logRequest(text: string, recipient = "Admin") {
  const rows = readJSON<DemoNotice[]>("dk-feedback-notifications-v1", []);
  writeJSON("dk-feedback-notifications-v1", [
    {
      id: crypto.randomUUID(),
      text,
      time: new Date().toLocaleString("en-IN"),
      recipient,
    },
    ...rows,
  ]);
}
export type Grants = Record<
  string,
  { view: boolean; edit: boolean; add: boolean }
>;
export function useDesignerGrants() {
  return useLocalData<{ name: string; grants: Grants } | null>(
    "dk-designer-grants-v1",
    () => null,
  )[0];
}
const aliases: Record<string, string> = {
  products: "Products",
  banners: "Banners",
  promotions: "Promo codes",
  offers: "Promo codes",
  ranges: "Discounted range",
  catalogues: "Upload e-catalogue",
  designs: "Custom designs",
  clients: "Manage clients",
  "onboard-clients": "Onboard clients",
  dealers: "Dealer management",
  orders: "Order Console",
  enquiries: "Enquiries",
  access: "Dashboard access",
};
export function permitted(
  profile: { grants: Grants } | null,
  module: string,
  action: "view" | "edit" | "add" = "view",
) {
  if (["overview", "notifications"].includes(module)) return true;
  if (!profile) return true;
  const grant = profile.grants[aliases[module] || module];
  return !!grant?.view && (action === "view" || !!grant[action]);
}
