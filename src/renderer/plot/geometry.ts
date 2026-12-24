/**
 * 2D polygon geometry on the ground plane. Points are { x, z } in metres;
 * a polygon is implicitly closed (last point joins the first).
 */

export type Point = { x: number; z: number }

export type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number }

export const EPS = 1e-9

/** A width (x) × length (z) rectangle centred on the origin. */
/** Whether the outline is a plain rectangle in line with the axes, as `rectangle` makes. */
export function isUprightRectangle(poly: Point[]): boolean {
  const { minX, maxX, minZ, maxZ } = bounds(poly)
  const inCorner = (p: Point) => Math.min(p.x - minX, maxX - p.x) < EPS && Math.min(p.z - minZ, maxZ - p.z) < EPS
  return poly.length === 4 && poly.every(inCorner)
}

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

/** Shortest distance from p to the segment a–b. */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const lenSq = dx * dx + dz * dz
  const t = lenSq <= EPS ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / lenSq))
  return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz))
}

/** Where p lies relative to a polygon; within EPS of an edge counts as 'on-edge'. */
export function pointInPolygon(p: Point, poly: Point[]): 'inside' | 'on-edge' | 'outside' {
  const n = poly.length
  let inside = false
  for (let i = 0; i < n; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % n]
    if (distanceToSegment(p, a, b) <= EPS) return 'on-edge'
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) {
      inside = !inside
    }
  }
  return inside ? 'inside' : 'outside'
}

/** True if segments a1–a2 and b1–b2 cross at a single point interior to both. */
function segmentsCrossProperly(a1: Point, a2: Point, b1: Point, b2: Point): boolean {
  const d1 = cross(b1, b2, a1)
  const d2 = cross(b1, b2, a2)
  const d3 = cross(a1, a2, b1)
  const d4 = cross(a1, a2, b2)
  return ((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) && ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }
}

function anyEdgesCrossProperly(a: Point[], b: Point[]): boolean {
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      if (segmentsCrossProperly(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length])) return true
    }
  }
  return false
}

/** Every part of `inner` lies inside or on the boundary of `outer`. */
export function polygonWithin(inner: Point[], outer: Point[]): boolean {
  if (inner.some((v) => pointInPolygon(v, outer) === 'outside')) return false
  if (anyEdgesCrossProperly(inner, outer)) return false
  return inner.every((v, i) => pointInPolygon(midpoint(v, inner[(i + 1) % inner.length]), outer) !== 'outside')
}

function signedArea(poly: Point[]): number {
  let sum = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    sum += a.x * b.z - b.x * a.z
  }
  return sum / 2
}

/** A point strictly inside a simple polygon: the centroid of its first ear triangle. */
function interiorPoint(poly: Point[]): Point {
  const n = poly.length
  const sign = Math.sign(signedArea(poly))
  for (let i = 0; i < n; i++) {
    const a = poly[(i + n - 1) % n]
    const b = poly[i]
    const c = poly[(i + 1) % n]
    if (cross(a, b, c) * sign <= EPS) continue
    const tri = [a, b, c]
    const blocked = poly.some((v, k) => {
      if (k === (i + n - 1) % n || k === i || k === (i + 1) % n) return false
      return pointInPolygon(v, tri) !== 'outside'
    })
    if (!blocked) return { x: (a.x + b.x + c.x) / 3, z: (a.z + b.z + c.z) / 3 }
  }
  return { ...poly[0] }
}

/** True when the interiors share area; touching or a shared edge is not overlap. */
export function polygonsOverlap(a: Point[], b: Point[]): boolean {
  if (anyEdgesCrossProperly(a, b)) return true
  const strictlyInside = (pts: Point[], poly: Point[]): boolean =>
    pts.some((v, i) => pointInPolygon(v, poly) === 'inside' || pointInPolygon(midpoint(v, pts[(i + 1) % pts.length]), poly) === 'inside')
  if (strictlyInside(a, b) || strictlyInside(b, a)) return true
  return pointInPolygon(interiorPoint(a), b) === 'inside' || pointInPolygon(interiorPoint(b), a) === 'inside'
}

/** Unit vector perpendicular to edge i, pointing into the polygon (either winding). */
export function inwardNormal(poly: Point[], i: number): Point {
  const a = poly[i]
  const b = poly[(i + 1) % poly.length]
  const len = distance(a, b)
  const dx = (b.x - a.x) / len
  const dz = (b.z - a.z) / len
  // For a counter-clockwise polygon (positive signed area) the interior is on the left.
  const side = signedArea(poly) >= 0 ? 1 : -1
  return { x: -dz * side + 0, z: dx * side + 0 }
}

export function edgeFrame(
  poly: Point[],
  i: number
): { start: Point; end: Point; dir: Point; length: number; inward: Point } {
  const start = poly[i]
  const end = poly[(i + 1) % poly.length]
  const length = distance(start, end)
  return {
    start,
    end,
    dir: { x: (end.x - start.x) / length, z: (end.z - start.z) / length },
    length,
    inward: inwardNormal(poly, i)
  }
}

/** A mitred corner reaches at most this many thicknesses, so a very sharp corner doesn't spike. */
const MAX_MITRE = 3

/** Each corner of the outline moved so every edge moves in by `t`, or out if it is negative (outline order kept). */
export function mitredInset(outline: Point[], t: number): Point[] {
  const n = outline.length
  return outline.map((p, i) => {
    const a = inwardNormal(outline, (i + n - 1) % n)
    const b = inwardNormal(outline, i)
    const k = t / Math.max(1e-6, 1 + a.x * b.x + a.z * b.z)
    let dx = (a.x + b.x) * k
    let dz = (a.z + b.z) * k
    const length = Math.hypot(dx, dz)
    const limit = Math.abs(t) * MAX_MITRE
    if (length > limit) {
      dx *= limit / length
      dz *= limit / length
    }
    return { x: p.x + dx, z: p.z + dz }
  })
}
