import type { Point } from '../plot/geometry'
import type { DerivedEdges } from '../terrain/edges'
import type { Terrain } from '../terrain/types'
import { walkGroundAt } from '../walk/ground'
import { supportPoints } from './items'
import type { Item, Plant } from './types'

/** The finished ground under a plant: terrain, raised to any step tread or riser there. */
export function plantBaseHeight(design: Terrain, edges: DerivedEdges, p: Plant): number {
  return walkGroundAt(design, edges, p.position)
}

/**
 * An item stays level: `baseY` is the highest ground under its support points, whatever the ground does. Heights
 * are measured from it (a bench's seat is BENCH_SEAT above it), and each support reaches down to its own ground.
 */
export function itemLayout(
  terrain: Terrain,
  edges: DerivedEdges,
  item: Item
): { baseY: number; supports: { p: Point; groundY: number }[] } {
  const supports = supportPoints(item).map((p) => ({ p, groundY: walkGroundAt(terrain, edges, p) }))
  return { baseY: Math.max(...supports.map((s) => s.groundY)), supports }
}
