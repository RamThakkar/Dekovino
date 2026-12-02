import { RecordActions } from "./RecordActions";
import { demoBrandId } from "./demo-records";
import { RecordToolbar } from "./RecordToolbar";
import { isDemoProof } from "./demo-attachments";
import { FeedbackTable } from "./FeedbackTable";
import { ProofViewer } from "./ProofViewer";
import { useCatalogue } from "./CommercialConsole";
import { partnerBrands, dealerBrands } from "./partner-brands";
import { FileUpload } from "./FileUpload"
import { useEffect, useState, type ComponentType, type FormEvent } from "react";
import { ModuleTitle } from "./ModuleTitle";
import { PasswordInput } from "./PasswordInput";
import {
  usePartners,
  logRequest,
  permitted,
  useDesignerGrants,
  type Partner,
} from "./feedback-state";
import { saveImage, resolveAsset } from "./catalogue-store.js";
import "./catalogue-console.css";
import "./feedback.css";
type IconType = ComponentType<{ name: string; size?: number }>;
export function PartnerConsole({
  kind,
  Icon,
  role = "Admin",
  onboard = false,
}: {
  kind: "clients" | "dealers";
  Icon: IconType;
  role?: "Admin" | "Designer";
  onboard?: boolean;
}) {
  const [data, setData] = usePartners();
  const grants = useDesignerGrants();
  const catalogue = useCatalogue();
  const brandSummary = (record: Partner) => partnerBrands(record, data, catalogue).map(b => `${b.name} · Brand ID: ${b.id || "Not assigned"}`).join("; ") || "No brands assigned";
  const can = (
    action: "view" | "edit" | "add",
    module = kind === "clients" ? "clients" : "dealers",
  ) => role === "Admin" || permitted(grants, module, action);
  const [clientId, setClient] = useState(
    () => new URLSearchParams(location.hash.split("?")[1]).get("client") || "",
  );
  const [selected, setSelected] = useState(
    () => new URLSearchParams(location.hash.split("?")[1]).get("record") || "",
  );
  const [editing, setEditing] = useState<Partner | "new" | null>(
    onboard ? "new" : null,
  );
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [action, setAction] = useState("");
  const [proof, setProof] = useState("");
  const client = data.clients.find((x) => x.id === clientId);
  const allRows =
    kind === "dealers"
      ? data.dealers.filter(
          (x) => x.clientId === clientId || x.client === client?.name,
        )
      : data.clients;
  const rows = allRows.filter(
    (x) =>
      (x.name + " " + x.id + " " + (kind === "clients" ? brandSummary(x) : dealerBrands(x, catalogue)) + " " + (x.code || "")).toLowerCase().includes(query.trim().toLowerCase()) &&
      (status === "all" || x.status === status),
  );
  const detail = allRows.find((x) => x.id === selected);
  useEffect(() => {
    const sync = () => {
      const p = new URLSearchParams(location.hash.split("?")[1]);
      setClient(p.get("client") || "");
      setSelected(p.get("record") || "");
      setEditing(onboard ? "new" : null);
      setAction("");
      setQuery("");
      setStatus("all");
    };
    addEventListener("hashchange", sync);
    addEventListener("popstate", sync);
    return () => {
      removeEventListener("hashchange", sync);
      removeEventListener("popstate", sync);
    };
  }, [onboard]);
  useEffect(() => {
    let active = true;
    setProof("");
    if (detail?.idProof)
      resolveAsset(detail.idProof).then((url) => {
        if (active) setProof(url);
      });
    return () => {
      active = false;
    };
  }, [detail?.idProof]);
  function navigate(nextClient = "", nextRecord = "") {
    const p = new URLSearchParams();
    if (nextClient) p.set("client", nextClient);
    if (nextRecord) p.set("record", nextRecord);
    history.pushState(null, "", "#" + kind + (p.size ? "?" + p : ""));
    setClient(nextClient);
    setSelected(nextRecord);
    setEditing(null);
    setAction("");
    setQuery("");
    setStatus("all");
    setError("");
  }
  function back() {
    if (editing) {
      setEditing(null);
      if (onboard) location.hash = "clients";
    } else if (detail) navigate(clientId);
    else if (client) navigate();
    else location.hash = "overview";
  }
  function save(row: Partner) {
    setData((current) => ({
      ...current,
      [kind]: current[kind].some((x) => x.id === row.id)
        ? current[kind].map((x) => (x.id === row.id ? row : x))
        : [row, ...current[kind]],
    }));
    setEditing(null);
    setSelected(row.id);
    setMessage(row.name + " saved in this browser.");
    if (onboard) location.hash = "clients?record=" + row.id;
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (
      !can(
        editing === "new" ? "add" : "edit",
        onboard ? "onboard-clients" : kind,
      )
    )
      return;
    setError("");
    const form = new FormData(e.currentTarget);
    const previous = editing && editing !== "new" ? editing : null;
    const row: Partner = {
      ...previous,
      id:
        previous?.id ||
        (kind === "clients" ? "CLI-" : "DLR-") +
          crypto.randomUUID().slice(0, 8),
      name: String(form.get("name") || "").trim(),
      status: previous?.status || "Active",
    };
    for (const field of kind === "clients"
      ? [
          "email",
          "gst",
          "enquiryMobile",
          "salesMobile",
          "onboarded",
          "validTill",
        ]
      : [
          "brand",
          "mobile",
          "email",
          "code",
          "address",
          "gst",
          "pincodes",
          "onboarded",
          "validTill",
        ])
      row[field] = String(form.get(field) || "").trim();
    if (!row.name) {
      setError("Enter a name.");
      return;
    }
    if (kind === "clients") {
      row.context = previous?.context || "Client record";
      const password = String(form.get("password") || "");
      if (!previous && (password.length < 8 || password !== form.get("confirm"))) {
        setError("Enter matching passwords of at least 8 characters.");
        return;
      }
      if (!previous) row.passwordUpdated = new Date().toISOString();
      if (!row.email) {
        setError("Enter a login email.");
        return;
      }
    } else {
      if (!client) {
        setError("Choose a client before adding a dealer.");
        return;
      }
      row.clientId = client.id;
      row.client = client.name;
      if (!previous || previous.brand !== row.brand || !row.brandId) row.brandId = catalogue?.brands.find(x=>x.name.toLowerCase()===row.brand.toLowerCase())?.id || demoBrandId(row.brand);
      if (!row.brand || !row.mobile || !row.pincodes) {
        setError(
          "Complete brand(s), login mobile number and service pincodes.",
        );
        return;
      }
    }
    const unique = kind === "clients" ? "email" : "mobile";
    if (
      data[kind].some(
        (x) =>
          x.id !== row.id &&
          x[unique]?.toLowerCase() === row[unique].toLowerCase(),
      )
    ) {
      setError("That " + unique + " is already in use.");
      return;
    }
    if (row.validTill && row.onboarded && row.validTill < row.onboarded) {
      setError("Access end date must follow onboarding date.");
      return;
    }
    try {
      const file = form.get("idProof");
      if (file instanceof File && file.size)
        row.idProof = await saveImage(file);
      save(row);
      if (kind === "clients" && !previous) {
        logRequest(`${row.id}: initial password setup simulated by ${role}.`);
        setMessage(row.name + " saved. Password setup simulated; the entered password was discarded.");
      }
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Saving failed. Please retry.",
      );
    }
  }
  function updateDetail(changes: Record<string, string>) {
    if (!can("edit")) return;
    if (detail) {
      save({ ...detail, ...changes });
      setAction("");
    }
  }
  async function importCSV(file: File) {
    if (!can("add", kind === "clients" ? "onboard-clients" : "dealers")) return;
    setError("");
    try {
      const text = await file.text();
      const { parseCSV } = await import("./csv");
      const [headers, ...items] = parseCSV(text);
      if (!headers?.includes("name") || !items.length || items.length > 50)
        throw new Error("Include name and 1–50 data rows.");
      const created: Partner[] = items.map((cells, index) => {
        const row: Partner = {
          id:
            (kind === "clients" ? "CLI-" : "DLR-") +
            crypto.randomUUID().slice(0, 8),
          name: "",
          status: "Active",
          clientId,
          client: client?.name || "",
        };
        headers.forEach((h, i) => {
          if (
            (kind === "clients"
              ? [
                  "name",
                  "email",
                  "gst",
                  "enquiryMobile",
                  "salesMobile",
                  "onboarded",
                  "validTill",
                ]
              : [
                  "name",
                  "brand",
                  "mobile",
                  "email",
                  "code",
                  "address",
                  "gst",
                  "pincodes",
                  "onboarded",
                  "validTill",
                ]
            ).includes(h)
          )
            row[h] = cells[i]?.trim() || "";
        });
        if (
          !row.name ||
          (kind === "clients"
            ? !row.email
            : !row.brand || !row.mobile || !row.pincodes)
        )
          throw new Error(
            `Row ${index + 2}: ${kind === "clients" ? "name and email" : "name, brand, mobile and pincodes"} are required.`,
          );
        if (kind === "clients" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email))
          throw new Error(`Row ${index + 2}: enter a valid email.`);
        if (row.validTill && row.onboarded && row.validTill < row.onboarded)
          throw new Error(`Row ${index + 2}: invalid access dates.`);
        return row;
      });
      const ids = [...data[kind], ...created]
        .map((x) => (kind === "clients" ? x.email?.toLowerCase() : x.mobile))
        .filter(Boolean);
      if (new Set(ids).size !== ids.length)
        throw new Error("Dealer mobile numbers must be unique.");
      setData((current) => ({
        ...current,
        [kind]: [...current[kind], ...created],
      }));
      setMessage(`Imported ${created.length} ${kind}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Import failed.");
    }
  }
  async function exportCSV() {
    const { downloadCSV } = await import("./csv");
    downloadCSV(
      kind + ".csv",
      allRows,
      kind === "clients"
        ? [
            "name",
            "email",
            "gst",
            "enquiryMobile",
            "salesMobile",
            "onboarded",
            "validTill",
          ]
        : [
            "name",
            "brand",
            "mobile",
            "email",
            "code",
            "address",
            "gst",
            "pincodes",
            "onboarded",
            "validTill",
          ],
    );
  }
  const fields =
    kind === "clients"
      ? [
          ["name", "Company name", "text"],
          ["email", "Login email", "email"],
          ["gst", "GST number", "text"],
          ["enquiryMobile", "Enquiry contact number", "tel"],
          ["salesMobile", "Sales contact number", "tel"],
          ["onboarded", "Onboard Date", "date"],
          ["validTill", "Access end date", "date"],
        ]
      : [
          ["name", "Dealer name", "text"],
          ["brand", "Brand(s)", "text"],
          ["mobile", "Login mobile number", "tel"],
          ["email", "Email", "email"],
          ["code", "Dealer code", "text"],
          ["address", "Shop address", "text"],
          ["gst", "GST number", "text"],
          ["pincodes", "Service pincodes", "text"],
          ["onboarded", "Onboard Date", "date"],
          ["validTill", "Access end date", "date"],
        ];
  const canAdd = can("add", kind === "clients" ? "onboard-clients" : "dealers");
  if (!can("view", onboard ? "onboard-clients" : kind))
    return (
      <section className="shared-catalogue feedback-console">
        <h1>Access restricted</h1>
        <p>This module is not granted to this Designer.</p>
      </section>
    );
  return (
    <section className="shared-catalogue feedback-console">
      <header className="catalogue-heading">
        <div>
          <p className="eyebrow">
            {role} /{" "}
            {kind === "clients" ? "Client management" : "Dealer management"}
          </p>
          <ModuleTitle
            Icon={Icon}
            onBack={back}
            label={
              detail
                ? "Back to list"
                : client
                  ? "Back to clients"
                  : "Back to dashboard"
            }
          >
            {onboard
              ? "Onboard clients"
              : kind === "clients"
                ? "Manage clients"
                : client
                  ? client.name + " dealers"
                  : "Clients"}
          </ModuleTitle>
          <p>
            {kind === "dealers"
              ? client
                ? `No. of Dealers: ${allRows.length}`
                : "Choose a client to manage their dealers."
              : "Manage company details, access and activation."}
          </p>
        </div>
        {!editing && (kind === "clients" || client) && canAdd && (
          <button
            className="catalogue-button"
            onClick={() => {
              setEditing("new");
              setAction("");
            }}
          >
            <Icon name="Plus" size={18} />
            {kind === "clients" ? "Onboard client" : "Add dealer"}
          </button>
        )}
      </header>
      {message && (
        <p role="status" className="catalogue-notice">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="catalogue-error">
          {error}
        </p>
      )}
      {editing &&
      can(
        editing === "new" ? "add" : "edit",
        kind === "clients" && editing === "new" ? "onboard-clients" : kind,
      ) ? (
        <form
          className="feedback-panel feedback-grid"
          key={editing === "new" ? "new" : editing.id}
          onSubmit={submit}
        >
          <div className="full">
            <label>
              Import {kind === "clients" ? "Clients" : "Dealers"} CSV
              <FileUpload Icon={Icon}
                accept=".csv,text/csv"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void importCSV(f);
                  e.target.value = "";
                }}
              />
            </label>
            <small>
              {kind === "clients"
                ? "Include name and email columns. Brand is not required."
                : "Include name, brand, mobile and pincodes."}
            </small>
          </div>
          <h2 className="full">
            {editing === "new" ? "Add" : "Edit"}{" "}
            {kind === "clients" ? "client" : "dealer"}
          </h2>
          {kind === "dealers" && (
            <label className="full">
              Client
              <input value={client?.name || ""} readOnly />
            </label>
          )}
          {fields.map(([name, label, type]) => (
            <label key={name}>
              {label}
              <input
                name={name}
                type={type}
                defaultValue={editing === "new" ? "" : editing[name] || ""}
                required={[
                  "name",
                  ...(kind === "clients"
                    ? ["email"]
                    : ["brand", "mobile", "pincodes"]),
                ].includes(name)}
              />
            </label>
          ))}
          {kind === "clients" && editing === "new" && <fieldset className="full feedback-grid feedback-password-setup"><legend>Initial password</legend><p className="full">Demo account: password setup is simulated. Entered passwords are discarded.</p><label>Password<PasswordInput Icon={Icon} name="password" minLength={8} required autoComplete="new-password"/></label><label>Confirm password<PasswordInput Icon={Icon} name="confirm" minLength={8} required autoComplete="new-password"/></label></fieldset>}
          {kind === "clients" && role === "Designer" && (
            <label>
              Context
              <input
                name="context"
                readOnly
                value={
                  editing === "new"
                    ? "Client record"
                    : editing.context || editing.name
                }
              />
            </label>
          )}
          {kind === "dealers" && (
            <label>
              Dealer ID proof image
              <FileUpload Icon={Icon} placeholder="Attach ID proof image" helper="JPG, PNG or WebP · maximum 12 MB"
                aria-label="Dealer ID proof image"
                name="idProof"
                accept="image/jpeg,image/png,image/webp"
              />
              <small>
                JPG, PNG or WebP · maximum 12 MB. Saved in this browser.
              </small>
            </label>
          )}
          <div className="full feedback-actions">
            <button type="submit" className="catalogue-button">
              <Icon name="Save" size={18} />
              Save {kind === "clients" ? "client" : "dealer"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                if (onboard) location.hash = "clients";
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : kind === "dealers" && !client ? (
        <><label className="partner-directory-search">Search clients<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Client name, Client ID, brand name or Brand ID"/></label><div className="catalogue-directory" aria-label="Choose client">
          {data.clients.filter(x => `${x.name} ${x.id} ${brandSummary(x)}`.toLowerCase().includes(query.trim().toLowerCase())).map((x) => (
            <button key={x.id} onClick={() => navigate(x.id)}>
              <Icon name="Building2" size={24} />
              <span>
                <strong>{x.name}</strong>
                <small>{(() => { const ids = [...new Set(partnerBrands(x, data, catalogue).map(brand => brand.id).filter(id => id && id !== "unassigned"))]; return `${ids.length > 1 ? "Brand IDs" : "Brand ID"}: ${ids.length ? ids.join(", ") : "Not assigned"}`; })()}</small>
              </span>
              <Icon name="ChevronRight" size={18} />
            </button>
          ))}
        </div>{!data.clients.some(x => `${x.name} ${x.id} ${brandSummary(x)}`.toLowerCase().includes(query.trim().toLowerCase())) && <p>No matching clients.</p>}</>
      ) : detail ? (
        <article className="feedback-panel">
          <h2>{detail.name}</h2>
          <dl className="feedback-facts">
            {[
              [kind === "dealers" ? "Dealer ID" : "Client ID", detail.id],
              ...fields.flatMap(([key, label]) => [
                [label, key === "brand" ? dealerBrands(detail, catalogue) : detail[key] || "Not provided"],
                ...(kind === "clients" && role === "Admin" && key === "email" ? [["Password (demo)", "Client@123"]] : []),
              ]),
              ["Status", detail.status],
              ...(kind === "clients"
                ? [["Context", detail.context || detail.name], ["Brand(s)", brandSummary(detail)], ["No. of Dealers", String(data.dealers.filter(x => x.clientId === detail.id || x.client === detail.name).length)]]
                : []),
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{label === "Password (demo)" ? <code className="client-demo-password">{value}</code> : value}</dd>
              </div>
            ))}
          </dl>
          {kind === "dealers" && <ProofViewer src={proof} name={detail.name} Icon={Icon} demo={isDemoProof(detail.idProof)} fileName={`${detail.id}-id-proof${isDemoProof(detail.idProof) ? "-sample.png" : ".jpg"}`}/>}
          {can("edit") && <RecordActions key={detail.id} Icon={Icon} primary={{label:"Edit details",icon:"Pencil",onSelect:()=>setEditing(detail)}} groups={[
            {label:"Access",items:[
              {label:"Renew Activation",icon:"CalendarClock",onSelect:()=>setAction("renew")},
              {label:detail.status === "Revoked" ? "Restore access" : "Revoke access",icon:detail.status === "Revoked" ? "ShieldCheck" : "ShieldOff",onSelect:()=>updateDetail({status:detail.status === "Revoked" ? "Active" : "Revoked"})},
            ]},
            {label:"Credentials",items:[
              ...(kind === "clients" ? [{label:"Set/reset password",icon:"KeyRound",onSelect:()=>setAction("password")}] : []),
              {label:"Log password reset request",icon:"KeyRound",onSelect:()=>{logRequest(`${detail.id}: password reset requested for ${detail.name}.`);setMessage("Password reset request logged.")}},
              ...(kind === "clients" ? [{label:"Log login email request",icon:"Mail",onSelect:()=>{logRequest(`${detail.id}: login email requested for ${detail.name}.`);setMessage("Login email request logged.")}}] : []),
            ]},
            {label:"Record",items:[{label:"Remove record",icon:"Trash2",danger:true,onSelect:()=>setAction("remove")}]},
          ]}/>}
          {can("edit") && action === "remove" && (
            <div
              className="feedback-confirm"
              role="group"
              aria-label="Confirm removal"
            >
              <p>
                Remove {detail.name}?{" "}
                {kind === "clients"
                  ? "Clients with dealers must have those dealers removed or reassigned first."
                  : ""}
              </p>
              <button
                onClick={() => {
                  if (
                    kind === "clients" &&
                    data.dealers.some(
                      (x) =>
                        x.clientId === detail.id || x.client === detail.name,
                    )
                  ) {
                    setError(
                      "Remove or reassign this client’s dealers before removing the client.",
                    );
                    return;
                  }
                  setData((current) => ({
                    ...current,
                    [kind]: current[kind].filter((x) => x.id !== detail.id),
                  }));
                  navigate(clientId);
                  setMessage("Record removed.");
                }}
              >
                Confirm removal
              </button>
              <button onClick={() => setAction("")}>Cancel</button>
            </div>
          )}
          {can("edit") && action === "renew" && (
            <form
              className="feedback-confirm feedback-grid"
              onSubmit={(e) => {
                e.preventDefault();
                const date = String(new FormData(e.currentTarget).get("date"));
                if (
                  date <= new Date().toISOString().slice(0, 10) ||
                  date <= (detail.validTill || "")
                ) {
                  setError(
                    "Choose a future date later than the current access end date.",
                  );
                  return;
                }
                updateDetail({ validTill: date, status: "Active" });
              }}
            >
              <label>
                New access end date
                <input
                  name="date"
                  type="date"
                  required
                  min={new Date().toISOString().slice(0, 10)}
                />
              </label>
              <div className="feedback-actions">
                <button className="catalogue-button">Renew Activation</button>
                <button type="button" onClick={() => setAction("")}>
                  Cancel
                </button>
              </div>
            </form>
          )}
          {can("edit") && action === "password" && (
            <form
              className="feedback-confirm feedback-grid"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                if (f.get("password") !== f.get("confirm")) {
                  setError("Passwords do not match.");
                  return;
                }
                logRequest(
                  `${detail.id}: password setup simulated by ${role}.`,
                );
                updateDetail({ passwordUpdated: new Date().toISOString() });
                setMessage(
                  "Password setup simulated. The entered password was discarded.",
                );
              }}
            >
              <p className="full">Demo account: password changes are simulated. Entered passwords are discarded.</p>
              <label>
                New password
                <PasswordInput
                  Icon={Icon}
                  name="password"
                  minLength={8}
                  required
                  autoComplete="new-password"
                />
              </label>
              <label>
                Confirm password
                <PasswordInput
                  Icon={Icon}
                  name="confirm"
                  minLength={8}
                  required
                  autoComplete="new-password"
                />
              </label>
              <div className="full feedback-actions">
                <button className="catalogue-button">Save password</button>
                <button type="button" onClick={() => setAction("")}>
                  Cancel
                </button>
              </div>
            </form>
          )}
        </article>
      ) : (
        <>
          <RecordToolbar label={kind} Icon={Icon} query={query} onQuery={setQuery} status={status} onStatus={setStatus} statuses={[...new Set(allRows.map(x=>x.status))]} onImport={canAdd ? file=>void importCSV(file) : undefined} onExport={()=>void exportCSV()} help={kind === "clients" ? "Required columns: name, email. Optional: gst, enquiryMobile, salesMobile, onboarded, validTill." : "Required columns: name, brand, mobile, pincodes. Optional: email, code, address, gst, onboarded, validTill."}/>
          <FeedbackTable rows={rows} Icon={Icon} label={kind === "dealers" ? "Dealers" : "Clients"} onOpen={x => navigate(clientId, x.id)} columns={kind === "dealers" ? [
            {key:"name",label:"Dealer name",value:x=>x.name,render:x=><strong className="table-record-name">{x.name}</strong>},
            {key:"id",label:"Dealer ID",value:x=>x.id},
            {key:"status",label:"Activation Status",value:x=>x.status,render:x=><span className="table-status" data-status={x.status}>{x.status}</span>},
            {key:"validTill",label:"Access end date",value:x=>x.validTill || ""},
            {key:"brand",label:"Brand(s)",value:x=>dealerBrands(x,catalogue),render:x=><div className="table-brand-list">{(x.brand || "Not provided").split(",").map(name=><span key={name}>{name.trim()}<small>Brand ID: {dealerBrands({...x,brand:name.trim()},catalogue).split("Brand ID: ")[1] || "Not assigned"}</small></span>)}</div>},
            {key:"onboarded",label:"Onboard Date",value:x=>x.onboarded || ""},
          ] : [
            {key:"name",label:"Client name",value:x=>x.name},
            {key:"id",label:"Client ID",value:x=>x.id},
            {key:"brands",label:"Brand(s)",value:x=>brandSummary(x)},
            {key:"status",label:"Status",value:x=>x.status,render:x=><span className="table-status" data-status={x.status}>{x.status}</span>},
            {key:"count",label:"No. of Dealers",value:x=>String(data.dealers.filter(d=>d.clientId===x.id || d.client===x.name).length)},
          ]}/>
        </>
      )}
    </section>
  );
}
