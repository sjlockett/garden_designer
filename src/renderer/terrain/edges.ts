import { distanceToSegment, edgeFrame, inwardNormal, pointInPolygon, type Point } from '../plot/geometry'
import { houseWall } from '../house/house'
import { heightAt, terraceAt } from './height'
import type { Terrain, StepFlight, Terrace } from './types'

export type WallSample = { p: Point; bottom: number; top: number }
export type WallRun = { terraceId: string; edgeIndex: number; samples: WallSample[]; lowerSide: 'outside' | 'inside' }
export type Tread = { centre: Point; along: Point; width: number; depth: number; height: number }
/** A solid block filling the flight's cut in the wall line, from the lower level up to the higher one. */
export type Riser = { centre: Point; along: Point; width: number; depth: number; bottom: number; top: number }
export type FlightWarning = { kind: 'outside-plot' } | { kind: 'into-terrace'; name: string }
export type FlightInfo = {
  terraceId: string
  flightId: string
  drawn: boolean
  hiddenReason: 'edge-too-short' | 'drop-too-small' | null
  count: number
  rise: number
  drop: number
  treads: Tread[]
  riser: Riser | null
  warnings: FlightWarning[]
}
export type DerivedEdges = { walls: WallRun[]; flights: FlightInfo[] }

const SAMPLE_SPACING = 0.25
const MIN_DROP = 0.05
const MAX_RISE = 0.18
const GOING = 0.3
const MIN_FLIGHT_EDGE = 0.6
const ON_LINE = 1e-6
const LANDING_PROBE = 0.05
const SAME = 1e-9
export const WALL_THICKNESS = 0.2

type Edge = ReturnType<typeof edgeFrame> & { outside: Point }
/** A drawn flight's span along its wall line, in plot coordinates. */
type Cut = { a: Point; b: Point }
type HouseLine = { left: Point; right: Point }
type EdgeSample = { d: number; wall: (WallSample & { lowerSide: WallRun['lowerSide'] }) | null }

const at = (e: Edge, d: number): Point => ({ x: e.start.x + e.dir.x * d, z: e.start.z + e.dir.z * d })
const step = (p: Point, dir: Point, by: number): Point => ({ x: p.x + dir.x * by, z: p.z + dir.z * by })

function terraceEdge(t: Terrace, i: number): Edge {
  const frame = edgeFrame(t.outline, i)
  return { ...frame, outside: { x: -frame.inward.x + 0, z: -frame.inward.z + 0 } }
}

/** Clamped [offset, offset + width] of a flight on an edge (derive time only). */
function clampFlight(f: StepFlight, length: number): { offset: number; width: number } {
  const width = Math.min(f.width, length)
  return { offset: Math.min(Math.max(f.offset, 0), length - width), width }
}

function sampleAt(design: Terrain, t: Terrace, e: Edge, d: number, onHouse: (p: Point) => boolean): EdgeSample {
  const p = at(e, d)
  const outside = heightAt(design, p, t.id)
  const diff = t.height - outside
  const neighbour = terraceAt(design, p, t.id)
  const hasWall = Math.abs(diff) >= MIN_DROP && !onHouse(p) && !(neighbour !== null && neighbour.height > t.height)
  if (!hasWall) return { d, wall: null }
  return {
    d,
    wall: {
      p,
      bottom: Math.min(t.height, outside),
      top: Math.max(t.height, outside),
      lowerSide: diff > 0 ? 'outside' : 'inside'
    }
  }
}

