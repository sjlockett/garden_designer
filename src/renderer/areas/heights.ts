import { bounds, EPS, pointInPolygon, polygonsOverlap, polygonWithin, type Bounds, type Point } from '../plot/geometry'
import { flightFootprints, type DerivedEdges } from '../terrain/edges'
import { existingHeightAt, heightAt } from '../terrain/height'
import type { Ground, Terrain } from '../terrain/types'
import type { Area } from './types'

/** A raised bed's soil lies this far below its rim. */
export const SOIL_DEPTH = 0.05
/** A deck's boards lie this far above the highest ground under it. */
export const DECK_RISE = 0.1

export type AreaBase = {
  /** True when the area crosses a terrace edge or lies on steps, after a terrain change. */
  flagged: boolean
  /** The highest ground under the area. */
  highest: number
  /** The ground under the area: its own level, or `highest` everywhere while it is flagged. */
  groundAt(p: Point): number
  /** Where the sides of a raised area end: the ground, or the lowest ground under a flagged area. */
  footAt(p: Point): number
}

/**
 * What an area stands on. An area belongs to one level: the terrace that contains it, or the open slope if it overlaps
 * no terrace. Heights come from that level and not from heightAt, which gives the higher terrace on a shared edge.
 * The slope is one flat plane, so the highest ground under an area is always at a corner.
 */
export function areaBase(terrain: Terrain, edges: DerivedEdges, outline: Point[]): AreaBase {
  const steps = flightHeights(edges).filter((f) => polygonsOverlap(outline, f.poly))
  const own = terrain.terraces.find((t) => polygonWithin(outline, t.outline))
  const under = own === undefined ? terrain.terraces.filter((t) => polygonsOverlap(outline, t.outline)) : []
  if (steps.length === 0 && under.length === 0) {
    const groundAt = own === undefined ? (p: Point) => existingHeightAt(terrain, p) : () => own.height
    return { flagged: false, highest: Math.max(...outline.map(groundAt)), groundAt, footAt: groundAt }
  }
  const heights = [...outline.map((p) => heightAt(terrain, p)), ...under.map((t) => t.height)]
  const highest = Math.max(...heights, ...steps.map((f) => f.top))
  const lowest = Math.min(...heights)
  return { flagged: true, highest, groundAt: () => highest, footAt: () => lowest }
}

/** Each drawn tread and riser with the height of its top, in flightFootprints order. */
function flightHeights(edges: DerivedEdges): { poly: Point[]; top: number }[] {
  const tops = edges.flights
    .filter((f) => f.drawn)
    .flatMap((f) => [...f.treads.map((t) => t.height), ...(f.riser === null ? [] : [f.riser.top])])
  return flightFootprints(edges).map((poly, i) => ({ poly, top: tops[i] }))
}

/** The level a raised area is stood on: a bed's soil or a deck's boards. Null for areas that lie on the ground. */
export function areaTop(base: AreaBase, area: Area): number | null {
  if (area.type === 'raised-bed') return base.highest + area.height - SOIL_DEPTH
  if (area.type === 'decking') return base.highest + DECK_RISE
  return null
}

/** The height of an area's visible outline at p: a bed's rim, a deck's boards, or the ground. */
export function areaEdgeHeight(base: AreaBase, area: Area, p: Point): number {
  if (area.type === 'raised-bed') return base.highest + area.height
  return areaTop(base, area) ?? base.groundAt(p)
}

/** A raised bed's soil or a deck, as something to stand on. */
export type Platform = { area: Area; poly: Point[]; box: Bounds; top: number }

type Key = Pick<Ground, 'boundary' | 'existing' | 'terraces' | 'house'>
const cache = new WeakMap<Area[], { key: Key; edges: DerivedEdges; platforms: Platform[] }>()

/** The raised surfaces of a design, worked out once per areas list and terrain (every plant and item asks for them). */
export function platformsFor(ground: Ground, edges: DerivedEdges): Platform[] {
  const { boundary, existing, terraces, house, areas } = ground
  const hit = cache.get(areas)
  if (
    hit !== undefined &&
    hit.edges === edges &&
    hit.key.boundary === boundary &&
    hit.key.existing === existing &&
    hit.key.terraces === terraces &&
    hit.key.house === house
  )
    return hit.platforms
  const platforms = areas.flatMap((area) => {
    if (area.type !== 'raised-bed' && area.type !== 'decking') return []
    const top = areaTop(areaBase(ground, edges, area.outline), area)
    return top === null ? [] : [{ area, poly: area.outline, box: bounds(area.outline), top }]
  })
  cache.set(areas, { key: { boundary, existing, terraces, house }, edges, platforms })
  return platforms
}

/** The highest raised surface at p, or -Infinity where there is none. */
export function platformHeightAt(ground: Ground, edges: DerivedEdges, p: Point): number {
  let top = -Infinity
  for (const f of platformsFor(ground, edges)) {
    const { box } = f
    if (f.top <= top || p.x < box.minX - EPS || p.x > box.maxX + EPS || p.z < box.minZ - EPS || p.z > box.maxZ + EPS) continue
    if (pointInPolygon(p, f.poly) !== 'outside') top = f.top
  }
  return top
}
