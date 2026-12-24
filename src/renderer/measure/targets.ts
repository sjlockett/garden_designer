import { areaBase, areaEdgeHeight } from '../areas/heights'
import { houseWall } from '../house/house'
import { lineShapesFor } from '../lines/path'
import { itemLayout, plantBaseHeight } from '../objects/ground'
import { ITEM_SPECS, overallFootprint } from '../objects/items'
import type { Point } from '../plot/geometry'
import { pondShape } from '../ponds/shape'
import type { DerivedEdges } from '../terrain/edges'
import { existingHeightAt, heightAt } from '../terrain/height'
import type { Design } from '../terrain/types'
import type { TapePoint } from './tape'

/** Something the tape can catch: seen at `at`, measured from `from` (the foot of a shed whose roof was pointed at). */
export type Target = { at: TapePoint; from: TapePoint }
export type Targets = { corners: Target[]; edges: [Target, Target][] }

/** Everything the tape snaps to: corners and edges of what is in the design, and the centres of plants and round items. */
export function snapTargets(design: Design, edges: DerivedEdges): Targets {
  const out: Targets = { corners: [], edges: [] }

  /** A closed outline standing at `y`, seen `lift` above it. */
  const add = (poly: Point[], y: (p: Point) => number, lift = 0): void => {
    const targets = poly.map((p): Target => {
      const h = y(p)
      return { at: { x: p.x, y: h + lift, z: p.z }, from: { x: p.x, y: h, z: p.z } }
    })
    out.corners.push(...targets)
    targets.forEach((t, i) => out.edges.push([t, targets[(i + 1) % targets.length]]))
  }
  const addSpot = ({ x, z }: Point, y: number): void => {
    const p = { x, y, z }
    out.corners.push({ at: p, from: p })
  }
  const ground = (p: Point): number => heightAt(design, p)

  add(design.boundary, ground)

  const { left, right, outward } = houseWall(design.boundary, design.house)
  const { depth, height } = design.house
  const back = (p: Point): Point => ({ x: p.x + outward.x * depth, z: p.z + outward.z * depth })
  const house = [left, right, back(right), back(left)]
  const natural = (p: Point): number => existingHeightAt(design, p)
  add(house, natural)
  // The roof is level, `height` above the back door.
  for (const p of house) {
    const y = natural(p)
    out.corners.push({ at: { ...p, y: height }, from: { ...p, y } })
  }

  for (const t of design.terraces) add(t.outline, () => t.height)
  for (const a of design.areas) {
    const base = areaBase(design, edges, a.outline)
    add(a.outline, (p) => areaEdgeHeight(base, a, p))
  }
  for (const pond of design.ponds) {
    const s = pondShape(design, edges, pond)
    add(pond.outline, s.groundAt)
    add(s.surround, s.groundAt)
  }
  for (const s of lineShapesFor(design)) add(s.poly, ground)
  for (const o of design.objects) {
    if (o.kind === 'plant') {
      addSpot(o.position, plantBaseHeight(design, edges, o))
      continue
    }
    const { baseY } = itemLayout(design, edges, o)
    const poly = overallFootprint(o)
    if (ITEM_SPECS[o.type].round) addSpot(o.position, baseY)
    else add(poly, () => baseY)
    add(poly, () => baseY, o.height)
  }
  return out
}
