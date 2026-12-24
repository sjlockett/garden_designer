import { describe, expect, it } from 'vitest'
import { newArea } from '../areas/areas'
import { areaConflicts } from '../areas/rules'
import { lineConflicts, linesInTheWay } from '../lines/rules'
import { newLine } from '../lines/lines'
import { itemLayout, plantBaseHeight } from '../objects/ground'
import { newItem } from '../objects/items'
import { conflicts, objectsInTheWay } from '../objects/placement'
import { newPlant } from '../objects/plant'
import type { GardenObject, PlantForm } from '../objects/types'
import type { Point } from '../plot/geometry'
import { deriveEdges } from '../terrain/edges'
import { existingHeightAt } from '../terrain/height'
import type { Design } from '../terrain/types'
import { box, FLIGHT, fixtureDesign, patio, terrace } from '../walk/fixtures'
import { walkGroundAt } from '../walk/ground'
import { moveWalker } from '../walk/move'
import { obstacleGrid, walkObstacles } from '../walk/obstacles'
import { walkStart } from '../walk/start'
import { newPond } from './ponds'
import { movedPond, plantsLost, pondConflictMessage, pondConflicts, pondsInTheWay, pondsOutside } from './rules'
import { pondAt, pondShape, surroundOf } from './shape'
import type { Pond } from './types'

const pond = (outline: Point[], o: Partial<Pond> = {}): Pond => ({ ...newPond('o1', 1, outline), ...o })
const SQUARE = box(0, 0, 3, 3)
const flat = (extra: Partial<Design> = {}): Design => ({ ...fixtureDesign([]), existing: { atHouse: 0, fall: 0 }, ...extra })
const shapeOf = (d: Design, p: Pond) => pondShape(d, deriveEdges(d), p)
const plant = (form: PlantForm, x: number, z: number) => newPlant('p1', 1, { x, z }, form)

describe('shape', () => {
  it('has a shelf, then steep sides down to the floor', () => {
    const s = shapeOf(flat(), pond(SQUARE))
    expect(s.water).toBeCloseTo(-0.05, 9)
    expect(s.rings.map((r) => Number(r.y.toFixed(6)))).toEqual([-0.25, -0.25, -0.6])
    expect(s.floorAt({ x: 0.2, z: 1.5 })).toBeCloseTo(-0.25, 9)
    expect(s.floorAt({ x: 0.385, z: 1.5 })).toBeCloseTo(-0.425, 6)
    expect(s.floorAt({ x: 1.5, z: 1.5 })).toBeCloseTo(-0.6, 9)
  })

  it('shallow and narrow ponds have upright sides and no shelf', () => {
    for (const p of [pond(SQUARE, { depth: 0.3 }), pond(box(0, 0, 0.7, 3)), pond([{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 0, z: 0.8 }])]) {
      const s = shapeOf(flat(), p)
      expect(s.rings).toHaveLength(1)
      expect(s.floorAt({ x: 0.3, z: 0.2 })).toBeCloseTo(-p.depth, 9)
    }
  })

  it('an L-shaped pond keeps its shelf where every part has room', () => {
    const ell = [{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 3, z: 1.5 }, { x: 1.5, z: 1.5 }, { x: 1.5, z: 3 }, { x: 0, z: 3 }]
    for (const o of [ell, [...ell].reverse()]) expect(shapeOf(flat(), pond(o)).rings).toHaveLength(3)
  })

  it('on a slope the water is level, below the lowest edge', () => {
    const d = fixtureDesign([])
    const lowest = existingHeightAt(d, { x: 0, z: 3 })
    const s = shapeOf(d, pond(SQUARE))
    expect(s.water).toBeCloseTo(lowest - 0.05, 9)
    expect(s.floorAt({ x: 1.5, z: 1.5 })).toBeCloseTo(lowest - 0.6, 9)
    expect(s.groundAt({ x: 0, z: 0 })).toBeGreaterThan(lowest)
  })

  it('on a terrace it is dug from the terrace', () => {
    const d = fixtureDesign([terrace('t', box(-5, -4, 5, 4), 0.5)])
    expect(shapeOf(d, pond(SQUARE))).toMatchObject({ terraceId: 't', flagged: false, water: 0.45 })
  })

  it('the edging lies outside, as wide as its kind', () => {
    const width = (edging: Pond['edging']) => -Math.min(...surroundOf(pond(SQUARE, { edging })).map((p) => p.x))
    expect(width('stone')).toBeCloseTo(0.3, 9)
    expect(width('decking')).toBeCloseTo(0.5, 9)
    expect(width('liner')).toBeCloseTo(0.1, 9)
  })
})

