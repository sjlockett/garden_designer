import { pointInPolygon, polygonsOverlap, polygonWithin, type Point } from '../plot/geometry'
import { flightFootprints, wallFootprints, type DerivedEdges } from '../terrain/edges'
import type { Design, Ground, Terrain } from '../terrain/types'
import { lineShapesFor } from '../lines/path'
import { nearPond, overWater, pondPlantConflict } from '../ponds/shape'
import { ITEM_SPECS, overallFootprint, solidFootprints } from './items'
import { isPondPlant } from './plant'
import type { GardenObject, Item, ItemType } from './types'

export type Conflict = 'outside-plot' | 'wall' | 'flight' | 'bed' | 'pond' | 'dry' | 'deep' | 'line' | 'item' | 'plant'

const ORDER: Conflict[] = ['outside-plot', 'wall', 'flight', 'bed', 'pond', 'dry', 'deep', 'line', 'item', 'plant']
const SEARCH_RADIUS = 5
const MIN_OFFSET = 0.5

const touches = (p: Point, poly: Point[]): boolean => pointInPolygon(p, poly) !== 'outside'

type Box = { minX: number; maxX: number; minZ: number; maxZ: number }
/** A footprint polygon with its bounding box, so most polygons are skipped by a cheap box test. */
type Shape = { poly: Point[]; box: Box }

/** Wall and step-flight footprints of a design, built once and shared between many placement checks. */
export type Footprints = { walls: Shape[]; flights: Shape[] }

/** Boxes are grown by this much so the box test never skips a polygon the exact (tolerant) tests would hit. */
const BOX_MARGIN = 1e-3

function boxOf(pts: Point[]): Box {
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (const p of pts) {
    minX = Math.min(minX, p.x)
    maxX = Math.max(maxX, p.x)
    minZ = Math.min(minZ, p.z)
    maxZ = Math.max(maxZ, p.z)
  }
  return { minX: minX - BOX_MARGIN, maxX: maxX + BOX_MARGIN, minZ: minZ - BOX_MARGIN, maxZ: maxZ + BOX_MARGIN }
}

const inBox = (p: Point, b: Box): boolean => p.x >= b.minX && p.x <= b.maxX && p.z >= b.minZ && p.z <= b.maxZ
const boxesMeet = (a: Box, b: Box): boolean => a.minX <= b.maxX && b.minX <= a.maxX && a.minZ <= b.maxZ && b.minZ <= a.maxZ
const shape = (poly: Point[]): Shape => ({ poly, box: boxOf(poly) })

export function footprintsOf(design: Terrain, edges: DerivedEdges): Footprints {
  return { walls: wallFootprints(design, edges).map(shape), flights: flightFootprints(edges).map(shape) }
}

/** An item with its solid and overall footprints built once, for many placement checks. */
type Placed = { item: Item; solids: Shape[]; overall: Shape }

const placed = (item: Item): Placed => ({
  item,
  solids: solidFootprints(item).map(shape),
  overall: shape(overallFootprint(item))
})

/**
 * A box around everything the item covers, from its position and size alone (no footprint built): the
 * width x depth rectangle, and the parasol's width-wide circle, both fit within hypot(width, depth) / 2 of the centre.
 */
function reachOf(i: Item): Box {
  const r = Math.hypot(i.width, i.depth) / 2 + BOX_MARGIN
  return { minX: i.position.x - r, maxX: i.position.x + r, minZ: i.position.z - r, maxZ: i.position.z + r }
}

/** True when any polygon of `as` overlaps any of `bs` (touching is not overlapping). */
const shapesOverlap = (as: Shape[], bs: Shape[]): boolean =>
  as.some((f) => bs.some((g) => boxesMeet(f.box, g.box) && polygonsOverlap(f.poly, g.poly)))

/** True when the point touches any of the shapes. */
const touchesAny = (p: Point, shapes: Shape[]): boolean =>
  shapes.some((s) => inBox(p, s.box) && touches(p, s.poly))

/** A chair tucks under a table, and a parasol pole goes through one. */
const tucksUnder = (a: Item, b: Item): boolean => (a.type === 'chair' || a.type === 'parasol') && b.type === 'table'

/** A pergola keeps every structure, another pergola too, out of its whole outline. */
const pergolaAndStructure = (a: Item, b: Item): boolean => a.type === 'pergola' && ITEM_SPECS[b.type].group === 'structure'

