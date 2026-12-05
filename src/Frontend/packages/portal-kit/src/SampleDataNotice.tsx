import type { ComponentType } from "react"
import "./sample-data-notice.css"

/**
 * Marks a screen that still runs on browser-local sample data: nothing on it is read from
 * or saved to the server. Remove it from a screen when the screen is wired to the API.
 */
export function SampleDataNotice({ Icon }: { Icon: ComponentType<{ name: string; size?: number }> }) {
  return <p className="sample-data-notice" role="note"><Icon name="FlaskConical" size={17} /><span><strong>Sample data.</strong> This screen is not connected to the server yet: changes are saved in this browser only.</span></p>
}
