import { bounds, isSimplePolygon, pointInPolygon, polygonsOverlap, polygonWithin, type Point } from '../plot/geometry'
import { movedOutline } from '../areas/areas'
import type { Area } from '../areas/types'
import { lineShapesFor } from '../lines/path'
import type { Line } from '../lines/types'
import { solidFootprints } from '../objects/items'
import { isPondPlant } from '../objects/plant'
import type { GardenObject, Plant } from '../objects/types'
import { flightFootprints, wallFootprints, type DerivedEdges } from '../terrain/edges'
import type { Design, Ground } from '../terrain/types'
import { edgingFits, onDeck, pondPlantConflict, pondShape, surroundOf } from './shape'
import type { Pond } from './types'

/** In the order they are reported. */
export type PondConflict = 'invalid-shape' | 'edging' | 'outside-plot' | 'level' | 'flight' | 'wall' | 'pond' | 'area' | 'line' | 'object'

type Named = { name: string }

const pondUnder = (design: Design, poly: Point[], ignoreId?: string): Pond | undefined =>
  design.ponds.find((o) => o.id !== ignoreId && polygonsOverlap(poly, surroundOf(o)))

const areaUnder = (design: Design, poly: Point[]): Area | undefined =>
  design.areas.find((a) => a.type !== 'decking' && polygonsOverlap(poly, a.outline))

const lineUnder = (design: Design, poly: Point[]): Line | undefined =>
  lineShapesFor(design).find((s) => polygonsOverlap(poly, s.poly) && !onDeck(design, s.poly))?.line

/** The first item, or plant that isn't a pond plant, that the pond would be under. What stands on a deck may stay. */
function objectOver(design: Design, poly: Point[]): GardenObject | undefined {
  const box = bounds(poly)
  return design.objects.find((o) => {
    const { x, z } = o.position
    const r = o.kind === 'item' ? Math.hypot(o.width, o.depth) / 2 : 0
    if (x + r < box.minX || x - r > box.maxX || z + r < box.minZ || z - r > box.maxZ) return false
    if (o.kind === 'item') return solidFootprints(o).some((f) => polygonsOverlap(f, poly) && !onDeck(design, f))
    return !isPondPlant(o.form) && pointInPolygon(o.position, poly) !== 'outside' && !onDeck(design, [o.position])
  })
}

/** What stops a pond being where it is; empty means it can. `ignoreId` skips the pond being changed. */
export function pondConflicts(design: Design, edges: DerivedEdges, pond: Pond, ignoreId?: string): PondConflict[] {
  if (!isSimplePolygon(pond.outline)) return ['invalid-shape']
  if (!edgingFits(pond)) return ['edging']
  const poly = surroundOf(pond)
  const found: PondConflict[] = []
  if (!polygonWithin(poly, design.boundary)) found.push('outside-plot')
  const { terraces } = design
  if (pondShape(design, edges, pond).terraceId === null && terraces.some((t) => polygonsOverlap(poly, t.outline))) found.push('level')
  if (flightFootprints(edges).some((f) => polygonsOverlap(poly, f))) found.push('flight')
  if (wallFootprints(design, edges).some((w) => polygonsOverlap(poly, w))) found.push('wall')
  if (pondUnder(design, poly, ignoreId) !== undefined) found.push('pond')
  if (areaUnder(design, poly) !== undefined) found.push('area')
  if (lineUnder(design, poly) !== undefined) found.push('line')
  if (objectOver(design, poly) !== undefined) found.push('object')
  return found
}

export function pondConflictMessage(design: Design, pond: Pond, c: PondConflict, ignoreId?: string): string {
  const poly = surroundOf(pond)
  const overlaps = (x: Named | undefined): string => `That pond or its edging would overlap ${x?.name ?? 'something else'}.`
  switch (c) {
    case 'invalid-shape':
      return 'That pond is not a valid shape.'
    case 'edging':
      return 'That pond’s edging would overlap itself. Make the gap wider, or use a narrower edging.'
    case 'outside-plot':
      return 'That pond or its edging goes outside the plot.'
    case 'level':
      return 'That pond or its edging crosses the edge of a terrace.'
    case 'flight':
      return 'That pond or its edging is on a flight of steps.'
    case 'wall':
      return 'That pond or its edging is on a retaining wall.'
    case 'pond':
      return overlaps(pondUnder(design, poly, ignoreId))
    case 'area':
      return overlaps(areaUnder(design, poly))
    case 'line':
      return overlaps(lineUnder(design, poly))
    case 'object':
      return overlaps(objectOver(design, poly))
  }
}

/** The reeds and lilies in a pond. */
export function plantsIn(pond: Pond, objects: GardenObject[]): Plant[] {
  return objects.filter((o): o is Plant => o.kind === 'plant' && isPondPlant(o.form) && pointInPolygon(o.position, pond.outline) === 'inside')
}

/** Why `after` can't replace `before`: a plant growing in it would newly be dry or too deep. Null when it can. */
export function plantsLost(design: Design, edges: DerivedEdges, before: Pond, after: Pond): string | null {
  const next = { ...design, ponds: design.ponds.map((o) => (o.id === before.id ? after : o)) }
  for (const p of plantsIn(before, design.objects)) {
    const c = pondPlantConflict(next, edges, p)
    if (c === null || c === pondPlantConflict(design, edges, p)) continue
    return c === 'dry' ? `${p.name} would be out of the water.` : `${p.name} would be in water too deep for reeds.`
  }
  return null
}

/** The design's ponds and objects with `pond` and the plants in it moved by `delta`. */
export function movedPond(design: Design, pond: Pond, delta: Point): Pick<Design, 'ponds' | 'objects'> {
  const riders = new Set(plantsIn(pond, design.objects).map((p) => p.id))
  return {
    ponds: design.ponds.map((o) => (o.id === pond.id ? { ...o, outline: movedOutline(o.outline, delta) } : o)),
    objects:
      riders.size === 0
        ? design.objects
        : design.objects.map((o) => (riders.has(o.id) ? { ...o, position: { x: o.position.x + delta.x, z: o.position.z + delta.z } } : o))
  }
}

/** Ids of the ponds a terrain change has left across a terrace edge, on a wall or on steps. */
export function pondsInTheWay(ground: Omit<Ground, 'areas'>, edges: DerivedEdges): string[] {
  return ground.ponds.filter((o) => pondShape(ground, edges, o).flagged).map((o) => o.id)
}

/** Ponds that are no longer, with their edging, wholly inside the boundary. */
export function pondsOutside(boundary: Point[], ponds: Pond[]): Pond[] {
  return ponds.filter((o) => !polygonWithin(surroundOf(o), boundary))
}
