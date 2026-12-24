import type { BufferGeometry } from 'three'
import { pointAt, type LineSegment } from '../lines/path'
import { levelSections, type LinePiece, type Section } from '../lines/sections'
import { lineThickness } from '../lines/lines'
import type { Line } from '../lines/types'
import { BAND_SHADES, Faces, type V3 } from './areaMesh'

/** One segment and the pieces of ground it stands on. */
export type LineLayout = { segment: LineSegment; pieces: LinePiece[] }
/** `body` is the panels, bricks or leaves; `trim` the posts or coping. */
export type LineGeometry = { body: BufferGeometry; trim: BufferGeometry | null }

const POST = 0.1
/** Posts stand to the full height; the panel between them stops this far below. */
const PANEL_DROP = 0.05
const PANEL_THICKNESS = 0.03
const BOARD = 0.15
const PICKET = { width: 0.08, gap: 0.06, thickness: 0.02, tip: 0.06 }
const RAIL = { height: 0.07, thickness: 0.03, at: [0.25, 0.75] }
const COPING = 0.05
/** Bricks are drawn as courses this tall. */
const COURSE = 0.075
/** A hedge is drawn as rings about this far apart, each a little different. */
const HEDGE_STEP = 0.4

type Span = [number, number]

/** A box along a segment: from s to s along it, u to u across it and y to y up. */
function box(faces: Faces, g: LineSegment, s: Span, u: Span, y: Span, shade = 1): void {
  if (s[1] - s[0] < 1e-6 || y[1] - y[0] < 1e-6) return
  const at = (i: number, j: number, k: number): V3 => {
    const p = pointAt(g, s[i], u[j])
    return [p.x, y[k], p.z]
  }
  const { dir: d, across: a } = g
  faces.add([at(0, 0, 0), at(1, 0, 0), at(1, 0, 1), at(0, 0, 1)], [-a.x, 0, -a.z], shade)
  faces.add([at(0, 1, 0), at(1, 1, 0), at(1, 1, 1), at(0, 1, 1)], [a.x, 0, a.z], shade)
  faces.add([at(0, 0, 0), at(0, 1, 0), at(0, 1, 1), at(0, 0, 1)], [-d.x, 0, -d.z], shade)
  faces.add([at(1, 0, 0), at(1, 1, 0), at(1, 1, 1), at(1, 0, 1)], [d.x, 0, d.z], shade)
  faces.add([at(0, 0, 1), at(1, 0, 1), at(1, 1, 1), at(0, 1, 1)], [0, 1, 0], shade)
}

const across = (thickness: number): Span => [-thickness / 2, thickness / 2]

/** A post at each end of every section, tall enough for the sections on both sides of it. */
function posts(faces: Faces, g: LineSegment, sections: Section[], height: number): void {
  const start = sections[0].s0
  const end = sections[sections.length - 1].s1
  for (let i = 0; i <= sections.length; i++) {
    const sides = [sections[i - 1], sections[i]].filter((x) => x !== undefined)
    const joint = i === 0 ? start : sections[i - 1].s1
    const mid = Math.min(Math.max(joint, start + POST / 2), end - POST / 2)
    const y: Span = [Math.min(...sides.map((x) => x.foot)), Math.max(...sides.map((x) => x.base)) + height]
    box(faces, g, [Math.max(start, mid - POST / 2), Math.min(end, mid + POST / 2)], across(POST), y)
  }
}

function panel(faces: Faces, g: LineSegment, x: Section, height: number): void {
  const n = Math.max(1, Math.round((x.s1 - x.s0) / BOARD))
  const w = (x.s1 - x.s0) / n
  for (let k = 0; k < n; k++) {
    const s: Span = [x.s0 + k * w, x.s0 + (k + 1) * w]
    box(faces, g, s, across(PANEL_THICKNESS), [x.foot, x.base + height - PANEL_DROP], BAND_SHADES[k % 2])
  }
}

