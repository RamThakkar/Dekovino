import { useLayoutEffect, useRef } from "react"

declare global {
  interface Window {
    spaceIcons: (root?: ParentNode) => void
  }
}

export function LocalIcon({ name, size = 20, ...props }: { name: string; size?: number } & React.ComponentProps<"span">) {
  const root = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    if (!root.current || !window.spaceIcons) return
    const placeholder = document.createElement("span")
    placeholder.dataset.icon = name
    placeholder.dataset.size = String(size)
    root.current.replaceChildren(placeholder)
    window.spaceIcons(root.current)
  }, [name, size])
  return <span {...props} ref={root} aria-hidden="true" className={`local-icon ${props.className ?? ""}`} />
}
