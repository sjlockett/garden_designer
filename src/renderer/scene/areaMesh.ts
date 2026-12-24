import { BufferGeometry, Float32BufferAttribute } from 'three'
import { inwardNormal, polygonsOverlap, type Point } from '../plot/geometry'
import type { Area } from '../areas/types'

export type V3 = [number, number, number]

/** Overlapping decks of the same height are drawn this much apart, the later one higher. */
const DECK_LIFT = 0.002
/** A mitred corner reaches in at most this many thicknesses, so a very sharp corner doesn't spike. */
const MAX_MITRE = 3
/** How much darker every other board or course is. */
export const BAND_SHADES = [1, 0.86]

/** Each corner of the outline moved inwards so every edge moves in by `t` (outline order kept). */
export function mitredInset(outline: Point[], t: number): Point[] {
  const n = outline.length
  return outline.map((p, i) => {
    const a = inwardNormal(outline, (i + n - 1) % n)
    const b = inwardNormal(outline, i)
    const k = t / Math.max(1e-6, 1 + a.x * b.x + a.z * b.z)
    let dx = (a.x + b.x) * k
    let dz = (a.z + b.z) * k
    const length = Math.hypot(dx, dz)
    const limit = t * MAX_MITRE
    if (length > limit) {
      dx *= limit / length
      dz *= limit / length
    }
    return { x: p.x + dx, z: p.z + dz }
  })
}

/** Gathers flat convex faces, each wound to face `out`, with one shade per face. */
export class Faces {
  private positions: number[] = []
  private colours: number[] = []

  add(points: V3[], out: V3, shade = 1): void {
    if (points.length < 3) return
    const [a, b, c] = points
    const u = b.map((k, i) => k - a[i])
    const v = c.map((k, i) => k - a[i])
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const ordered = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0 ? points : [...points].reverse()
    for (let i = 1; i + 1 < ordered.length; i++) {
      this.positions.push(...ordered[0], ...ordered[i], ...ordered[i + 1])
      for (let k = 0; k < 9; k++) this.colours.push(shade)
    }
  }

  build(): BufferGeometry {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new Float32BufferAttribute(this.colours, 3))
    g.computeVertexNormals()
    return g
  }
}

/** A convex polygon in (s, y) cut to the part on or above the line y = g0 + (g1 - g0)s. */
function clipAbove(points: [number, number][], g0: number, g1: number): [number, number][] {
  const above = ([s, y]: [number, number]): number => y - (g0 + (g1 - g0) * s)
  const out: [number, number][] = []
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]
    const dp = above(p)
    const dq = above(q)
    if (dp >= 0) out.push(p)
    if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) {
      const t = dp / (dp - dq)
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
    }
  })
  return out
}

/**
 * The sides of a level-topped area, from `top` down to the ground, in bands `band` tall (boards or courses) of
 * alternating shades. `groundAt` must be flat along each edge, as an area's own level is.
 */
export function bandedSides(outline: Point[], top: number, groundAt: (p: Point) => number, band: number): BufferGeometry {
  const faces = new Faces()
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]
    const inward = inwardNormal(outline, i)
    const g0 = groundAt(a)
    const g1 = groundAt(b)
    const lowest = Math.min(g0, g1)
    for (let k = 0; top - k * band > lowest + 1e-6; k++) {
      const y1 = top - k * band
      const y0 = Math.max(lowest, y1 - band)
      const cut = clipAbove([[0, y0], [1, y0], [1, y1], [0, y1]], g0, g1)
      const points = cut.map(([s, y]): V3 => [a.x + (b.x - a.x) * s, y, a.z + (b.z - a.z) * s])
      // Faces need a first corner that isn't doubled up, which a clip exactly at a corner can give.
      const distinct = points.filter((p, j) => p.some((v, m) => Math.abs(v - points[(j + 1) % points.length][m]) > 1e-9))
      faces.add(distinct, [-inward.x, 0, -inward.z], BAND_SHADES[k % BAND_SHADES.length])
    }
  })
  return faces.build()
}

/** The rim of a raised bed: a level ring `t` wide round the outline at height `top`, with inner faces down to the soil. */
export function bedRim(outline: Point[], top: number, soil: number, t: number): BufferGeometry {
  const faces = new Faces()
  const inner = mitredInset(outline, t)
  outline.forEach((a, i) => {
    const j = (i + 1) % outline.length
    const b = outline[j]
    const inward = inwardNormal(outline, i)
    const at = (p: Point, y: number): V3 => [p.x, y, p.z]
    faces.add([at(a, top), at(b, top), at(inner[j], top), at(inner[i], top)], [0, 1, 0])
    faces.add([at(inner[i], soil), at(inner[j], soil), at(inner[j], top), at(inner[i], top)], [inward.x, 0, inward.z], BAND_SHADES[1])
  })
  return faces.build()
}

/** How far to lift each deck when drawing, so a later deck shows over an earlier one it overlaps at the same height. */
export function deckLifts(areas: Area[], topOf: (a: Area) => number): Map<string, number> {
  const lifts = new Map<string, number>()
  const decks: { area: Area; top: number }[] = []
  for (const area of areas) {
    if (area.type !== 'decking') continue
    const top = topOf(area)
    const under = decks.filter((d) => Math.abs(d.top - top) < DECK_LIFT && polygonsOverlap(d.area.outline, area.outline))
    lifts.set(area.id, under.length === 0 ? 0 : Math.max(...under.map((d) => lifts.get(d.area.id) ?? 0)) + DECK_LIFT)
    decks.push({ area, top })
  }
  return lifts
}