function deriveFlight(design: Terrain, t: Terrace, f: StepFlight): { info: FlightInfo; cut: Cut | null } {
  const e = terraceEdge(t, f.edgeIndex)
  const { offset, width } = clampFlight(f, e.length)
  const centre = at(e, offset + width / 2)
  const outsideHeight = heightAt(design, centre, t.id)
  const drop = Math.abs(t.height - outsideHeight)
  const base = { terraceId: t.id, flightId: f.id, drop }
  const hiddenReason = e.length < MIN_FLIGHT_EDGE ? 'edge-too-short' : drop < MIN_DROP ? 'drop-too-small' : null
  if (hiddenReason !== null) {
    return { info: { ...base, drawn: false, hiddenReason, count: 0, rise: 0, treads: [], riser: null, warnings: [] }, cut: null }
  }

  const count = Math.ceil(drop / MAX_RISE)
  const rise = drop / count
  const higher = Math.max(t.height, outsideHeight)
  const lowerDir = t.height > outsideHeight ? e.outside : e.inward
  const higherDir = t.height > outsideHeight ? e.inward : e.outside
  const riser: Riser = {
    centre: step(centre, higherDir, WALL_THICKNESS / 2),
    along: { ...e.dir },
    width,
    depth: WALL_THICKNESS,
    bottom: higher - drop,
    top: higher
  }
  const treads: Tread[] = []
  for (let k = 1; k < count; k++) {
    treads.push({
      centre: step(centre, lowerDir, (k - 0.5) * GOING),
      along: { ...e.dir },
      width,
      depth: GOING,
      height: higher - k * rise
    })
  }

  const landing = terraceAt(design, step(centre, lowerDir, LANDING_PROBE))
  const others = design.terraces.filter((o) => o.id !== t.id && o.id !== landing?.id)
  const warnings: FlightWarning[] = []
  const corners = treads.flatMap((tr) =>
    [-1, 1].flatMap((s) => [-1, 1].map((r) => step(step(tr.centre, tr.along, (s * tr.width) / 2), lowerDir, (r * tr.depth) / 2)))
  )
  if (corners.some((c) => pointInPolygon(c, design.boundary) === 'outside')) warnings.push({ kind: 'outside-plot' })
  for (const o of others) {
    const duplicate = warnings.some((w) => w.kind === 'into-terrace' && w.name === o.name)
    if (!duplicate && corners.some((c) => pointInPolygon(c, o.outline) !== 'outside')) {
      warnings.push({ kind: 'into-terrace', name: o.name })
    }
  }

  return {
    info: { ...base, drawn: true, hiddenReason: null, count, rise, treads, riser, warnings },
    cut: { a: at(e, offset), b: at(e, offset + width) }
  }
}

/**
 * The stretches [from, to] of edge e covered by drawn flights, whichever terrace owns them
 * (a flight on a shared edge cuts the wall even when the wall belongs to the neighbour).
 * Overlapping stretches are merged.
 */
function cutIntervals(e: Edge, cuts: Cut[]): { from: number; to: number }[] {
  const offLine = (p: Point): number => Math.abs((p.x - e.start.x) * e.inward.x + (p.z - e.start.z) * e.inward.z)
  const along = (p: Point): number => (p.x - e.start.x) * e.dir.x + (p.z - e.start.z) * e.dir.z
  const intervals = cuts
    .filter((c) => offLine(c.a) < ON_LINE && offLine(c.b) < ON_LINE)
    .map((c) => ({
      from: Math.max(0, Math.min(along(c.a), along(c.b))),
      to: Math.min(e.length, Math.max(along(c.a), along(c.b)))
    }))
    .filter((c) => c.to - c.from > SAME)
    .sort((x, y) => x.from - y.from)
  const merged: { from: number; to: number }[] = []
  for (const c of intervals) {
    const last = merged[merged.length - 1]
    if (last !== undefined && c.from <= last.to + SAME) last.to = Math.max(last.to, c.to)
    else merged.push({ ...c })
  }
  return merged
}