function placedClash(a: Placed, b: Placed): boolean {
  if (tucksUnder(a.item, b.item) || tucksUnder(b.item, a.item)) return false
  if (pergolaAndStructure(a.item, b.item) || pergolaAndStructure(b.item, a.item)) return shapesOverlap([a.overall], [b.overall])
  return shapesOverlap(a.solids, b.solids)
}

/**
 * True when items `a` and `b` may not stand where they are together: their solid footprints overlap, except a chair
 * or parasol with a table (never a clash), and a pergola with a structure (a clash when their outlines overlap).
 */
export function itemsClash(a: Item, b: Item): boolean {
  return placedClash(placed(a), placed(b))
}

/** The wall and flight conflicts of `o` (plants may stand on steps, so they only meet walls); `mine` is `o` placed. */
function terrainConflicts(o: GardenObject, { walls, flights }: Footprints, found: Set<Conflict>, mine?: Placed): void {
  if (o.kind === 'plant') {
    const at = boxOf([o.position])
    if (walls.some((w) => boxesMeet(at, w.box) && touches(o.position, w.poly))) found.add('wall')
    return
  }
  const { solids } = mine ?? placed(o)
  if (shapesOverlap(solids, walls)) found.add('wall')
  if (shapesOverlap(solids, flights)) found.add('flight')
}

/** What keeps `o` from standing where the ponds are; pond plants need the water that everything else keeps off. */
function pondConflicts(ground: Ground, edges: DerivedEdges, o: GardenObject, found: Set<Conflict>, mine?: Placed): void {
  if (o.kind === 'plant' && isPondPlant(o.form)) {
    const c = pondPlantConflict(ground, edges, o)
    if (c !== null) found.add(c)
  } else if (nearPond(ground.ponds, o.kind === 'item' ? reachOf(o) : boxOf([o.position]))) {
    const polys = o.kind === 'plant' ? [[o.position]] : (mine ?? placed(o)).solids.map((s) => s.poly)
    if (polys.some((poly) => overWater(ground, poly))) found.add('pond')
  }
}

/** The first other item that `o` overlaps (a plant by its centre on solid parts, an item by itemsClash), if any. */
function overlappedItem(others: GardenObject[], o: GardenObject, mine?: Placed): Item | undefined {
  if (o.kind === 'plant') {
    const p = o.position
    return others.find((x): x is Item => x.kind === 'item' && inBox(p, reachOf(x)) && touchesAny(p, placed(x).solids))
  }
  const me = mine ?? placed(o)
  return others.find((x): x is Item => x.kind === 'item' && boxesMeet(me.overall.box, reachOf(x)) && placedClash(me, placed(x)))
}

/** The type of the item `o` would overlap where it stands, for the conflict message. `ignoreId` skips the moved object. */
export function overlappedItemType(design: Design, o: GardenObject, ignoreId?: string): ItemType | undefined {
  return overlappedItem(
    design.objects.filter((x) => x.id !== ignoreId),
    o
  )?.type
}

/**
 * What stops `o` standing where it is; empty means it can stay. `ignoreId` skips the object being moved.
 * Pass `footprints` (from footprintsOf) when checking many spots against one design, to build them once.
 */
export function conflicts(
  design: Design,
  edges: DerivedEdges,
  o: GardenObject,
  ignoreId?: string,
  footprints: Footprints = footprintsOf(design, edges)
): Conflict[] {
  const found = new Set<Conflict>()
  const others = design.objects.filter((x) => x.id !== ignoreId)
  const mine = o.kind === 'item' ? placed(o) : undefined
  terrainConflicts(o, footprints, found, mine)

  if (mine === undefined) {
    if (pointInPolygon(o.position, design.boundary) !== 'inside') found.add('outside-plot')
  } else {
    if (!polygonWithin(mine.overall.poly, design.boundary)) found.add('outside-plot')
    if (design.areas.some((a) => a.type === 'raised-bed' && shapesOverlap(mine.solids, [shape(a.outline)]))) found.add('bed')
    if (others.some((x) => x.kind === 'plant' && touchesAny(x.position, mine.solids))) found.add('plant')
  }
  pondConflicts(design, edges, o, found, mine)
  const lines = lineShapesFor(design)
  if (mine === undefined ? touchesAny(o.position, lines) : shapesOverlap(mine.solids, lines)) found.add('line')
  if (overlappedItem(others, o, mine) !== undefined) found.add('item')
  return ORDER.filter((c) => found.has(c))
}

