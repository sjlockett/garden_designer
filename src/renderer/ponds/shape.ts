import { areaBase } from '../areas/heights'
import {
  bounds,
  distanceToSegment,
  isSimplePolygon,
  mitredInset,
  pointInPolygon,
  polygonArea,
  polygonsOverlap,
  polygonWithin,
  type Bounds,
  type Point
} from '../plot/geometry'
import type { Plant } from '../objects/types'
import { wallFootprints, type DerivedEdges } from '../terrain/edges'
import type { Ground, Terrain } from '../terrain/types'
import { edgingWidth } from './ponds'
import type { Pond } from './types'

/** The water lies this far below the lowest edge. */
export const WATER_DROP = 0.05
/** The planting shelf: how far below the lowest edge, and how wide. Ponds shallower than MIN_SHELVED have none. */
const SHELF_DEPTH = 0.25
const SHELF_WIDTH = 0.3
const MIN_SHELVED = 0.4
/** The side above the shelf leans in by this much, and below it by this much for each metre down. */
const BANK = 0.05
const LEAN = 0.2
/** Reeds grow in water up to this deep. */
export const REED_WATER = 0.4

/** One level loop of a pond's sides. */
export type Ring = { poly: Point[]; y: number }

export type PondShape = {
  pond: Pond
  /** The outline with its edging. */
  surround: Point[]
  box: Bounds
  /** True when the pond isn't on one level, clear of walls and steps, after a terrain change. It isn't dug then. */
  flagged: boolean
  /** The terrace the pond is dug into, or null for the open slope. */
  terraceId: string | null
  /** The ground at the pond's edge. */
  groundAt(p: Point): number
  water: number
  /** The sides from the foot of the bank down to the floor, which fills the last ring. */
  rings: Ring[]
  /** The pond's floor, shelf or side under p, which must be inside the outline. */
  floorAt(p: Point): number
}

/** `outline` moved in (or out, if `t` is negative) by `t`; null if it folds over itself. */
function offset(outline: Point[], t: number): Point[] | null {
  const moved = mitredInset(outline, t)
  const n = outline.length
  const kept = outline.every((a, i) => {
    const b = outline[(i + 1) % n]
    const c = moved[i]
    const d = moved[(i + 1) % n]
    return (b.x - a.x) * (d.x - c.x) + (b.z - a.z) * (d.z - c.z) > 0
  })
  if (!kept || !isSimplePolygon(moved)) return null
  return (t > 0 ? polygonWithin(moved, outline) : polygonWithin(outline, moved)) ? moved : null
}

const surrounds = new WeakMap<Pond, { poly: Point[] | null; box: Bounds }>()

function surround(pond: Pond): { poly: Point[] | null; box: Bounds } {
  let s = surrounds.get(pond)
  if (s === undefined) {
    const poly = offset(pond.outline, -edgingWidth(pond))
    s = { poly, box: bounds(poly ?? pond.outline) }
    surrounds.set(pond, s)
  }
  return s
}

/** True when the edging fits round the outline without meeting itself across a narrow gap. */
export const edgingFits = (pond: Pond): boolean => surround(pond).poly !== null

/** The outline with its edging round it. */
export const surroundOf = (pond: Pond): Point[] => surround(pond).poly ?? pond.outline

/** The sides of a pond `depth` deep below `lowest`: with a shelf if there is room for one, else upright. */
function ringsOf({ outline, depth }: Pond, lowest: number): { rings: Ring[]; shelved: boolean } {
  const bottom = lowest - depth
  const upright = { rings: [{ poly: outline, y: bottom }], shelved: false }
  if (depth < MIN_SHELVED) return upright
  const outer = offset(outline, BANK)
  const inner = offset(outline, BANK + SHELF_WIDTH)
  const floor = offset(outline, BANK + SHELF_WIDTH + LEAN * (depth - SHELF_DEPTH))
  if (outer === null || inner === null || floor === null) return upright
  const shelf = lowest - SHELF_DEPTH
  return { rings: [{ poly: outer, y: shelf }, { poly: inner, y: shelf }, { poly: floor, y: bottom }], shelved: true }
}

/** How far p is from the outline of `poly`. */
const distanceToOutline = (p: Point, poly: Point[]): number =>
  Math.min(...poly.map((a, i) => distanceToSegment(p, a, poly[(i + 1) % poly.length])))

const touches = (p: Point, poly: Point[]): boolean => pointInPolygon(p, poly) !== 'outside'

