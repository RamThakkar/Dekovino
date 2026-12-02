import { useRef, type ComponentType } from "react";
import "./proof-viewer.css";
export function ProofViewer({
  src,
  name,
  Icon,
  demo = false,
  fileName = "dealer-id-proof.png",
}: {
  src: string;
  name: string;
  demo?: boolean;
  fileName?: string;
  Icon: ComponentType<{ name: string; size?: number }>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <section className="proof-section">
      <h3>Dealer ID proof image</h3>
      {src ? (
        <div className="proof-attachment">
          <img
            className="feedback-proof"
            src={src}
            alt={`ID proof for ${name}`}
          />
          <div className="proof-attachment-copy">
            <div className="proof-file-title">
              <Icon name="FileImage" size={20} />
              <strong>{fileName}</strong>
            </div>
            <p>
              {demo
                ? "Sample attachment · Not a valid ID document"
                : "Uploaded dealer identity proof"}
            </p>
            <div className="proof-attachment-actions">
              <button
                type="button"
                className="proof-enlarge"
                onClick={() => dialog.current?.showModal()}
              >
                <Icon name="Expand" size={18} />
                View / Enlarge
              </button>
              <a href={src} download={fileName} className="proof-download">
                <Icon name="Download" size={18} />
                Download
              </a>
            </div>
          </div>
          <dialog
            className="proof-dialog"
            ref={dialog}
            aria-label={`ID proof for ${name}`}
          >
            <button
              type="button"
              autoFocus
              aria-label="Close ID proof preview"
              onClick={() => dialog.current?.close()}
            >
              <Icon name="X" size={20} />
              Close
            </button>
            <h2>ID proof for {name}</h2>
            <img src={src} alt={`Enlarged ID proof for ${name}`} />
          </dialog>
        </div>
      ) : (
        <p>No ID proof image provided.</p>
      )}
    </section>
  );
}
