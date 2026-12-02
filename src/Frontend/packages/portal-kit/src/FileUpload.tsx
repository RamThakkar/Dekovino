import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type InputHTMLAttributes,
} from "react";
import "./file-upload.css";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  Icon: ComponentType<{ name: string; size?: number }>;
  selectedName?: string;
  placeholder?: string;
  helper?: string;
  compact?: boolean;
};

/** Shared version of the existing Admin attachment / filename / Browse control. */
export function FileUpload({
  Icon,
  selectedName,
  placeholder = "Attach a file",
  helper,
  onChange,
  compact = false,
  ...props
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [filename, setFilename] = useState("");
  useEffect(() => {
    const form = input.current?.form;
    const reset = () => setFilename("");
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);
  return (
    <span className={`upload-control${compact ? " upload-control-compact" : ""}`}>
      <Icon name={compact ? "Upload" : "Paperclip"} size={18} />
      <span className="upload-copy">
        <strong>{filename || selectedName || placeholder}</strong>
        {helper && <small>{helper}</small>}
      </span>
      {!compact && <span className="upload-browse">Browse</span>}
      <input
        {...props}
        ref={input}
        type="file"
        className="upload-control-input"
        onChange={(event) => {
          setFilename(compact ? "" : event.target.files?.[0]?.name || "");
          onChange?.(event);
        }}
      />
    </span>
  );
}
