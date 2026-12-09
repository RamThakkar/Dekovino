import type { ComponentType, ChangeEvent } from "react";
import { FileUpload } from "./FileUpload";
import { SelectControl } from "./SelectControl";
import "./record-toolbar.css";
type IconType = ComponentType<{ name: string; size?: number }>;
export function RecordToolbar({
  label,
  query,
  onQuery,
  status,
  onStatus,
  statuses,
  Icon,
  onImport,
  onExport,
  help,
  onSearchNow,
}: {
  label: string;
  query: string;
  onQuery: (value: string) => void;
  status: string;
  onStatus: (value: string) => void;
  statuses: string[];
  Icon: IconType;
  onImport?: (file: File) => void;
  onExport: () => void;
  help: string;
  /** Enter in the search box: search now instead of waiting for typing to pause. */
  onSearchNow?: () => void;
}) {
  function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) onImport?.(file);
    event.target.value = "";
  }
  return (
    <section className="record-toolbar" aria-label={`${label} controls`}>
      <div className="record-toolbar-main">
        <label className="record-toolbar-search">
          Search {label}
          <span className="record-search-control">
            <Icon name="Search" size={18} />
            <input
              type="search"
              value={query}
              maxLength={256}
              autoComplete="off"
              onChange={(e) => onQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && onSearchNow) {
                  e.preventDefault();
                  onSearchNow();
                }
              }}
              placeholder="Name, ID or brand"
            />
          </span>
        </label>
        <label>
          Status
          <SelectControl
            Icon={Icon}
            aria-label="Status"
            value={status}
            onChange={(e) => onStatus(e.target.value)}
          >
            <option value="all">All statuses</option>
            {statuses.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </SelectControl>
        </label>
        <div
          className="record-toolbar-actions"
          role="group"
          aria-label="CSV actions"
        >
          {onImport && (
            <FileUpload
              Icon={Icon}
              compact
              aria-label={`Import ${label} CSV`}
              accept=".csv,text/csv"
              placeholder="Import CSV"
              onChange={upload}
            />
          )}
          <button type="button" onClick={onExport}>
            <Icon name="Download" size={18} />
            Export CSV
          </button>
          {onImport && (
            <details className="record-import-help">
              <summary aria-label="CSV format" title="CSV format">
                <Icon name="Info" size={20} />
              </summary>
              <p>{help} Up to 50 rows per import.</p>
            </details>
          )}
        </div>
      </div>
    </section>
  );
}
