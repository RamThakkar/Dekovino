import { useEffect, useRef, useState, type CSSProperties } from "react"
import { isValidPlane, planeMatrix3d, planeSpace } from "./perspective"
import { surfaceOutline, surfaceStyle, type Surface } from "./room-scene"

/**
 * A design laid on one surface of a room photo. A surface the designer only outlined gets the
 * picture cut to that outline (as before). A surface with an angled plane gets the picture
 * tilted to follow the plane, repeating at its real size when the wall's size is known.
 * Put it inside the positioned room stage; `className` carries the blend and opacity.
 */
export function SurfaceTexture({ surface, imageUrl, alt, className }: { surface: Surface; imageUrl: string; alt: string; className?: string }) {
  const stage = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const angled = !!surface.plane && isValidPlane(surface.plane)

  useEffect(() => {
    const node = stage.current
    if (!node || !angled) return
    const read = () => setSize({ w: node.clientWidth, h: node.clientHeight })
    read()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(read)
    observer.observe(node)
    return () => observer.disconnect()
  }, [angled])

  if (!angled || !surface.plane) {
    return <img className={className} style={surfaceStyle(surface)} data-surface-id={surface.id} src={imageUrl} alt={alt} draggable={false} />
  }

  const space = planeSpace(surface.layout ?? {}, 1)
  const outline = surfaceOutline(surface).map(p => `${p.x * 100}% ${p.y * 100}%`).join(",")
  const wrapper: CSSProperties = { position: "absolute", left: 0, top: 0, width: "100%", height: "100%", clipPath: `polygon(${outline})`, pointerEvents: "none" }
  let plane: CSSProperties | null = null
  if (size && size.w > 0 && size.h > 0) {
    let transform = ""
    try { transform = planeMatrix3d(surface.plane, space.w, space.h, size.w, size.h) } catch { transform = "" }
    if (transform) plane = { position: "absolute", left: 0, top: 0, width: space.w, height: space.h, transformOrigin: "0 0", transform, overflow: "hidden" }
  }
  const reach = Math.ceil(Math.hypot(space.w, space.h))
  const paper: CSSProperties = space.repeat
    ? { backgroundImage: `url("${imageUrl}")`, backgroundSize: `${space.tileW}px auto`, backgroundRepeat: "repeat" }
    : { backgroundImage: `url("${imageUrl}")`, backgroundSize: "100% 100%", backgroundRepeat: "no-repeat" }
  const sheet: CSSProperties = space.repeat && space.rotation
    ? { position: "absolute", left: "50%", top: "50%", width: reach, height: reach, marginLeft: -reach / 2, marginTop: -reach / 2, transform: `rotate(${space.rotation}deg)`, ...paper }
    : { position: "absolute", inset: 0, ...paper }
  return <div ref={stage} className={className} style={wrapper} role="img" aria-label={alt} data-surface-id={surface.id}>
    {plane && <div style={plane}><div style={sheet} /></div>}
  </div>
}
