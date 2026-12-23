import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import "./checkbox-dropdown.css";

type Props = {
  Icon: ComponentType<{ name: string; size?: number }>;
  /** Shown while nothing is ticked, e.g. "Choose finishes". */
  placeholder: string;
  /** What the closed field shows once something is ticked, e.g. "Matt, Gloss". */
  summary?: string;
  /** The tick-box rows: <label><input type="checkbox" /> <span>Name</span></label>. Always rendered, so a form still submits them while the list is closed. */
  children: ReactNode;
  "aria-label"?: string;
  /** Close the list as soon as a row is chosen: for a single choice (radio rows). */
  closeOnChange?: boolean;
};

/**
 * A dropdown field that opens a floating list of tick boxes (or radio buttons for a single choice, with closeOnChange) (the approved design's "Choose finishes" / category picker).
 * Closes on Escape or a click outside.
 */
export function CheckboxDropdown({ Icon, placeholder, summary, children, "aria-label": ariaLabel, closeOnChange = false }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", escape); };
  }, [open]);
  return (
    <div className={`checkbox-dropdown${open ? " open" : ""}`} ref={root}>
      <button type="button" className="checkbox-dropdown-toggle" aria-expanded={open} aria-haspopup="true" aria-label={ariaLabel} onClick={() => setOpen(value => !value)}>
        <span className={summary ? undefined : "placeholder"}>{summary || placeholder}</span>
        <Icon name="ChevronDown" size={18} />
      </button>
      <div className="checkbox-dropdown-panel" hidden={!open} onChange={closeOnChange ? () => setOpen(false) : undefined}>{children}</div>
    </div>
  );
}
