import type { Point } from '../plot/geometry'
import type { DerivedEdges } from '../terrain/edges'
import type { Ground } from '../terrain/types'
import { walkGroundAt } from '../walk/ground'
import { pondAt } from '../ponds/shape'
import { supportPoints } from './items'
import { isPondPlant } from './plant'
import type { Item, Plant } from './types'

/** The finished ground under a plant: terrain, raised to any step, bed soil or deck there. A lily floats, and reeds root in the pond's floor. */
export function plantBaseHeight(design: Ground, edges: DerivedEdges, p: Plant): number {
  if (isPondPlant(p.form)) {
    const pond = pondAt(design, edges, p.position)
    if (pond !== null) return p.form === 'lily' ? pond.water : pond.floorAt(p.position)
  }
  return walkGroundAt(design, edges, p.position)
}

/**
 * An item stays level: `baseY` is the highest ground under its support points, whatever the ground does. Heights
 * are measured from it (a bench's seat is BENCH_SEAT above it), and each support reaches down to its own ground.
 */
export function itemLayout(
  ground: Ground,
  edges: DerivedEdges,
  item: Item
): { baseY: number; supports: { p: Point; groundY: number }[] } {
  const supports = supportPoints(item).map((p) => ({ p, groundY: walkGroundAt(ground, edges, p) }))
  return { baseY: Math.max(...supports.map((s) => s.groundY)), supports }
}
