import { useState, type InputHTMLAttributes, type ComponentType } from "react";
import "./feedback.css";
export function PasswordInput({
  Icon,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  Icon: ComponentType<{ name: string; size?: number }>;
}) {
  const [shown, setShown] = useState(false);
  return (
    <span className="feedback-password">
      <input {...props} type={shown ? "text" : "password"} />
      <button
        type="button"
        aria-label={`${shown ? "Hide" : "Show"} ${props["aria-label"] || "password"}`}
        aria-pressed={shown}
        onClick={() => setShown(!shown)}
      >
        <Icon name={shown ? "EyeOff" : "Eye"} size={18} />
      </button>
    </span>
  );
}
