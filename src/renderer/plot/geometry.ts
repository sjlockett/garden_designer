/**
 * 2D polygon geometry on the ground plane. Points are { x, z } in metres;
 * a polygon is implicitly closed (last point joins the first).
 */

export type Point = { x: number; z: number }

export type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number }

const EPS = 1e-9

/** A width (x) × length (z) rectangle centred on the origin. */
export function rectangle(width: number, length: number): Point[] {
  const w = width / 2
  const l = length / 2
  return [
    { x: -w, z: -l },
    { x: w, z: -l },
    { x: w, z: l },
    { x: -w, z: l }
  ]
}

function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.z - a.z)
}

export function edgeLengths(poly: Point[]): number[] {
  return poly.map((pt, i) => distance(pt, poly[(i + 1) % poly.length]))
}

/** Absolute area (shoelace formula), in m². */
export function polygonArea(poly: Point[]): number {
  let sum = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    sum += a.x * b.z - b.x * a.z
  }
  return Math.abs(sum) / 2
}

function cross(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x)
}

function onSegment(p: Point, a: Point, b: Point): boolean {
  return (
    Math.min(a.x, b.x) - EPS <= p.x &&
    p.x <= Math.max(a.x, b.x) + EPS &&
    Math.min(a.z, b.z) - EPS <= p.z &&
    p.z <= Math.max(a.z, b.z) + EPS
  )
}

/** True if segments a1–a2 and b1–b2 intersect or touch. */
function segmentsIntersect(a1: Point, a2: Point, b1: Point, b2: Point): boolean {
  const d1 = cross(b1, b2, a1)
  const d2 = cross(b1, b2, a2)
  const d3 = cross(a1, a2, b1)
  const d4 = cross(a1, a2, b2)

  if (((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) && ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))) {
    return true
  }
  if (Math.abs(d1) <= EPS && onSegment(a1, b1, b2)) return true
  if (Math.abs(d2) <= EPS && onSegment(a2, b1, b2)) return true
  if (Math.abs(d3) <= EPS && onSegment(b1, a1, a2)) return true
  if (Math.abs(d4) <= EPS && onSegment(b2, a1, a2)) return true
  return false
}

/** At least 3 points, no zero-length edges, and no two non-adjacent edges meet. */
export function isSimplePolygon(poly: Point[]): boolean {
  const n = poly.length
  if (n < 3) return false
  if (edgeLengths(poly).some((len) => len <= EPS)) return false
  if (polygonArea(poly) <= EPS) return false

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const adjacent = j === i + 1 || (i === 0 && j === n - 1)
      if (adjacent) continue
      if (segmentsIntersect(poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n])) return false
    }
  }
  return true
}

/**
 * Set the length of edge i (poly[i] → poly[i+1]). Vertices i+1 and i+2 move
 * together along edge i's direction, so edge i+1 keeps its length and
 * direction and edge i+2 absorbs the change (a rectangle stays a rectangle).
 * Returns a new polygon, or null if the length or the result is invalid.
 */
export function setEdgeLength(poly: Point[], i: number, length: number): Point[] | null {
  const n = poly.length
  if (n < 3 || i < 0 || i >= n || !(length > 0)) return null

  const a = poly[i]
  const b = poly[(i + 1) % n]
  const current = distance(a, b)
  if (current <= EPS) return null

  const delta = length - current
  const dx = ((b.x - a.x) / current) * delta
  const dz = ((b.z - a.z) / current) * delta

  const moved = new Set([(i + 1) % n, (i + 2) % n])
  const result = poly.map((pt, k) => (moved.has(k) ? { x: pt.x + dx, z: pt.z + dz } : { ...pt }))

  return isSimplePolygon(result) ? result : null
}

function snap(value: number, step: number): number {
  // Round via the step count, then clean float noise (e.g. 1.2000000000000002).
  const snapped = Math.round(value / step) * step
  return Number(snapped.toFixed(6)) + 0
}

export function snapPoint(p: Point, step: number): Point {
  if (!(step > 0)) return { ...p }
  return { x: snap(p.x, step), z: snap(p.z, step) }
}

export function bounds(poly: Point[]): Bounds {
  return {
    minX: Math.min(...poly.map((p) => p.x)),
    maxX: Math.max(...poly.map((p) => p.x)),
    minZ: Math.min(...poly.map((p) => p.z)),
    maxZ: Math.max(...poly.map((p) => p.z))
  }
}