function makeShape(terrain: Terrain, edges: DerivedEdges, pond: Pond): PondShape {
  const poly = surroundOf(pond)
  const base = areaBase(terrain, edges, poly)
  const flagged = base.flagged || wallFootprints(terrain, edges).some((w) => polygonsOverlap(poly, w))
  const lowest = Math.min(...pond.outline.map(base.groundAt))
  const { rings, shelved } = ringsOf(pond, lowest)
  const bottom = rings[rings.length - 1].y
  const floorAt = (p: Point): number => {
    if (!shelved) return bottom
    const [, inner, floor] = rings
    if (!touches(p, inner.poly)) return inner.y
    if (touches(p, floor.poly)) return bottom
    const down = distanceToOutline(p, inner.poly) / (LEAN * (inner.y - bottom))
    return inner.y - (inner.y - bottom) * Math.min(1, down)
  }
  return {
    pond,
    surround: poly,
    box: bounds(poly),
    flagged,
    terraceId: terrain.terraces.find((t) => polygonWithin(poly, t.outline))?.id ?? null,
    groundAt: base.groundAt,
    water: lowest - WATER_DROP,
    rings,
    floorAt
  }
}

/** The water in the pond, in cubic metres. Between two rings the area changes as a square, so Simpson's rule is exact. */
export function pondVolume({ pond, rings, water }: PondShape): number {
  const lowest = water + WATER_DROP
  const mix = (a: Point[], b: Point[], t: number): Point[] => a.map((p, i) => ({ x: p.x + (b[i].x - p.x) * t, z: p.z + (b[i].z - p.z) * t }))
  // An upright side is one outline; the bank above a shelf leans in from the outline.
  const surface = mix(pond.outline, rings[0].poly, WATER_DROP / (lowest - rings[0].y))
  const loops: Ring[] = [{ poly: surface, y: water }, ...rings]
  return loops.slice(1).reduce((sum, b, i) => {
    const a = loops[i]
    return sum + ((a.y - b.y) / 6) * (polygonArea(a.poly) + 4 * polygonArea(mix(a.poly, b.poly, 0.5)) + polygonArea(b.poly))
  }, 0)
}

/** Shapes are kept per pond until the terrain (and so its edges) changes. */
const shapes = new WeakMap<Pond, { edges: DerivedEdges; shape: PondShape }>()

export function pondShape(terrain: Terrain, edges: DerivedEdges, pond: Pond): PondShape {
  const hit = shapes.get(pond)
  if (hit !== undefined && hit.edges === edges) return hit.shape
  const shape = makeShape(terrain, edges, pond)
  shapes.set(pond, { edges, shape })
  return shape
}

export const pondShapesFor = (ground: Omit<Ground, 'areas'>, edges: DerivedEdges): PondShape[] =>
  ground.ponds.map((p) => pondShape(ground, edges, p))

const inBox = (p: Point, b: Bounds): boolean => p.x >= b.minX && p.x <= b.maxX && p.z >= b.minZ && p.z <= b.maxZ

/** The dug pond whose water p is in, or null. */
export function pondAt(ground: Omit<Ground, 'areas'>, edges: DerivedEdges, p: Point): PondShape | null {
  for (const pond of ground.ponds) {
    if (!inBox(p, surround(pond).box) || !touches(p, pond.outline)) continue
    const shape = pondShape(ground, edges, pond)
    if (!shape.flagged) return shape
  }
  return null
}

/** True when box `b` meets the box round any pond: a cheap first check. */
export const nearPond = (ponds: Pond[], b: Bounds): boolean =>
  ponds.some((o) => {
    const { box } = surround(o)
    return b.minX <= box.maxX && b.maxX >= box.minX && b.minZ <= box.maxZ && b.maxZ >= box.minZ
  })

type Decked = Pick<Ground, 'areas' | 'ponds'>

/** True when one deck covers all of `poly` (or the single point given). */
export function onDeck({ areas }: Pick<Ground, 'areas'>, poly: Point[]): boolean {
  return areas.some((a) => a.type === 'decking' && (poly.length === 1 ? touches(poly[0], a.outline) : polygonWithin(poly, a.outline)))
}

/** True when `poly` (or the single point given) is over a pond or its edging, and not wholly on a deck. */
export function overWater(ground: Decked, poly: Point[]): boolean {
  if (!nearPond(ground.ponds, bounds(poly))) return false
  const meets = ground.ponds.some((pond) =>
    poly.length === 1 ? touches(poly[0], surroundOf(pond)) : polygonsOverlap(poly, surroundOf(pond))
  )
  return meets && !onDeck(ground, poly)
}

/** What stops a reed or lily growing where it is: no water, or too much. */
export function pondPlantConflict(ground: Omit<Ground, 'areas'>, edges: DerivedEdges, plant: Plant): 'dry' | 'deep' | null {
  const pond = ground.ponds.find((o) => pointInPolygon(plant.position, o.outline) === 'inside')
  if (pond === undefined) return 'dry'
  if (plant.form !== 'reeds') return null
  const { water, floorAt } = pondShape(ground, edges, pond)
  return water - floorAt(plant.position) > REED_WATER + 1e-9 ? 'deep' : null
}
