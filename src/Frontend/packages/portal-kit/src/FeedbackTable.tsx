import { useState, type ComponentType, type ReactNode } from "react";
import "./feedback-table.css";
export type FeedbackColumn<T> = {
  key: string;
  label: string;
  value: (row: T) => string;
  render?: (row: T) => ReactNode;
};
export function FeedbackTable<T extends { id: string }>({
  rows,
  columns,
  Icon,
  onOpen,
  label,
  initialSort,
  initialDirection = "asc",
  totalCount,
}: {
  rows: T[];
  columns: FeedbackColumn<T>[];
  Icon: ComponentType<{ name: string; size?: number }>;
  onOpen: (row: T) => void;
  label: string;
  initialSort?: string;
  initialDirection?: "asc" | "desc";
  /** All matching rows on the server, when `rows` is one page of them. */
  totalCount?: number;
}) {
  const count = totalCount ?? rows.length;
  const [sort, setSort] = useState(initialSort || columns[0].key);
  const [direction, setDirection] = useState(initialDirection);
  const column = columns.find((x) => x.key === sort) || columns[0];
  const sorted = [...rows].sort((a, b) => {
    const left = column.value(a),
      right = column.value(b);
    if (!left || !right)
      return left ? -1 : right ? 1 : a.id.localeCompare(b.id);
    return (
      (direction === "asc" ? 1 : -1) *
        left.localeCompare(right, undefined, {
          numeric: true,
          sensitivity: "base",
        }) || a.id.localeCompare(b.id)
    );
  });
  return (
    <div
      className="feedback-table-wrap"
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      <div className="feedback-table-heading">
        <h2>{label}</h2>
        <span>
          {count.toLocaleString("en-IN")} {count === 1 ? "record" : "records"}
        </span>
      </div>
      <table className="feedback-table">
        <colgroup>
          {columns.map((c) => (
            <col key={c.key} data-column={c.key} />
          ))}
          <col data-column="details" />
        </colgroup>
        <caption className="sr-only">
          {label}. Select a column heading to sort.
        </caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                scope="col"
                key={c.key}
                data-column={c.key}
                aria-sort={
                  sort === c.key
                    ? direction === "asc"
                      ? "ascending"
                      : "descending"
                    : "none"
                }
              >
                <button
                  type="button"
                  onClick={() => {
                    setSort(c.key);
                    setDirection(
                      sort === c.key && direction === "asc" ? "desc" : "asc",
                    );
                  }}
                >
                  {c.label}
                  <Icon
                    name={
                      sort === c.key
                        ? direction === "asc"
                          ? "ArrowUp"
                          : "ArrowDown"
                        : "ArrowUpDown"
                    }
                    size={16}
                  />
                </button>
              </th>
            ))}
            <th scope="col">Details</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={row.id}>
              {columns.map((c) => (
                <td key={c.key} data-column={c.key}>
                  {c.render
                    ? c.render(row)
                    : c.value(row) || (
                        <span className="table-missing">Not provided</span>
                      )}
                </td>
              ))}
              <td data-column="details">
                <button
                  type="button"
                  className="feedback-table-open"
                  aria-label={`View details for ${columns[0].value(row)}`}
                  onClick={() => onOpen(row)}
                >
                  See more
                  <Icon name="ChevronRight" size={18} />
                </button>
              </td>
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td colSpan={columns.length + 1} className="feedback-table-empty">
                <Icon name="SearchX" size={24} />
                <strong>No matching records</strong>
                <span>Try another search or status.</span>
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <p className="feedback-table-scroll-note">
        <Icon name="MoveHorizontal" size={16} />
        Scroll horizontally to view all columns.
      </p>
    </div>
  );
}
