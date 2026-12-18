/**
 * Perspective maths for room surfaces. A wall or floor in a photo is a rectangle seen at an
 * angle, so it appears as a four-cornered shape (a "plane"). A design laid on it has to be
 * tilted and shrunk the same way. All points are fractions of the photo (0 to 1).
 */
export interface Pt { x: number; y: number }

/** Plane corners in this order: top-left, top-right, bottom-right, bottom-left (as seen in the photo). */
export type Quad = [Pt, Pt, Pt, Pt]

type Matrix3 = [number, number, number, number, number, number, number, number, number]

/** Solves the 8 unknowns of a homography that maps four points onto four points. */
export function homography(from: readonly Pt[], to: readonly Pt[]): Matrix3 {
  // Each pair gives two rows of: a*x + b*y + c - g*x*u - h*y*u = u and d*x + e*y + f - g*x*v - h*y*v = v
  const rows: number[][] = []
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i]!
    const { x: u, y: v } = to[i]!
    rows.push([x, y, 1, 0, 0, 0, -x * u, -y * u, u])
    rows.push([0, 0, 0, x, y, 1, -x * v, -y * v, v])
  }
  // Gaussian elimination with partial pivoting.
  for (let col = 0; col < 8; col++) {
    let pivot = col
    for (let r = col + 1; r < 8; r++) if (Math.abs(rows[r]![col]!) > Math.abs(rows[pivot]![col]!)) pivot = r
    if (Math.abs(rows[pivot]![col]!) < 1e-12) throw new Error("The four corners are in a line: move one of them.")
    ;[rows[col], rows[pivot]] = [rows[pivot]!, rows[col]!]
    for (let r = 0; r < 8; r++) {
      if (r === col) continue
      const factor = rows[r]![col]! / rows[col]![col]!
      for (let c = col; c < 9; c++) rows[r]![c]! -= factor * rows[col]![c]!
    }
  }
  const h = rows.map((row, i) => row[8]! / row[i]!)
  return [h[0]!, h[1]!, h[2]!, h[3]!, h[4]!, h[5]!, h[6]!, h[7]!, 1]
}

/** Where a point lands after the homography. */
export function project(m: Matrix3, p: Pt): Pt {
  const w = m[6] * p.x + m[7] * p.y + m[8]
  return { x: (m[0] * p.x + m[1] * p.y + m[2]) / w, y: (m[3] * p.x + m[4] * p.y + m[5]) / w }
}

/** The rectangle (0,0)-(w,h), in local pixels, as a quad. */
export const rectQuad = (w: number, h: number): Quad => [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }]

/** CSS `matrix3d(...)` that maps the local rectangle (0,0)-(w,h) onto the plane drawn at stage size (sw x sh pixels). */
export function planeMatrix3d(plane: Quad, w: number, h: number, sw: number, sh: number): string {
  const m = homography(rectQuad(w, h), plane.map(p => ({ x: p.x * sw, y: p.y * sh })))
  // CSS is column-major 4x4: x' = a x + b y + c, y' = d x + e y + f, w = g x + h y + 1.
  const [a, b, c, d, e, f, g, hh] = m
  return `matrix3d(${[a, d, 0, g, b, e, 0, hh, 0, 0, 1, 0, c, f, 0, 1].map(n => +n.toFixed(8)).join(",")})`
}

/** Twice the signed area (positive when the corners run clockwise on screen). */
function cross(a: Pt, b: Pt, c: Pt) { return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) }

/** True when the four corners make a convex shape in the right order (so the design can't fold over itself). */
export function isValidPlane(plane: readonly Pt[]): boolean {
  if (plane.length !== 4) return false
  const signs = [0, 1, 2, 3].map(i => Math.sign(cross(plane[i]!, plane[(i + 1) % 4]!, plane[(i + 2) % 4]!)))
  return signs.every(s => s > 0)
}

/** Whether a point lies inside (or on) a four-cornered shape whose corners go round in order. */
function insideQuad(quad: readonly Pt[], p: Pt, slack = 0.0005): boolean {
  const signs = quad.map((a, i) => { const b = quad[(i + 1) % quad.length]!; return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) })
  return signs.every(v => v >= -slack) || signs.every(v => v <= slack)
}

/** A first guess of the plane from an outline: its four extreme corners, in top-left, top-right, bottom-right, bottom-left order. */
export function planeFromOutline(points: readonly Pt[]): Quad {
  const pick = (score: (p: Pt) => number, best: "min" | "max") =>
    points.reduce((a, p) => ((best === "min" ? score(p) < score(a) : score(p) > score(a)) ? p : a), points[0]!)
  const tl = pick(p => p.x + p.y, "min"), tr = pick(p => p.x - p.y, "max"), br = pick(p => p.x + p.y, "max"), bl = pick(p => p.x - p.y, "min")
  const quad: Quad = [{ ...tl }, { ...tr }, { ...br }, { ...bl }]
  // The plane must cover the whole outline, or the design would stop short in the corners of an irregular shape.
  if (isValidPlane(quad) && points.every(p => insideQuad(quad, p))) return quad
  const xs = points.map(p => p.x), ys = points.map(p => p.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]
}

/** How the design is laid out on a plane. All sizes are real-world centimetres. */
export interface PlaneLayout {
  /** Real width and height of the plane, when known. Without them the design is stretched once over the plane. */
  widthCm?: number | null
  heightCm?: number | null
  /** Real width of one repeat of the design picture (default: a 4 ft sheet, 122 cm). */
  textureWidthCm?: number | null
  /** 0, 90, 180 or 270 degrees. */
  rotation?: number | null
}

export const DEFAULT_TEXTURE_WIDTH_CM = 122

/** The local drawing space of a plane: its size in px and how the picture repeats inside it. */
export function planeSpace(layout: PlaneLayout, aspect: number) {
  const known = !!layout.widthCm && !!layout.heightCm
  const w = known ? layout.widthCm! : 1000
  const h = known ? layout.heightCm! : 1000
  const tw = known ? (layout.textureWidthCm || DEFAULT_TEXTURE_WIDTH_CM) : w
  const th = known ? tw / (aspect || 1) : h
  return { w, h, tileW: tw, tileH: th, repeat: known, rotation: layout.rotation ?? 0 }
}