describe('rules', () => {
  const check = (p: Pond, extra: Partial<Design> = {}) => {
    const d = flat(extra)
    return pondConflicts(d, deriveEdges(d), p)
  }

  it('keep the edging in the plot, on one level, off steps and walls', () => {
    expect(check(pond(SQUARE))).toEqual([])
    expect(check(pond(box(2, 0, 4.7, 2)))).toEqual([])
    expect(check(pond(box(2, 0, 4.8, 2)))).toEqual(['outside-plot'])
    expect(check(pond([{ x: 0, z: 0 }, { x: 2, z: 2 }, { x: 2, z: 0 }, { x: 0, z: 2 }]))).toEqual(['invalid-shape'])
    const t = [patio([FLIGHT])]
    const on = (p: Pond) => {
      const d = fixtureDesign(t)
      return pondConflicts(d, deriveEdges(d), p)
    }
    expect(on(pond(box(2, -3, 4, -1.6)))).toEqual([])
    expect(on(pond(box(2, -3, 4, -1.4)))).toEqual(['wall'])
    expect(on(pond(box(2, -2, 4, 1)))).toContain('level')
    expect(on(pond(box(-0.5, -0.6, 0.5, 1)))).toEqual(['flight'])
  })

  it('refuse a notch too narrow for the edging, and name what they overlap', () => {
    const notch = [{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 3, z: 3 }, { x: 1.7, z: 3 }, { x: 1.7, z: 1 }, { x: 1.3, z: 1 }, { x: 1.3, z: 3 }, { x: 0, z: 3 }]
    expect(check(pond(notch))).toEqual(['edging'])
    expect(check(pond(notch, { edging: 'liner' }))).toEqual([])
    const other = { ...pond(box(3.5, 0, 4.5, 3)), id: 'o2', name: 'Pond 2' }
    expect(check(pond(SQUARE), { ponds: [other] })).toEqual(['pond'])
    expect(pondConflictMessage(flat({ ponds: [other] }), pond(SQUARE), 'pond')).toBe('That pond or its edging would overlap Pond 2.')
    expect(check(pond(SQUARE), { areas: [newArea('path', 'a1', 1, box(-1, 1, 1, 2))] })).toEqual(['area'])
    expect(check(pond(SQUARE), { areas: [newArea('decking', 'a1', 1, box(-1, 1, 1, 2))] })).toEqual([])
    expect(check(pond(SQUARE), { lines: [newLine('fence', 'l1', 1, [{ x: 1, z: -1 }, { x: 1, z: 1 }], false)] })).toEqual(['line'])
    expect(check(pond(SQUARE), { objects: [plant('shrub', 1, 1)] })).toEqual(['object'])
    expect(check(pond(SQUARE), { objects: [newItem('bench', 'i1', 1, { x: 1, z: 1 })] })).toEqual(['object'])
  })

  const P1 = pond(SQUARE)
  const found = (o: GardenObject, extra: Partial<Design> = {}) => {
    const d = flat({ ponds: [P1], ...extra })
    return conflicts(d, deriveEdges(d), o)
  }
  const jetty = newArea('decking', 'a1', 1, box(-1, 0.5, 2, 2.5))

  it('land plants and items keep off the pond and its edging, except on a deck', () => {
    expect(found(plant('shrub', 1.5, 1.5))).toEqual(['pond'])
    expect(found(plant('shrub', -0.2, 1.5))).toEqual(['pond'])
    expect(found(plant('shrub', -0.4, 1.5))).toEqual([])
    const chair = newItem('chair', 'i1', 1, { x: 1, z: 1.5 })
    expect(found(chair)).toEqual(['pond'])
    expect(found(chair, { areas: [jetty] })).toEqual([])
    expect(found({ ...chair, position: { x: 2, z: 1.5 } }, { areas: [jetty] })).toEqual(['pond'])
  })

  it('reeds need shallow water and lilies any water', () => {
    expect(found(plant('lily', 1.5, 1.5))).toEqual([])
    expect(found(plant('lily', -1, 1.5))).toEqual(['dry'])
    expect(found(plant('reeds', 0.2, 1.5))).toEqual([])
    expect(found(plant('reeds', 1.5, 1.5))).toEqual(['deep'])
    expect(found(plant('reeds', 1.5, 1.5), { ponds: [{ ...P1, depth: 0.4 }] })).toEqual([])
  })

  it('only decking goes over water, and lines only on a deck', () => {
    const d = flat({ ponds: [P1] })
    const edges = deriveEdges(d)
    expect(areaConflicts(d, edges, jetty)).toEqual([])
    for (const t of ['path', 'gravel', 'border', 'raised-bed'] as const) expect(areaConflicts(d, edges, newArea(t, 'a2', 1, box(-1, 1, 1, 2)))).toEqual(['pond'])
    const rail = newLine('fence', 'l1', 1, [{ x: 0, z: 1 }, { x: 1.5, z: 1 }], false)
    expect(lineConflicts(d, edges, rail)).toEqual(['pond'])
    expect(lineConflicts({ ...d, areas: [jetty] }, edges, rail)).toEqual([])
  })

  it('taking the deck away flags what stood on it', () => {
    const chair = newItem('chair', 'i1', 1, { x: 1, z: 1.5 })
    const rail = newLine('fence', 'l1', 1, [{ x: 0, z: 1 }, { x: 1.5, z: 1 }], false)
    const d = flat({ ponds: [P1], areas: [jetty], objects: [chair, { ...plant('lily', 2.5, 1), id: 'p2' }], lines: [rail] })
    const edges = deriveEdges(d)
    expect([objectsInTheWay(d, edges), linesInTheWay(d, edges)]).toEqual([[], []])
    const bare = { ...d, areas: [] }
    expect([objectsInTheWay(bare, edges), linesInTheWay(bare, edges)]).toEqual([['i1'], ['l1']])
  })

  it('moving takes the pond plants along; an edit that strands one says which', () => {
    const lily = { ...plant('lily', 2.5, 2.5), name: 'Water lily 1' }
    const reeds = { ...plant('reeds', 0.2, 1), id: 'p2', name: 'Reeds 1' }
    const shrub = { ...plant('shrub', -1, 0), id: 'p3' }
    const d = flat({ ponds: [P1], objects: [lily, reeds, shrub] })
    const edges = deriveEdges(d)
    const moved = movedPond(d, P1, { x: 1, z: 0 })
    expect(moved.ponds[0].outline[0]).toEqual({ x: 1, z: 0 })
    expect(moved.objects.map((o) => o.position.x)).toEqual([3.5, 1.2, -1])
    expect(plantsLost(d, edges, P1, { ...P1, outline: box(0, 0, 2, 3) })).toBe('Water lily 1 would be out of the water.')
    expect(plantsLost(d, edges, P1, { ...P1, outline: box(0, 0, 3, 2.7) })).toBeNull()
    expect(plantsLost(d, edges, P1, { ...P1, outline: box(-1, 0, 3, 3) })).toBe('Reeds 1 would be in water too deep for reeds.')
  })

  it('finds ponds left outside, or across a new terrace edge, which are no longer dug', () => {
    expect(pondsOutside(box(-5, -4, 3.2, 4), [P1])).toHaveLength(1)
    const d = { ...fixtureDesign([terrace('t', box(-5, -4, 1, 4), 0.5)]), ponds: [P1] }
    const edges = deriveEdges(d)
    expect(pondsInTheWay(d, edges)).toEqual(['o1'])
    expect(pondAt(d, edges, { x: 2, z: 2 })).toBeNull()
    expect(walkGroundAt(d, edges, { x: 2, z: 2 })).toBeCloseTo(existingHeightAt(d, { x: 2, z: 2 }), 9)
  })
})

