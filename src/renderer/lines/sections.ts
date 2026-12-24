import { platformsFor } from '../areas/heights'
import { pointInPolygon, type Point } from '../plot/geometry'
import type { DerivedEdges } from '../terrain/edges'
import { heightAt } from '../terrain/height'
import type { Ground } from '../terrain/types'
import { lineThickness } from './lines'
import { pointAt, type LineSegment } from './path'
import type { Line } from './types'

/** Fence panels, and the level steps of a wall, are at most this long. */
export const SECTION_LENGTH = 1.8
/** Heights are read this far inside each end of a piece, clear of the change of level there. */
const INSET = 1e-3

/** Part of a segment, from s0 to s1 along it, over ground without a sudden change of level: it runs straight from end to end. */
export type LinePiece = {
  s0: number
  s1: number
  /** The ground under the centre at each end. */
  g0: number
  g1: number
  /** The lowest ground across the line at each end, for the foot. */
  low0: number
  low1: number
}

/** Where along the segment its centre line, or either side, crosses the polygon's edges. */
function crossings(g: LineSegment, poly: Point[], half: number): number[] {
  const out: number[] = []
  const a = g.a
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    const along = (v: Point): number => (v.x - a.x) * g.dir.x + (v.z - a.z) * g.dir.z
    const off = (v: Point): number => (v.x - a.x) * g.across.x + (v.z - a.z) * g.across.z
    const o0 = off(p)
    const o1 = off(q)
    if (Math.abs(o0 - o1) < 1e-6) {
      // An edge along the line: the ground may change where the edge starts and ends.
      if (Math.abs(o0) <= half) out.push(along(p), along(q))
      continue
    }
    if (Math.min(o0, o1) <= 1e-6 && Math.max(o0, o1) >= -1e-6) out.push(along(p) + ((along(q) - along(p)) * o0) / (o0 - o1))
  }
  return out
}

/** A segment split wherever the ground changes level, with the ground at the ends of each piece. */
export function linePieces(ground: Ground, edges: DerivedEdges, line: Line, g: LineSegment): LinePiece[] {
  const half = lineThickness(line) / 2
  // Everything stands on decks. Only hedges are planted in raised beds: a fence keeps its height behind one.
  const raised = platformsFor(ground, edges).filter((p) => p.area.type === 'decking' || line.type === 'hedge')
  const groundAt = (p: Point): number =>
    raised.reduce((h, f) => (f.top > h && pointInPolygon(p, f.poly) !== 'outside' ? f.top : h), heightAt(ground, p))

  const start = -g.before
  const end = g.length + g.after
  const cuts = [...ground.terraces.map((t) => t.outline), ...raised.map((f) => f.poly)]
    .flatMap((poly) => crossings(g, poly, half))
    .filter((s) => s > start + 1e-3 && s < end - 1e-3)
    .sort((a, b) => a - b)
  const stops = [start, ...cuts.filter((s, i) => i === 0 || s - cuts[i - 1] > 1e-3), end]
  return stops.slice(1).map((s1, i) => {
    const s0 = stops[i]
    const inset = Math.min(INSET, (s1 - s0) / 4)
    const at = (s: number) => {
      const centre = groundAt(pointAt(g, s))
      return { centre, low: Math.min(centre, groundAt(pointAt(g, s, half)), groundAt(pointAt(g, s, -half))) }
    }
    const p = at(s0 + inset)
    const q = at(s1 - inset)
    return { s0, s1, g0: p.centre, g1: q.centre, low0: p.low, low1: q.low }
  })
}

/** A level length of fence or wall: its height is measured from `base`, and it reaches down to `foot`. */
export type Section = { s0: number; s1: number; base: number; foot: number }

/** Each piece cut into equal level sections no longer than SECTION_LENGTH. */
export function levelSections(pieces: LinePiece[]): Section[] {
  return pieces.flatMap((p) => {
    const length = p.s1 - p.s0
    const n = Math.max(1, Math.ceil(length / SECTION_LENGTH - 1e-6))
    const lerp = (v0: number, v1: number, s: number): number => v0 + ((v1 - v0) * (s - p.s0)) / length
    return Array.from({ length: n }, (_, k) => {
      const s0 = p.s0 + (length * k) / n
      const s1 = p.s0 + (length * (k + 1)) / n
      return {
        s0,
        s1,
        base: Math.max(lerp(p.g0, p.g1, s0), lerp(p.g0, p.g1, s1)),
        foot: Math.min(lerp(p.low0, p.low1, s0), lerp(p.low0, p.low1, s1))
      }
    })
  })
}
