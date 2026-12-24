import { bounds, isSimplePolygon, pointInPolygon, polygonsOverlap, polygonWithin, type Point } from '../plot/geometry'
import { solidFootprints } from '../objects/items'
import { conflicts, footprintsOf, noWorse, type Conflict } from '../objects/placement'
import type { GardenObject, Item } from '../objects/types'
import { flightFootprints, type DerivedEdges } from '../terrain/edges'
import type { Design, Ground, Terrain } from '../terrain/types'
import { surroundOf } from '../ponds/shape'
import type { Pond } from '../ponds/types'
import { isBed, movedOutline } from './areas'
import type { Area } from './types'

/** In the order they are reported. */
export type AreaConflict = 'invalid-shape' | 'outside-plot' | 'level' | 'flight' | 'area' | 'pond' | 'item'

/** The conflicts a terrain change can cause: crossing a terrace edge, or lying on steps. */
function terrainConflicts(terrain: Terrain, flights: Point[][], outline: Point[]): AreaConflict[] {
  const found: AreaConflict[] = []
  const onOneLevel =
    terrain.terraces.some((t) => polygonWithin(outline, t.outline)) || !terrain.terraces.some((t) => polygonsOverlap(outline, t.outline))
  if (!onOneLevel) found.push('level')
  if (flights.some((f) => polygonsOverlap(outline, f))) found.push('flight')
  return found
}

function overlappedArea(areas: Area[], a: Area, ignoreId: string | undefined): Area | undefined {
  return areas.find((x) => x.id !== ignoreId && (isBed(x.type) || isBed(a.type)) && polygonsOverlap(a.outline, x.outline))
}

/** The first pond an area would cover. Only decking may. */
function pondUnder(ponds: Pond[], a: Area): Pond | undefined {
  return a.type === 'decking' ? undefined : ponds.find((p) => polygonsOverlap(a.outline, surroundOf(p)))
}

function itemUnder(objects: GardenObject[], a: Area): Item | undefined {
  if (a.type !== 'raised-bed') return undefined
  const box = bounds(a.outline)
  return objects.find((o): o is Item => {
    if (o.kind !== 'item') return false
    // Skip items whose whole reach is clear of the area's box, without building their outlines.
    const r = Math.hypot(o.width, o.depth) / 2
    const { x, z } = o.position
    if (x + r < box.minX || x - r > box.maxX || z + r < box.minZ || z - r > box.maxZ) return false
    return solidFootprints(o).some((f) => polygonsOverlap(f, a.outline))
  })
}

/** What stops area `a` lying where it is; empty means it can. `ignoreId` skips the area being changed. */
export function areaConflicts(design: Design, edges: DerivedEdges, a: Area, ignoreId?: string): AreaConflict[] {
  if (!isSimplePolygon(a.outline)) return ['invalid-shape']
  const found: AreaConflict[] = []
  if (!polygonWithin(a.outline, design.boundary)) found.push('outside-plot')
  found.push(...terrainConflicts(design, flightFootprints(edges), a.outline))
  if (overlappedArea(design.areas, a, ignoreId) !== undefined) found.push('area')
  if (pondUnder(design.ponds, a) !== undefined) found.push('pond')
  if (itemUnder(design.objects, a) !== undefined) found.push('item')
  return found
}

/** The refusal notice for conflict `c` of area `a`, naming what it overlaps. */
export function areaConflictMessage(design: Design, a: Area, c: AreaConflict, ignoreId?: string): string {
  switch (c) {
    case 'invalid-shape':
      return 'That area is not a valid shape.'
    case 'outside-plot':
      return 'That area is outside the plot.'
    case 'level':
      return 'That area crosses the edge of a terrace.'
    case 'flight':
      return 'That area is on a flight of steps.'
    case 'area':
      return `That area overlaps ${overlappedArea(design.areas, a, ignoreId)?.name ?? 'another area'}.`
    case 'pond':
      return `That area overlaps ${pondUnder(design.ponds, a)?.name ?? 'a pond'}. Only decking can go over water.`
    case 'item':
      return `That raised bed would be under ${itemUnder(design.objects, a)?.name ?? 'an item'}.`
  }
}

/** Ids of the areas that cross a terrace edge or lie on steps, e.g. after a terrace edit. */
export function areasInTheWay(ground: Ground, edges: DerivedEdges): string[] {
  const flights = flightFootprints(edges)
  return ground.areas.filter((a) => terrainConflicts(ground, flights, a.outline).length > 0).map((a) => a.id)
}

/** Areas that are no longer wholly inside the boundary. */
export function areasOutside(boundary: Point[], areas: Area[]): Area[] {
  return areas.filter((a) => !polygonWithin(a.outline, boundary))
}

export type AreaMove =
  | { ok: true; areas: Area[]; objects: GardenObject[] }
  | { ok: false; area: Area; conflict: AreaConflict }
  | { ok: false; plant: GardenObject; conflict: Conflict }

/**
 * Area `a` moved by `delta`, taking the plants inside it along if it is a bed. Refused when the area gains a conflict,
 * or when any plant would.
 */
export function moveAreaBy(design: Design, edges: DerivedEdges, a: Area, delta: Point): AreaMove {
  const moved = { ...a, outline: movedOutline(a.outline, delta) }
  const before = areaConflicts(design, edges, a, a.id)
  const conflict = areaConflicts(design, edges, moved, a.id).find((c) => !before.includes(c))
  if (conflict !== undefined) return { ok: false, area: moved, conflict }

  const areas = design.areas.map((x) => (x.id === a.id ? moved : x))
  if (!isBed(a.type)) return { ok: true, areas, objects: design.objects }
  const riders = new Set(
    design.objects.filter((o) => o.kind === 'plant' && pointInPolygon(o.position, a.outline) === 'inside').map((o) => o.id)
  )
  if (riders.size === 0) return { ok: true, areas, objects: design.objects }
  const objects = design.objects.map((o) =>
    riders.has(o.id) ? { ...o, position: { x: o.position.x + delta.x, z: o.position.z + delta.z } } : o
  )
  const after: Design = { ...design, areas, objects }
  const footprints = footprintsOf(design, edges)
  for (let i = 0; i < objects.length; i++) {
    if (!riders.has(objects[i].id)) continue
    const was = conflicts(design, edges, design.objects[i], objects[i].id, footprints)
    const now = conflicts(after, edges, objects[i], objects[i].id, footprints)
    if (!noWorse(was, now)) return { ok: false, plant: objects[i], conflict: now.find((c) => !was.includes(c))! }
  }
  return { ok: true, areas, objects }
}
