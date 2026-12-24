import { bounds, edgeFrame, pointInPolygon, type Bounds, type Point } from '../plot/geometry'
import { PLANT_BLOCK_FRACTION, PLANT_BLOCK_HEIGHT } from '../objects/plant'
import type { Design } from '../terrain/types'
import { lineThickness, segmentCount } from './lines'
import type { Line } from './types'

/** One straight run of a line, along its centre. */
export type LineSegment = {
  a: Point
  /** Unit direction along the run, and the unit direction across it. */
  dir: Point
  across: Point
  length: number
  /** How far the body carries on past each end, so the outer edges of a corner meet. */
  before: number
  after: number
}

const cross = (a: Point, b: Point): number => a.x * b.z - a.z * b.x
const NONE: Point = { x: 0, z: 0 }

/** The unit direction into the plot if a-b lies along one of the boundary's edges, else null. */
function boundaryInward(boundary: Point[], a: Point, b: Point): Point | null {
  const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }
  if ([a, b, mid].some((p) => pointInPolygon(p, boundary) !== 'on-edge')) return null
  for (let i = 0; i < boundary.length; i++) {
    const { start, dir, length, inward } = edgeFrame(boundary, i)
    const v = { x: mid.x - start.x, z: mid.z - start.z }
    const along = v.x * dir.x + v.z * dir.z
    if (Math.abs(cross(dir, v)) < 1e-6 && along > -1e-6 && along < length + 1e-6) return inward
  }
  return null
}

/**
 * The straight runs of a line. A run along the plot boundary is shifted in by half its thickness, so its outer face is
 * on the boundary; its neighbours are lengthened or shortened to meet it.
 */
export function lineSegments(boundary: Point[], line: Line): LineSegment[] {
  const half = lineThickness(line) / 2
  const n = line.points.length
  const runs = Array.from({ length: segmentCount(line) }, (_, i) => {
    const p = line.points[i]
    const q = line.points[(i + 1) % n]
    const length = Math.hypot(q.x - p.x, q.z - p.z)
    const dir = { x: (q.x - p.x) / length, z: (q.z - p.z) / length }
    const inward = boundaryInward(boundary, p, q) ?? NONE
    const shift = { x: inward.x * half, z: inward.z * half }
    return { dir, a: { x: p.x + shift.x, z: p.z + shift.z }, b: { x: q.x + shift.x, z: q.z + shift.z }, before: 0, after: 0 }
  })
  for (let j = line.closed ? 0 : 1; j < runs.length; j++) {
    const r = runs[(j + runs.length - 1) % runs.length]
    const s = runs[j]
    if (r === s) continue
    const turn = cross(r.dir, s.dir)
    const reach = Math.min(half * 2, (half * Math.abs(turn)) / Math.max(1e-6, 1 + r.dir.x * s.dir.x + r.dir.z * s.dir.z))
    if (Math.abs(turn) > 0.05) {
      // Where the two centre lines meet; the same as the drawn point unless one was shifted off the boundary.
      const k = cross({ x: s.a.x - r.b.x, z: s.a.z - r.b.z }, s.dir) / turn
      if (Math.abs(k) <= half * 6) {
        const at = { x: r.b.x + r.dir.x * k, z: r.b.z + r.dir.z * k }
        r.b = at
        s.a = at
      }
    }
    r.after = reach
    s.before = reach
  }
  return runs.flatMap(({ dir, a, b, before, after }) => {
    const length = (b.x - a.x) * dir.x + (b.z - a.z) * dir.z
    return length < 1e-6 ? [] : [{ a, dir, across: { x: -dir.z, z: dir.x }, length, before, after }]
  })
}

/** The point `s` along a segment and `u` across it. */
export const pointAt = (g: LineSegment, s: number, u = 0): Point => ({
  x: g.a.x + g.dir.x * s + g.across.x * u,
  z: g.a.z + g.dir.z * s + g.across.z * u
})

/** The rectangle a segment's body covers, `thickness` across. */
export function segmentQuad(g: LineSegment, thickness: number): Point[] {
  const h = thickness / 2
  const end = g.length + g.after
  return [pointAt(g, -g.before, -h), pointAt(g, end, -h), pointAt(g, end, h), pointAt(g, -g.before, h)]
}

export type LineShape = { line: Line; poly: Point[]; box: Bounds }

const cache = new WeakMap<Line[], { boundary: Point[]; shapes: LineShape[] }>()

/** Every rectangle the design's lines cover, worked out once per lines list and boundary. */
export function lineShapesFor({ lines, boundary }: Pick<Design, 'lines' | 'boundary'>): LineShape[] {
  const hit = cache.get(lines)
  if (hit !== undefined && hit.boundary === boundary) return hit.shapes
  const shapes = lines.flatMap((line) =>
    lineSegments(boundary, line).map((g) => {
      const poly = segmentQuad(g, lineThickness(line))
      return { line, poly, box: bounds(poly) }
    })
  )
  cache.set(lines, { boundary, shapes })
  return shapes
}

/** The rectangles that stop the walker: all of a fence or wall, and 70% of the width of a hedge 0.6 m or taller. */
export function blockingQuads({ lines, boundary }: Pick<Design, 'lines' | 'boundary'>): Point[][] {
  return lines.flatMap((line) => {
    if (line.type === 'hedge' && line.height < PLANT_BLOCK_HEIGHT) return []
    const t = lineThickness(line) * (line.type === 'hedge' ? PLANT_BLOCK_FRACTION : 1)
    return lineSegments(boundary, line).map((g) => segmentQuad(g, t))
  })
}
