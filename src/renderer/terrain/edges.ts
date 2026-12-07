import { edgeFrame, pointInPolygon, type Point } from '../plot/geometry'
import { houseWall } from '../house/house'
import { heightAt, terraceAt } from './height'
import type { Design, StepFlight, Terrace } from './types'

export type WallSample = { p: Point; bottom: number; top: number }
export type WallRun = { terraceId: string; edgeIndex: number; samples: WallSample[]; lowerSide: 'outside' | 'inside' }
export type Tread = { centre: Point; along: Point; width: number; depth: number; height: number }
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

type Edge = ReturnType<typeof edgeFrame> & { outside: Point }
type EdgeSample = { d: number; wall: (WallSample & { lowerSide: WallRun['lowerSide'] }) | null }

const at = (e: Edge, d: number): Point => ({ x: e.start.x + e.dir.x * d, z: e.start.z + e.dir.z * d })
const step = (p: Point, dir: Point, by: number): Point => ({ x: p.x + dir.x * by, z: p.z + dir.z * by })

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const lenSq = dx * dx + dz * dz
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / lenSq))
  return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz))
}

function terraceEdge(t: Terrace, i: number): Edge {
  const frame = edgeFrame(t.outline, i)
  return { ...frame, outside: { x: -frame.inward.x + 0, z: -frame.inward.z + 0 } }
}

/** Clamped [offset, offset + width] of a flight on an edge (derive time only). */
function clampFlight(f: StepFlight, length: number): { offset: number; width: number } {
  const width = Math.min(f.width, length)
  return { offset: Math.min(Math.max(f.offset, 0), length - width), width }
}

function sampleAt(design: Design, t: Terrace, e: Edge, d: number, onHouse: (p: Point) => boolean): EdgeSample {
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

function deriveFlight(design: Design, t: Terrace, f: StepFlight): { info: FlightInfo; cut: { offset: number; width: number } | null } {
  const e = terraceEdge(t, f.edgeIndex)
  const { offset, width } = clampFlight(f, e.length)
  const centre = at(e, offset + width / 2)
  const outsideHeight = heightAt(design, centre, t.id)
  const drop = Math.abs(t.height - outsideHeight)
  const base = { terraceId: t.id, flightId: f.id, drop }
  const hiddenReason = e.length < MIN_FLIGHT_EDGE ? 'edge-too-short' : drop < MIN_DROP ? 'drop-too-small' : null
  if (hiddenReason !== null) {
    return { info: { ...base, drawn: false, hiddenReason, count: 0, rise: 0, treads: [], warnings: [] }, cut: null }
  }

  const count = Math.ceil(drop / MAX_RISE)
  const rise = drop / count
  const higher = Math.max(t.height, outsideHeight)
  const lowerDir = t.height > outsideHeight ? e.outside : e.inward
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
    info: { ...base, drawn: true, hiddenReason: null, count, rise, treads, warnings },
    cut: { offset, width }
  }
}

function deriveWalls(
  design: Design,
  t: Terrace,
  i: number,
  cuts: { offset: number; width: number }[],
  onHouse: (p: Point) => boolean
): WallRun[] {
  const e = terraceEdge(t, i)
  const n = Math.max(1, Math.ceil(e.length / SAMPLE_SPACING))
  let samples: EdgeSample[] = []
  for (let k = 0; k <= n; k++) samples.push(sampleAt(design, t, e, (k * e.length) / n, onHouse))

  for (const c of cuts) {
    const from = c.offset
    const to = c.offset + c.width
    samples = samples.filter((s) => !(s.d > from + SAME && s.d < to - SAME))
    for (const d of [from, to]) {
      if (!samples.some((s) => Math.abs(s.d - d) <= SAME)) samples.push(sampleAt(design, t, e, d, onHouse))
    }
  }
  samples.sort((a, b) => a.d - b.d)

  const crossesCut = (a: number, b: number): boolean =>
    cuts.some((c) => a <= c.offset + SAME && b >= c.offset + c.width - SAME)

  const runs: WallRun[] = []
  let current: WallRun | null = null
  let prevD = -Infinity
  for (const s of samples) {
    if (s.wall === null) {
      current = null
    } else {
      const { lowerSide, ...wall } = s.wall
      if (current === null || current.lowerSide !== lowerSide || crossesCut(prevD, s.d)) {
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
export function deriveEdges(design: Design): DerivedEdges {
  const house = houseWall(design.boundary, design.house)
  const onHouse = (p: Point): boolean => distanceToSegment(p, house.left, house.right) < ON_LINE

  const walls: WallRun[] = []
  const flights: FlightInfo[] = []
  for (const t of design.terraces) {
    const cutsByEdge = new Map<number, { offset: number; width: number }[]>()
    for (const f of t.flights) {
      const { info, cut } = deriveFlight(design, t, f)
      flights.push(info)
      if (cut !== null) cutsByEdge.set(f.edgeIndex, [...(cutsByEdge.get(f.edgeIndex) ?? []), cut])
    }
    for (let i = 0; i < t.outline.length; i++) walls.push(...deriveWalls(design, t, i, cutsByEdge.get(i) ?? [], onHouse))
  }
  return { walls, flights }
}