describe('heights and walking', () => {
  const P1 = pond(SQUARE)
  const jetty = newArea('decking', 'a1', 1, box(-1, 1, 2, 2))
  const make = (extra: Partial<Design> = {}) => flat({ ponds: [P1], ...extra })
  const walk = (d: Design, from: Point, by: Point) => moveWalker(from, by, obstacleGrid(walkObstacles(d, deriveEdges(d))))

  it('lilies float, reeds root in the shelf, and a chair stands on the deck', () => {
    const d = make({ areas: [jetty] })
    const edges = deriveEdges(d)
    expect(plantBaseHeight(d, edges, plant('lily', 1.5, 1.5))).toBeCloseTo(-0.05, 9)
    expect(plantBaseHeight(d, edges, plant('reeds', 0.2, 0.5))).toBeCloseTo(-0.25, 9)
    expect(itemLayout(d, edges, newItem('chair', 'i1', 1, { x: 1, z: 1.5 })).baseY).toBeCloseTo(0.1, 9)
  })

  it('the water stops the walker, who can stand on the edging', () => {
    const p = walk(make(), { x: -1, z: 1.5 }, { x: 3, z: 0 })
    expect(p.x).toBeCloseTo(-0.25, 3)
  })

  it('a jetty can be walked onto, but not off', () => {
    const d = make({ areas: [jetty] })
    const end = walk(d, { x: -1.5, z: 1.5 }, { x: 5, z: 0 })
    expect(end.x).toBeCloseTo(1.75, 2)
    expect(walkGroundAt(d, deriveEdges(d), end)).toBeCloseTo(0.1, 9)
    const side = walk(d, end, { x: 0, z: 2 })
    expect(side.z).toBeCloseTo(1.75, 2)
    // Creeping along the water's edge beside the jetty doesn't let the walker in.
    expect(walk(d, { x: -0.5, z: 0.5 }, { x: 2, z: 0.4 }).x).toBeLessThan(-0.2)
  })

  it('does not start in a pond at the back door', () => {
    const d = make({ ponds: [pond(box(-1.5, -3.6, 1.5, -1))] })
    const { position } = walkStart(d, obstacleGrid(walkObstacles(d, deriveEdges(d))))
    expect(pondAt(d, deriveEdges(d), position)).toBeNull()
  })
})
