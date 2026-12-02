import type { ComponentType, SelectHTMLAttributes } from "react";
import "./select-control.css";

type Props = SelectHTMLAttributes<HTMLSelectElement> & {
  Icon: ComponentType<{ name: string; size?: number }>;
};

/** Keep the native keyboard/menu behavior with a consistently spaced Lucide arrow. */
export function SelectControl({ Icon, ...props }: Props) {
  return (
    <span className="catalogue-select-control">
      <select {...props} />
      <Icon name="ChevronDown" size={18} />
    </span>
  );
}