function pickets(faces: Faces, g: LineSegment, x: Section, height: number): void {
  const length = x.s1 - x.s0
  const u: Span = [RAIL.thickness / 2, RAIL.thickness / 2 + PICKET.thickness]
  for (const f of RAIL.at) {
    const y = x.base + height * f
    box(faces, g, [x.s0, x.s1], across(RAIL.thickness), [y - RAIL.height / 2, y + RAIL.height / 2], BAND_SHADES[1])
  }
  const n = Math.max(1, Math.round(length / (PICKET.width + PICKET.gap)))
  const shoulder = x.base + height - PICKET.tip
  for (let k = 0; k < n; k++) {
    const mid = x.s0 + ((k + 0.5) * length) / n
    const w = Math.min(PICKET.width, length / n) / 2
    box(faces, g, [mid - w, mid + w], u, [x.foot, shoulder])
    // The point on top, front and back.
    for (const [side, out] of [[u[0], -1], [u[1], 1]]) {
      const tip = (s: number, y: number): V3 => {
        const p = pointAt(g, s, side)
        return [p.x, y, p.z]
      }
      faces.add([tip(mid - w, shoulder), tip(mid + w, shoulder), tip(mid, shoulder + PICKET.tip)], [g.across.x * out, 0, g.across.z * out])
    }
  }
}

/** Brick courses at the same heights everywhere, so two walls that meet at a corner line up. */
function bricks(faces: Faces, g: LineSegment, x: Section, height: number, thickness: number): void {
  const top = x.base + height - COPING
  for (let k = Math.floor(x.foot / COURSE + 1e-6); k * COURSE < top - 1e-6; k++) {
    const y: Span = [Math.max(x.foot, k * COURSE), Math.min(top, (k + 1) * COURSE)]
    box(faces, g, [x.s0, x.s1], across(thickness), y, BAND_SHADES[Math.abs(k) % 2])
  }
}

/** A repeatable number in 0-1 for a place in the garden. */
function speckle(x: number, z: number, k: number): number {
  const n = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453
  return n - Math.floor(n)
}

/** A hedge that follows the ground: full at the sides, rounded at the top, and uneven. It never bulges past its width. */
function foliage(faces: Faces, g: LineSegment, p: LinePiece, height: number, width: number): void {
  const n = Math.max(1, Math.round((p.s1 - p.s0) / HEDGE_STEP))
  const h = width / 2
  // Across (as a fraction of half the width) and up (as a fraction of the height), from one foot over to the other.
  const profile: [number, number][] = [[-1, 0], [-1, 0.45], [-0.95, 0.85], [-0.6, 1], [0.6, 1], [0.95, 0.85], [1, 0.45], [1, 0]]
  const ring = (i: number): V3[] => {
    const t = i / n
    const s = p.s0 + (p.s1 - p.s0) * t
    const ground = p.g0 + (p.g1 - p.g0) * t
    const low = p.low0 + (p.low1 - p.low0) * t
    return profile.map(([u, up], k) => {
      const q = pointAt(g, s, u * h)
      const r = up === 0 ? 0 : speckle(q.x, q.z, k)
      const at = pointAt(g, s, u * h * (1 - 0.12 * r))
      return [at.x, up === 0 ? low : ground + height * up * (1 - 0.06 * r), at.z]
    })
  }
  const { dir, across: a } = g
  let last = ring(0)
  faces.add(last, [-dir.x, 0, -dir.z], 0.9)
  for (let i = 1; i <= n; i++) {
    const next = ring(i)
    for (let k = 0; k + 1 < profile.length; k++) {
      const u = (profile[k][0] + profile[k + 1][0]) / 2
      const out: V3 = Math.abs(u) < 0.7 ? [0, 1, 0] : [a.x * u, 0.3, a.z * u]
      faces.add([last[k], next[k], next[k + 1], last[k + 1]], out, 0.82 + 0.18 * speckle(last[k][0], last[k][2], k + 9))
    }
    last = next
  }
  faces.add(last, [dir.x, 0, dir.z], 0.9)
}

/** The shapes of a line standing on `layout`. */
export function lineGeometry(line: Line, layout: LineLayout[]): LineGeometry {
  const body = new Faces()
  const trim = new Faces()
  for (const { segment: g, pieces } of layout) {
    if (line.type === 'hedge') {
      for (const p of pieces) foliage(body, g, p, line.height, line.width)
      continue
    }
    const sections = levelSections(pieces)
    if (line.type === 'fence') posts(trim, g, sections, line.height)
    for (const x of sections) {
      if (line.type === 'wall') {
        bricks(body, g, x, line.height, line.thickness)
        const top = x.base + line.height
        box(trim, g, [x.s0, x.s1], across(lineThickness(line)), [top - COPING, top])
      } else if (line.style === 'panel') panel(body, g, x, line.height)
      else pickets(body, g, x, line.height)
    }
  }
  return { body: body.build(), trim: line.type === 'hedge' ? null : trim.build() }
}
