import { fillDemoFields } from "./demo-records";
import { commercialChoices, choiceLabel, type CommercialChoice } from "./commercial-options";
import { SelectControl } from "./SelectControl";
import { initialData } from "./demo-data/admin-data";
import { initialState } from "./demo-data/designer-data";
import { useEffect, useState, type ComponentType, type FormEvent, type ReactNode } from "react";
import { ModuleTitle } from "./ModuleTitle";
import {
  readCatalogue,
  subscribe,
  type CatalogueSnapshot,
} from "./catalogue-store.js";
import {
  usePartners,
  useLocalData,
  useDesignerGrants,
  permitted,
  readJSON,
  type Partner,
} from "./feedback-state";
import "./catalogue-console.css";
import "./feedback.css";
type IconType = ComponentType<{ name: string; size?: number }>;
export function useCatalogue() {
  const [snapshot, setSnapshot] = useState<CatalogueSnapshot | null>(null);
  useEffect(() => {
    let active = true;
    const sync = () => {
      readCatalogue()
        .then((data) => {
          if (active) setSnapshot(data);
        })
        .catch(() => {});
    };
    sync();
    const off = subscribe(sync);
    return () => {
      active = false;
      off();
    };
  }, []);
  return snapshot;
}
export type Eligibility = {
  clientId: string;
  categoryId: string;
  brandId: string;
  productId: string;
  catalogueId: string;
};
export function EligibilityFields({
  value,
  onChange,
  Icon,
  catalogueField,
  uploads,
}: {
  value: Eligibility;
  onChange: (value: Eligibility) => void;
  Icon: IconType;
  catalogueField?: ReactNode;
  uploads: Partner[];
}) {
  const snapshot = useCatalogue();
  const [partners] = usePartners();
  const choices = commercialChoices(snapshot, uploads, value);
  function dropdown(
    label: string,
    key: keyof Eligibility,
    options: CommercialChoice[],
    waitingForParent = false,
  ) {
    const prerequisite: Record<keyof Eligibility, string> = {
      clientId: "",
      categoryId: "Select Client first",
      brandId: "Select Product Category first",
      productId: "Select Brand first",
      catalogueId: "Select Brand first",
    };
    const choices = waitingForParent ? [] : options;
    const guidance = waitingForParent
      ? prerequisite[key]
      : choices.length
        ? ""
        : `No ${label.toLowerCase()} choices available for this selection`;
    const helpId = `eligibility-${key}-help`;
    return (
      <label>
        {label}
        <SelectControl
          Icon={Icon}
          aria-label={label}
          name={key}
          value={value[key]}
          aria-describedby={guidance ? helpId : undefined}
          required
          onChange={(e) => {
            const id = e.target.value;
            onChange(
              key === "clientId"
                ? {
                    clientId: id,
                    categoryId: "",
                    brandId: "",
                    productId: "",
                    catalogueId: "",
                  }
                : key === "categoryId"
                  ? {
                      ...value,
                      categoryId: id,
                      brandId: "",
                      productId: "",
                      catalogueId: "",
                    }
                  : key === "brandId"
                    ? {
                        ...value,
                        brandId: id,
                        productId: "",
                        catalogueId: "",
                      }
                    : { ...value, [key]: id },
            );
          }}
        >
          <option value="">
            {guidance || `Choose ${label.toLowerCase()}`}
          </option>
          {choices.map((x) => (
            <option key={x.id} value={x.id}>
              {choiceLabel(x)}
            </option>
          ))}
        </SelectControl>
        {guidance && <small id={helpId}>{guidance}.</small>}
      </label>
    );
  }
  return (
    <>
      <fieldset className="full feedback-grid eligibility-group"><legend>Applies to</legend>
      {dropdown("Client", "clientId", partners.clients)}
      {dropdown(
        "Product Category",
        "categoryId",
        choices.categories,
        !value.clientId,
      )}
      {dropdown(
        "Brand",
        "brandId",
        choices.brands,
        !value.categoryId,
      )}
      {catalogueField}
      </fieldset>
      {dropdown(
        "Product",
        "productId",
        choices.products,
        !value.brandId,
      )}
      <p className="full promotion-scope-note">Options marked Demo are sample records. Select Client → Product Category → Brand, then Catalogue and Product.</p>
    </>
  );
}
export function CommercialConsole({
  kind,
  Icon,
  role = "Admin",
}: {
  kind: "offers" | "ranges";
  Icon: IconType;
  role?: "Admin" | "Designer";
}) {
  const [rows, setRows] = useLocalData<Partner[]>(
    "dk-feedback-" + kind + "-v1",
    () => {
      const admin = readJSON("dk-admin-demo-v1", initialData);
      const designer = readJSON("dk-designer-workspace-v1", initialState);
      return [
        ...admin[kind].map((x) => ({
          ...x,
          name: x.name || x.id,
          status: x.status || "Draft",
        })),
        ...designer.records.promotions
          .filter((x) =>
            kind === "ranges"
              ? x.id.startsWith("RNG")
              : !x.id.startsWith("RNG"),
          )
          .map((x) => ({
            id: x.id,
            name: x.name,
            status: x.status,
            context: x.meta,
            condition: x.detail,
            validTill: x.date || "",
          })),
      ];
    },
  );
  const [editing, setEditing] = useState<Partner | "new" | null>(null);
  const [selected, setSelected] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [scope, setScope] = useState<Eligibility>({
    clientId: "",
    categoryId: "",
    brandId: "",
    productId: "",
    catalogueId: "",
  });
  const snapshot = useCatalogue();
  const [catalogues] = useLocalData<Partner[]>(
    "dk-feedback-catalogues-v1",
    () => [],
  );
  const grants = useDesignerGrants();
  const [partners] = usePartners();
  const choices = commercialChoices(snapshot,catalogues,scope);
  const availableCatalogues = choices.catalogues;
  const cataloguePrompt = !scope.clientId
    ? "Select Client first"
    : !scope.categoryId
      ? "Select Product Category first"
      : !scope.brandId
        ? "Select Brand first"
        : !snapshot
          ? "Loading catalogues…"
          : !availableCatalogues.length
            ? "No catalogues available for this brand"
            : "Choose catalogue";
  const catalogueHelp =
    !scope.clientId || !scope.categoryId || !scope.brandId
      ? "Select Client, Product Category and Brand to see matching catalogues."
      : availableCatalogues.some(x=>x.demo)
        ? "Sample collection for preview."
        : "Choose a catalogue for the selected client, category and brand.";
  const can = (a: "view" | "edit" | "add") =>
    role === "Admin" || permitted(grants, kind, a);
  const detail = rows.find((x) => x.id === selected);
  // Complete legacy seeded records once the supplied catalogue is available.
  function completePreview(row:Partner):Partner {
    if(!snapshot)return row;
    const owner=partners.clients.find(x=>x.id===row.clientId || `${row.name} ${row.context || ""}`.toLowerCase().includes(x.name.toLowerCase())) || partners.clients[0];
    const base={clientId:row.clientId || owner?.id || "CLI-001", categoryId:row.categoryId || "laminates",brandId:row.brandId || "",catalogueId:row.catalogueId || "",productId:row.productId || ""};
    base.brandId ||= commercialChoices(snapshot,catalogues,base).brands[0]?.id || "bravia";
    const options=commercialChoices(snapshot,catalogues,base);
    base.catalogueId ||= options.catalogues[0]?.id || "";
    base.productId ||= options.products[0]?.id || "";
    return fillDemoFields(row,{...base,type:["Percentage","Amount","Percentage off","Fixed amount"].includes(row.type)?row.type:"Percentage",value:"10",validTill:"2027-12-31",clientName:owner?.name || "Sample Surface Co.",categoryName:options.categories.find(x=>x.id===base.categoryId)?.name || "Laminates",brandName:options.brands.find(x=>x.id===base.brandId)?.name || "Demo collection",catalogueName:options.catalogues.find(x=>x.id===base.catalogueId)?.name || "Demo surface collection",productName:options.products.find(x=>x.id===base.productId)?.name || "Demo surface sample",condition:"Demo offer: minimum 2 sheets; one offer per order.",terms:"Sample promotion valid until the stated end date."});
  }
  useEffect(()=>{
    if(snapshot && rows.some(row=>completePreview(row)!==row))setRows(current=>current.map(completePreview));
  },[snapshot,rows]);
  function edit(row: Partner | "new") {
    setEditing(row);
    setError("");
    const stored = row === "new" ? null : row;
    const clientId = stored?.clientId || partners.clients[0]?.id || "";
    const categoryId = stored?.categoryId || snapshot?.categories[0]?.id || "";
    const base = {clientId,categoryId,brandId:"",productId:"",catalogueId:""};
    const brandId = stored?.brandId || commercialChoices(snapshot,catalogues,base).brands[0]?.id || "";
    setScope({...base,brandId,productId:stored?.productId || "",catalogueId:stored?.catalogueId || ""});
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!can(editing === "new" ? "add" : "edit")) return;
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name") || "").trim(),
      type = String(f.get("type")),
      value = String(f.get("value")),
      date = String(f.get("date"));
    if (
      !name ||
      !scope.productId ||
      !scope.brandId ||
      !scope.clientId ||
      !scope.categoryId
    ) {
      setError("Complete the name and all Applies to selections.");
      return;
    }
    if (!choices.products.some(x=>x.id===scope.productId) || !choices.brands.some(x=>x.id===scope.brandId) || (scope.catalogueId && !availableCatalogues.some(x=>x.id===scope.catalogueId))) {
      setError("Choose the product and catalogue from the current client, category and brand.");
      return;
    }
    if (
      !Number.isFinite(Number(value)) ||
      Number(value) < 0 ||
      (type === "Percentage" && Number(value) > 100)
    ) {
      setError(
        "Enter a non-negative discount, with percentages between 0 and 100.",
      );
      return;
    }
    if (date < new Date().toISOString().slice(0, 10)) {
      setError("Choose a current or future expiry date.");
      return;
    }
    const row: Partner = {
      ...(editing !== "new" && editing ? editing : {}),
      id: editing !== "new" && editing ? editing.id : crypto.randomUUID(),
      name,
      status: "Active",
      ...scope,
      clientName: partners.clients.find(x=>x.id===scope.clientId)?.name || scope.clientId,
      categoryName: choices.categories.find(x=>x.id===scope.categoryId)?.name || scope.categoryId,
      brandName: choiceLabel(choices.brands.find(x=>x.id===scope.brandId)!),
      productName: choiceLabel(choices.products.find(x=>x.id===scope.productId)!),
      catalogueName: availableCatalogues.find(x=>x.id===scope.catalogueId) ? choiceLabel(availableCatalogues.find(x=>x.id===scope.catalogueId)!) : "Not provided",
      type,
      value,
      validTill: date,
      condition: String(f.get("condition") || ""),
    };
    setRows((current) =>
      current.some((x) => x.id === row.id)
        ? current.map((x) => (x.id === row.id ? row : x))
        : [row, ...current],
    );
    setSelected(row.id);
    setEditing(null);
    setMessage(name + " saved.");
  }
  return (
    <section className="shared-catalogue feedback-console">
      <header className="catalogue-heading">
        <div>
          <p className="eyebrow">Platform / Promotions</p>
          <ModuleTitle
            Icon={Icon}
            onBack={() => {
              if (editing) setEditing(null);
              else if (detail) setSelected("");
              else location.hash = "overview";
            }}
          >
            {kind === "offers" ? "Promo codes" : "Discounted range"}
          </ModuleTitle>
          <p>Manage product eligibility, discounts and expiry dates.</p>
        </div>
        {!editing && can("add") && (
          <button className="catalogue-button" onClick={() => edit("new")}>
            <Icon name="Plus" size={18} />
            Add {kind === "offers" ? "promo code" : "range"}
          </button>
        )}
      </header>
      {error && (
        <p className="catalogue-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="catalogue-notice" role="status">
          {message}
        </p>
      )}
      {editing ? (
        <form className="feedback-panel feedback-grid" onSubmit={submit}>
          <label>
            Offer name
            <input
              name="name"
              required
              defaultValue={editing === "new" ? "" : editing.name}
            />
          </label>
          <label>
            Discount type
            <SelectControl
              Icon={Icon}
              aria-label="Discount type"
              name="type"
              defaultValue={
                editing === "new"
                  ? "Percentage"
                  : editing.type === "Fixed amount"
                    ? "Amount"
                    : editing.type === "Percentage off"
                      ? "Percentage"
                      : editing.type
              }
            >
              <option>Percentage</option>
              <option>Amount</option>
            </SelectControl>
          </label>
          <label>
            Discount value
            <input
              name="value"
              type="number"
              min="0"
              step="any"
              required
              defaultValue={editing === "new" ? "" : editing.value}
            />
          </label>
          <label>
            Expiry Date
            <input
              name="date"
              type="date"
              required
              defaultValue={editing === "new" ? "" : editing.validTill}
            />
          </label>
          <EligibilityFields value={scope} onChange={setScope} Icon={Icon} uploads={catalogues} catalogueField={
<label>
            Catalogue
            <SelectControl
              Icon={Icon}
              name="catalogueId"
              aria-label="Catalogue"
              aria-describedby="promotion-catalogue-help"
              value={scope.catalogueId}
              required={role === "Designer" || kind === "ranges"}
              onChange={(e) =>
                setScope({
                  ...scope,
                  catalogueId: e.target.value,
                  productId: "",
                })
              }
            >
              <option value="">{cataloguePrompt}</option>
              {availableCatalogues.map((x) => (
                <option key={String(x.id)} value={String(x.id)}>
                  {choiceLabel(x)}
                </option>
              ))}
            </SelectControl>
            <small id="promotion-catalogue-help">{catalogueHelp}</small>
          </label>}/>
          <label>
            Eligibility conditions
            <textarea
              name="condition"
              defaultValue={editing === "new" ? "" : editing.condition}
            />
          </label>
          <div className="full feedback-actions">
            <button className="catalogue-button">Save changes</button>
            <button type="button" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </form>
      ) : detail ? (
        <article className="feedback-panel">
          <h2>{detail.name}</h2>
          <dl className="feedback-facts">
            {[
              ["Client", detail.clientName || partners.clients.find(x=>x.id===detail.clientId)?.name || detail.clientId],
              [
                "Product Category",
                detail.categoryName || snapshot?.categories.find((x) => x.id === detail.categoryId)?.name || detail.categoryId,
              ],
              [
                "Brand",
                detail.brandName || snapshot?.brands.find((x) => x.id === detail.brandId)?.name ||
                  detail.brand,
              ],
              [
                "Product",
                detail.productName || snapshot?.products.find((x) => x.id === detail.productId)?.name || detail.productId,
              ],
              [
                "Catalogue",
                detail.catalogueName || catalogues.find((x) => x.id === detail.catalogueId)?.name ||
                  String(
                    snapshot?.catalogues.find(
                      (x) => x.id === detail.catalogueId,
                    )?.name || "Not provided",
                  ),
              ],
              [
                "Discount",
                detail.value
                  ? detail.type === "Amount"
                    ? "₹" + detail.value
                    : detail.value + "%"
                  : "Not provided",
              ],
              ["Expiry Date", detail.validTill],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value || "Not provided"}</dd>
              </div>
            ))}
          </dl>
          {can("edit") && (
            <div className="feedback-actions">
              <button onClick={() => edit(detail)}>Edit details</button>
              <button onClick={() => setConfirm(true)}>
                Remove {kind === "offers" ? "promo code" : "range"}
              </button>
            </div>
          )}
          {confirm && (
            <div className="feedback-confirm">
              <p>Remove {detail.name}?</p>
              <button
                onClick={() => {
                  setRows((current) =>
                    current.filter((x) => x.id !== detail.id),
                  );
                  setSelected("");
                  setConfirm(false);
                }}
              >
                Confirm removal
              </button>
              <button onClick={() => setConfirm(false)}>Cancel</button>
            </div>
          )}
        </article>
      ) : (
        <div className="feedback-records">
          {rows.map((row) => (
            <button
              key={row.id}
              onClick={() => {
                setSelected(row.id);
                setConfirm(false);
              }}
            >
              <span>
                <strong>{row.name}</strong>
                <small>
                  {row.status} · {row.validTill || "No expiry provided"}
                </small>
              </span>
              <Icon name="ChevronRight" size={18} />
            </button>
          ))}
          {!rows.length && (
            <p>
              No {kind === "offers" ? "promo codes" : "discounted ranges"} yet.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
