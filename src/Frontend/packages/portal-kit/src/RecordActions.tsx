import {
  useEffect,
  useLayoutEffect,
  useId,
  useRef,
  useState,
  type ComponentType,
} from "react";
import { createPortal } from "react-dom";
import "./record-actions.css";
type Action = {
  label: string;
  icon: string;
  onSelect: () => void;
  danger?: boolean;
};
type Group = { label: string; items: Action[] };
export function RecordActions({
  primary,
  groups,
  Icon,
}: {
  primary: Action;
  groups: Group[];
  Icon: ComponentType<{ name: string; size?: number }>;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const trigger = useRef<HTMLButtonElement>(null),
    root = useRef<HTMLDivElement>(null),
    menu = useRef<HTMLDivElement>(null);
  const initialFocus = useRef<"first" | "last">("first");
  const id = useId();
  function close(focus = false) {
    setOpen(false);
    if (focus) trigger.current?.focus();
  }
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      if (!trigger.current || !menu.current) return;
      const r = trigger.current.getBoundingClientRect(),
        m = menu.current.getBoundingClientRect();
      const below = innerHeight - r.bottom - 16;
      const above = r.top - 16;
      const top =
        m.height > below && above > below
          ? Math.max(16, r.top - m.height - 8)
          : Math.min(r.bottom + 8, Math.max(16, innerHeight - m.height - 16));
      setPosition({
        left: Math.max(
          16,
          Math.min(r.right - m.width, innerWidth - m.width - 16),
        ),
        top,
      });
    };
    place();
    addEventListener("resize", place);
    addEventListener("scroll", place, true);
    return () => {
      removeEventListener("resize", place);
      removeEventListener("scroll", place, true);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const items =
      menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]');
    (initialFocus.current === "last"
      ? items?.[items.length - 1]
      : items?.[0]
    )?.focus();
    const outside = (e: PointerEvent) => {
      if (
        e.target instanceof Node &&
        !root.current?.contains(e.target) &&
        !menu.current?.contains(e.target)
      )
        close();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close(true);
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div ref={root} className="record-actions feedback-actions">
      <button
        type="button"
        className="catalogue-button"
        onClick={() => {
          close();
          primary.onSelect();
        }}
      >
        <Icon name={primary.icon} size={18} />
        {primary.label}
      </button>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => {
          initialFocus.current = "first";
          setOpen(!open);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            initialFocus.current = e.key === "ArrowUp" ? "last" : "first";
            setOpen(true);
          }
        }}
      >
        More actions
        <Icon name="ChevronDown" size={18} />
      </button>
      {open &&
        createPortal(
          <div
            id={id}
            ref={menu}
            role="menu"
            aria-label="More actions"
            className="record-actions-menu"
            style={position}
            onKeyDown={(e) => {
              const items = [
                  ...menu.current!.querySelectorAll<HTMLButtonElement>(
                    '[role="menuitem"]',
                  ),
                ],
                index = items.indexOf(
                  document.activeElement as HTMLButtonElement,
                );
              if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
                e.preventDefault();
                const next =
                  e.key === "Home"
                    ? 0
                    : e.key === "End"
                      ? items.length - 1
                      : (index +
                          (e.key === "ArrowDown" ? 1 : -1) +
                          items.length) %
                        items.length;
                items[next]?.focus();
              }
              if (e.key === "Tab") close(true);
            }}
          >
            {groups
              .filter((g) => g.items.length)
              .map((group, index) => (
                <div
                  key={group.label}
                  role="group"
                  aria-labelledby={`${id}-${index}`}
                  className="record-action-group"
                >
                  <p id={`${id}-${index}`}>{group.label}</p>
                  {group.items.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      role="menuitem"
                      data-danger={item.danger || undefined}
                      onClick={() => {
                        close(true);
                        item.onSelect();
                      }}
                    >
                      <Icon name={item.icon} size={18} />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
