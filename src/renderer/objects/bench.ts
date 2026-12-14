import type { Point } from '../plot/geometry'
import type { Bench } from './types'

export const BENCH_DEFAULTS = { length: 1.5 }
export const BENCH_LIMITS = { length: [0.8, 3] }
export const BENCH_DEPTH = 0.6
export const BENCH_SEAT = 0.45
export const BENCH_BACK = 0.85

const LEG_INSET_ALONG = 0.1
const LEG_INSET_ACROSS = 0.05

export function newBench(id: string, n: number, position: Point): Bench {
  return { id, name: `Bench ${n}`, kind: 'bench', position, rotation: 0, ...BENCH_DEFAULTS }
}

/** Unit vector along the bench's length; rotation is in degrees. */
export function benchAlong(b: Bench): Point {
  const t = (b.rotation * Math.PI) / 180
  return { x: Math.cos(t), z: -Math.sin(t) }
}

/** The bench's depth axis: the along vector turned 90 degrees. */
function benchAcross(b: Bench): Point {
  const a = benchAlong(b)
  return { x: -a.z, z: a.x }
}

function at(b: Bench, along: number, across: number): Point {
  const a = benchAlong(b)
  const c = benchAcross(b)
  return { x: b.position.x + a.x * along + c.x * across, z: b.position.z + a.z * along + c.z * across }
}

/** The four corners of the length x depth footprint, counter-clockwise from above. */
export function benchCorners(b: Bench): Point[] {
  const l = b.length / 2
  const d = BENCH_DEPTH / 2
  return [at(b, -l, -d), at(b, l, -d), at(b, l, d), at(b, -l, d)]
}

/** The four leg positions, inset from the corners. */
export function benchLegPoints(b: Bench): Point[] {
  const l = b.length / 2 - LEG_INSET_ALONG
  const d = BENCH_DEPTH / 2 - LEG_INSET_ACROSS
  return [at(b, -l, -d), at(b, l, -d), at(b, l, d), at(b, -l, d)]
}
