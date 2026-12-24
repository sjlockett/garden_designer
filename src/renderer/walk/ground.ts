import type { Point } from '../plot/geometry'
import type { DerivedEdges } from '../terrain/edges'
import { heightAt } from '../terrain/height'
import type { Ground } from '../terrain/types'
import { platformHeightAt } from '../areas/heights'
import { pondAt } from '../ponds/shape'

/** Eye height above the ground under the walker, in metres. */
export const EYE_HEIGHT = 1.65
/** Time constant of the eye-height easing, in seconds. */
const EASE_TIME = 0.1

type Footprint = { centre: Point; along: Point; width: number; depth: number }

/** True when p lies in the rectangle centred on `centre`, `width` along `along` and `depth` across it. */
function inFootprint(p: Point, f: Footprint): boolean {
  const dx = p.x - f.centre.x
  const dz = p.z - f.centre.z
  const u = dx * f.along.x + dz * f.along.z
  const v = -dx * f.along.z + dz * f.along.x
  return Math.abs(u) <= f.width / 2 && Math.abs(v) <= f.depth / 2
}

/** The finished ground under p: the terrain or a pond's floor, raised to the top of any step, bed soil or deck there. */
export function walkGroundAt(design: Ground, edges: DerivedEdges, p: Point): number {
  let ground = Math.max(pondAt(design, edges, p)?.floorAt(p) ?? heightAt(design, p), platformHeightAt(design, edges, p))
  for (const f of edges.flights) {
    if (!f.drawn) continue
    for (const t of f.treads) if (inFootprint(p, t)) ground = Math.max(ground, t.height)
    if (f.riser !== null && inFootprint(p, f.riser)) ground = Math.max(ground, f.riser.top)
  }
  return ground
}

/** Ease `current` towards `target` exponentially, so steps change height smoothly. */
export function easeHeight(current: number, target: number, dt: number): number {
  return target + (current - target) * Math.exp(-dt / EASE_TIME)
}