function deriveWalls(design: Terrain, t: Terrace, i: number, cuts: Cut[], house: HouseLine): WallRun[] {
  const e = terraceEdge(t, i)
  const offLine = (p: Point): number => Math.abs((p.x - e.start.x) * e.inward.x + (p.z - e.start.z) * e.inward.z)
  // Only an edge lying along the house wall loses its wall there; one that merely touches it at a corner keeps it.
  const alongHouse = offLine(house.left) < ON_LINE && offLine(house.right) < ON_LINE
  const onHouse = (p: Point): boolean => alongHouse && distanceToSegment(p, house.left, house.right) < ON_LINE
  const n = Math.max(1, Math.ceil(e.length / SAMPLE_SPACING))
  const gaps = cutIntervals(e, cuts)
  const insideGap = (d: number): boolean => gaps.some((g) => d > g.from + SAME && d < g.to - SAME)

  const distances: number[] = []
  for (let k = 0; k <= n; k++) distances.push((k * e.length) / n)
  for (const g of gaps) distances.push(g.from, g.to)
  const kept = distances
    .filter((d) => !insideGap(d))
    .sort((a, b) => a - b)
    .filter((d, k, all) => k === 0 || d - all[k - 1] > SAME)
  const samples = kept.map((d) => sampleAt(design, t, e, d, onHouse))

  const crossesGap = (a: number, b: number): boolean => gaps.some((g) => a <= g.from + SAME && b >= g.to - SAME)

  const runs: WallRun[] = []
  let current: WallRun | null = null
  let prevD = -Infinity
  for (const s of samples) {
    if (s.wall === null) {
      current = null
    } else {
      const { lowerSide, ...wall } = s.wall
      if (current === null || current.lowerSide !== lowerSide || crossesGap(prevD, s.d)) {
        current = { terraceId: t.id, edgeIndex: i, samples: [], lowerSide }
        runs.push(current)
      }
      current.samples.push(wall)
    }
    prevD = s.d
  }
  return runs
}

/** Retaining-wall runs and step flights implied by the terraces. */
export function deriveEdges(design: Terrain): DerivedEdges {
  const house = houseWall(design.boundary, design.house)

  const flights: FlightInfo[] = []
  const cuts: Cut[] = []
  for (const t of design.terraces) {
    for (const f of t.flights) {
      const { info, cut } = deriveFlight(design, t, f)
      flights.push(info)
      if (cut !== null) cuts.push(cut)
    }
  }

  const walls: WallRun[] = []
  for (const t of design.terraces) {
    for (let i = 0; i < t.outline.length; i++) walls.push(...deriveWalls(design, t, i, cuts, house))
  }
  return { walls, flights }
}

/** Unit direction from a wall run towards its higher side. 'outside' lower means the terrace side is higher. */
export function wallHigherDir(run: WallRun, terrace: Terrace): Point {
  const inward = inwardNormal(terrace.outline, run.edgeIndex)
  return run.lowerSide === 'outside' ? inward : { x: -inward.x + 0, z: -inward.z + 0 }
}

/** One quad per consecutive sample pair of a wall run: front on the wall line, back WALL_THICKNESS towards the higher side. */
export function wallRunFootprints(run: WallRun, terrace: Terrace): Point[][] {
  if (run.samples.length === 0) return []
  const h = wallHigherDir(run, terrace)
  const front = run.samples.map((s) => s.p)
  const back = front.map((p) => ({ x: p.x + h.x * WALL_THICKNESS, z: p.z + h.z * WALL_THICKNESS }))
  const quads: Point[][] = []
  for (let k = 1; k < front.length; k++) quads.push([front[k - 1], front[k], back[k], back[k - 1]])
  return quads
}

/** Every retaining-wall footprint quad, for placement and collision. */
export function wallFootprints(design: Terrain, edges: DerivedEdges): Point[][] {
  return edges.walls.flatMap((run) => {
    const terrace = design.terraces.find((t) => t.id === run.terraceId)
    return terrace === undefined ? [] : wallRunFootprints(run, terrace)
  })
}

function rectCorners(r: { centre: Point; along: Point; width: number; depth: number }): Point[] {
  const across = { x: -r.along.z, z: r.along.x }
  const w = r.width / 2
  const d = r.depth / 2
  const at = (u: number, v: number): Point => ({
    x: r.centre.x + r.along.x * u + across.x * v,
    z: r.centre.z + r.along.z * u + across.z * v
  })
  return [at(-w, -d), at(w, -d), at(w, d), at(-w, d)]
}

/** One rectangle per drawn tread and riser. */
export function flightFootprints(edges: DerivedEdges): Point[][] {
  const out: Point[][] = []
  for (const f of edges.flights) {
    if (!f.drawn) continue
    for (const t of f.treads) out.push(rectCorners(t))
    if (f.riser !== null) out.push(rectCorners(f.riser))
  }
  return out
}