/** True when `after` adds no conflict that `before` did not already have. */
export function noWorse<C>(before: C[], after: C[]): boolean {
  return after.every((c) => before.includes(c))
}

/**
 * Ids of objects standing on a wall or step flight, e.g. after a terrace edit, or over water, e.g. after a deck is
 * removed. Each object is tested against the footprints and ponds only, never against the other objects.
 */
export function objectsInTheWay(design: Omit<Design, 'lines'>, edges: DerivedEdges): string[] {
  const footprints = footprintsOf(design, edges)
  if (footprints.walls.length === 0 && footprints.flights.length === 0 && design.ponds.length === 0) return []
  return design.objects
    .filter((o) => {
      const found = new Set<Conflict>()
      terrainConflicts(o, footprints, found)
      pondConflicts(design, edges, o, found)
      return found.size > 0
    })
    .map((o) => o.id)
}

/** Objects that break the outside-plot rule alone, e.g. after the boundary changes. */
export function objectsOutside(boundary: Point[], objects: GardenObject[]): GardenObject[] {
  return objects.filter((o) =>
    o.kind === 'plant' ? pointInPolygon(o.position, boundary) !== 'inside' : !polygonWithin(overallFootprint(o), boundary)
  )
}

/**
 * The refusal notice for `c`; an 'item' conflict names the overlapped item's type, so it must be passed
 * (`conflictMessage('item')` is a type error). Pass overlappedItemType(...) whenever `c` may be 'item'.
 */
export function conflictMessage(c: Exclude<Conflict, 'item'>): string
export function conflictMessage(c: Conflict, itemType: ItemType | undefined): string
export function conflictMessage(c: Conflict, itemType?: ItemType): string {
  switch (c) {
    case 'outside-plot':
      return 'That spot is outside the plot.'
    case 'wall':
      return 'That spot is on a retaining wall.'
    case 'flight':
      return 'That spot is on a flight of steps.'
    case 'bed':
      return 'That spot is in a raised bed.'
    case 'pond':
      return 'That spot is in a pond or on its edging.'
    case 'dry':
      return 'Reeds and water lilies only go in a pond.'
    case 'deep':
      return 'The water is too deep for reeds there. They grow on a pond’s shelf or in shallow water.'
    case 'line':
      return 'That spot is on a fence, wall or hedge.'
    case 'item':
      // overlappedItemType names the item whenever conflicts() finds 'item' (both use overlappedItem); the fallback is defensive
      return itemType === undefined ? 'That spot overlaps an item.' : `That spot overlaps a ${ITEM_SPECS[itemType].label.toLowerCase()}.`
    case 'plant':
      return 'That spot is on a plant.'
  }
}

/** The nearest conflict-free spot for a copy of `o`: first (+d, +d), then grid spots by distance, within 5 m. */
export function duplicateSpot(design: Design, edges: DerivedEdges, o: GardenObject, snapStep: number): Point | null {
  const footprints = footprintsOf(design, edges)
  const at = (d: Point): Point => ({ x: o.position.x + d.x, z: o.position.z + d.z })
  const found = nearestFree(snapStep, (d) => conflicts(design, edges, { ...o, position: at(d) }, undefined, footprints).length === 0)
  return found && at(found)
}

/**
 * The offset for a copy that `free` accepts: first (+d, +d), where d is the snap step but at least 0.5 m, then grid
 * offsets by distance, within 5 m plus `reach`.
 */
export function nearestFree(snapStep: number, free: (delta: Point) => boolean, reach = 0): Point | null {
  const d = Math.max(snapStep, MIN_OFFSET)
  const radius = SEARCH_RADIUS + reach
  const n = Math.floor(radius / d + 1e-9)
  const grid: [number, number][] = []
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) {
      if ((i === 0 && j === 0) || (i === 1 && j === 1)) continue
      if (Math.hypot(i, j) * d <= radius + 1e-9) grid.push([i, j])
    }
  }
  grid.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]))
  for (const [i, j] of [[1, 1], ...grid]) {
    const delta = { x: i * d, z: j * d }
    if (free(delta)) return delta
  }
  return null
}
