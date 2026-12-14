import type { Point } from '../plot/geometry'
import type { DerivedEdges } from '../terrain/edges'
import type { Terrain } from '../terrain/types'
import { walkGroundAt } from '../walk/ground'
import { BENCH_SEAT, benchLegPoints } from './bench'
import type { Bench, Plant } from './types'

/** The finished ground under a plant: terrain, raised to any step tread or riser there. */
export function plantBaseHeight(design: Terrain, edges: DerivedEdges, p: Plant): number {
  return walkGroundAt(design, edges, p.position)
}

/** A bench stays level: its seat sits BENCH_SEAT above its highest leg, whatever the ground does. */
export function benchLayout(
  design: Terrain,
  edges: DerivedEdges,
  b: Bench
): { seatY: number; legs: { p: Point; groundY: number }[] } {
  const legs = benchLegPoints(b).map((p) => ({ p, groundY: walkGroundAt(design, edges, p) }))
  return { seatY: Math.max(...legs.map((l) => l.groundY)) + BENCH_SEAT, legs }
}
