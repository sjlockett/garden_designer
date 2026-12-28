import { lineShapesFor } from '../lines/path'
import { ITEM_SPECS, itemAlong, overallFootprint, solidFootprints } from '../objects/items'
import { canTurn, flatOutline, isFlat, plantBlocks, plantCrownRadius, plantDepth } from '../objects/plant'
import type { GardenObject } from '../objects/types'
import { bounds, distanceToSegment, pointInPolygon, polygonsOverlap, polygonWithin, type Bounds, type Point } from '../plot/geometry'
import { surroundOf } from '../ponds/shape'
import { flightFootprints, wallFootprints, type DerivedEdges } from '../terrain/edges'
import type { Design } from '../terrain/types'

/** The way from one side of an object to the first thing straight ahead. */
export type Gap = { from: Point; to: Point; distance: number }

/** Something a gap ends at. An object inside a `holds` outline measures to its edge from within. */
type Barrier = { poly: Point[]; box: Bounds; holds: boolean } | { centre: Point; radius: number }

/** Everything gaps are measured to, besides the plot boundary, for an object `id` that is being moved. */
export function barriersFor(design: Design, edges: DerivedEdges, id: string): Barrier[] {
  const out: Barrier[] = []
  const add = (poly: Point[], holds = false): void => void out.push({ poly, box: bounds(poly), holds })
  wallFootprints(design, edges).forEach((w) => add(w))
  flightFootprints(edges).forEach((f) => add(f))
  lineShapesFor(design).forEach((s) => add(s.poly))
  for (const a of design.areas) if (a.type === 'raised-bed') add(a.outline, true)
  for (const p of design.ponds) {
    add(surroundOf(p))
    add(p.outline, true)
  }
  for (const o of design.objects) {
    if (o.id === id) continue
    if (o.kind === 'item') solidFootprints(o).forEach((f) => add(f))
    else if (plantBlocks(o) && isFlat(o)) add(flatOutline(o))
    else if (plantBlocks(o)) out.push({ centre: o.position, radius: plantCrownRadius(o) })
  }
  return out
}

/** Touching counts as clear, so things side by side don't block the view past each other. */
const TOUCH = 1e-6

/** The gap on each of the object's four sides; a side with nothing ahead has none. */
export function gapsAround(o: GardenObject, boundary: Point[], barriers: Barrier[]): Gap[] {
  const round = o.kind === 'plant' ? !isFlat(o) : ITEM_SPECS[o.type].round === true
  const along = canTurn(o) ? itemAlong({ rotation: o.rotation ?? 0 }) : { x: 1, z: 0 }
  const across = { x: -along.z, z: along.x }
  const hu = (o.kind === 'plant' ? o.spread : o.width) / 2
  const hv = (o.kind === 'plant' ? plantDepth(o) : o.depth) / 2
  const c = o.position
  const own = round ? null : o.kind === 'plant' ? flatOutline(o) : overallFootprint(o)

  const seen = barriers.filter((b) => {
    if ('centre' in b) {
      const d = Math.hypot(b.centre.x - c.x, b.centre.z - c.z)
      return own === null ? d >= b.radius + hu : d >= b.radius && !touchesDisc(own, b.centre, b.radius)
    }
    const reach = Math.hypot(hu, hv)
    const { box } = b
    if (box.minX > c.x + reach || box.maxX < c.x - reach || box.minZ > c.z + reach || box.maxZ < c.z - reach) return true
    if (own === null) return pointInPolygon(c, b.poly) === 'inside' ? b.holds : !touchesDisc(b.poly, c, hu)
    return polygonsOverlap(own, b.poly) ? b.holds && polygonWithin(own, b.poly) : true
  })

  return [
    { u: along, v: across, face: hu, half: hv },
    { u: { x: -along.x, z: -along.z }, v: across, face: hu, half: hv },
    { u: across, v: along, face: hv, half: hu },
    { u: { x: -across.x, z: -across.z }, v: along, face: hv, half: hu }
  ].flatMap(({ u, v, face, half }) => {
    /** Looking out over the whole side; round things look straight out from the middle. */
    const w = round ? 0 : Math.max(0, half - TOUCH)
    const local = (p: Point) => ({ u: (p.x - c.x) * u.x + (p.z - c.z) * u.z, v: (p.x - c.x) * v.x + (p.z - c.z) * v.z })
    let best: { u: number; v: number } | null = null
    const offer = (hit: { u: number; v: number } | null): void => {
      if (hit === null) return
      const nearer = best === null || hit.u < best.u - TOUCH || (hit.u < best.u + TOUCH && Math.abs(hit.v) < Math.abs(best.v))
      if (nearer) best = hit
    }
    const offerOutline = (poly: Point[]): void => {
      const at = poly.map(local)
      at.forEach((p, i) => offer(firstAhead(p, at[(i + 1) % at.length], face - TOUCH, w)))
    }
    offerOutline(boundary)
    for (const b of seen) {
      if (!('centre' in b)) {
        offerOutline(b.poly)
        continue
      }
      const at = local(b.centre)
      const side = Math.max(-w, Math.min(w, at.v))
      const off = Math.abs(at.v - side)
      if (at.u > 0 && off < b.radius) offer({ u: at.u - Math.sqrt(b.radius ** 2 - off ** 2), v: side })
    }
    if (best === null) return []
    const hit: { u: number; v: number } = best
    const world = (a: number): Point => ({ x: c.x + u.x * a + v.x * hit.v, z: c.z + u.z * a + v.z * hit.v })
    const end = Math.max(face, hit.u)
    return [{ from: world(face), to: world(end), distance: end - face }]
  })
}

const touchesDisc = (poly: Point[], centre: Point, radius: number): boolean =>
  pointInPolygon(centre, poly) !== 'outside' || poly.some((a, i) => distanceToSegment(centre, a, poly[(i + 1) % poly.length]) < radius - TOUCH)

/** The nearest part of p–q with u of at least `from` and |v| at most `w`; of equally near parts, the one nearest v = 0. */
function firstAhead(p: { u: number; v: number }, q: { u: number; v: number }, from: number, w: number): { u: number; v: number } | null {
  let t0 = 0
  let t1 = 1
  /** Keep the part of the edge where a + (b - a)t >= 0. */
  const keep = (a: number, b: number): void => {
    if (a < 0 && b < 0) t1 = -1
    else if (a < 0) t0 = Math.max(t0, a / (a - b))
    else if (b < 0) t1 = Math.min(t1, a / (a - b))
  }
  keep(p.u - from, q.u - from)
  keep(w - p.v, w - q.v)
  keep(p.v + w, q.v + w)
  if (t0 > t1) return null
  const at = (t: number) => ({ u: p.u + (q.u - p.u) * t, v: p.v + (q.v - p.v) * t })
  const a = at(t0)
  const b = at(t1)
  if (Math.abs(a.u - b.u) > TOUCH) return a.u < b.u ? a : b
  // The edge is parallel to the side.
  return { u: a.u, v: Math.max(Math.min(a.v, b.v), Math.min(Math.max(a.v, b.v), 0)) }
}
