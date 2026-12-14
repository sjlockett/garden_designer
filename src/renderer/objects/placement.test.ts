import { describe, expect, it } from 'vitest'
import { polygonsOverlap, rectangle } from '../plot/geometry'
import { deriveEdges } from '../terrain/edges'
import { box, FLIGHT, fixtureDesign, patio, terrace } from '../walk/fixtures'
import { itemCorners, newItem } from './items'
import { newPlant } from './plant'
import {
  conflictMessage,
  conflicts,
  duplicateSpot,
  itemsClash,
  noWorse,
  objectsInTheWay,
  objectsOutside,
  overlappedItemType
} from './placement'
import type { GardenObject, Item, ItemType, Plant } from './types'
import { stressDesign } from './stress'

const plantAt = (x: number, z: number, id = 'p1'): Plant => newPlant(id, 1, { x, z })
const benchAt = (x: number, z: number, id = 'i1', rotation = 0): Item => ({ ...newItem('bench', id, 1, { x, z }), rotation })
const itemAt = (type: ItemType, x: number, z: number, id = 'i1'): Item => newItem(type, id, 1, { x, z })
const withObjects = (terraces: ReturnType<typeof patio>[], objects: GardenObject[]) => ({ ...fixtureDesign(terraces), objects })

describe('conflicts', () => {
  it('plant centre on the wall is a wall conflict', () => {
    const d = fixtureDesign([patio()])
    expect(conflicts(d, deriveEdges(d), plantAt(2, -1.1))).toEqual(['wall'])
  })

  it('a plant in free ground has no conflicts', () => {
    const d = fixtureDesign([patio()])
    expect(conflicts(d, deriveEdges(d), plantAt(2, 2))).toEqual([])
  })

  it('plant crown may overhang the boundary', () => {
    const d = fixtureDesign([])
    expect(conflicts(d, deriveEdges(d), { ...plantAt(4.9, 0), spread: 2 })).toEqual([])
  })

  it('plant centre outside the boundary is outside-plot', () => {
    const d = fixtureDesign([])
    expect(conflicts(d, deriveEdges(d), plantAt(5.5, 0))).toEqual(['outside-plot'])
  })

  it('bench snapped across the boundary is outside-plot', () => {
    const d = fixtureDesign([])
    expect(conflicts(d, deriveEdges(d), benchAt(4.5, 0))).toEqual(['outside-plot'])
  })

  it('bench over the flight is a flight conflict', () => {
    const d = fixtureDesign([patio([FLIGHT])])
    const e = deriveEdges(d)
    expect(conflicts(d, e, benchAt(0, -1.1))).toContain('flight')
  })

  it('bench over a wall is a wall conflict', () => {
    const d = fixtureDesign([patio()])
    expect(conflicts(d, deriveEdges(d), benchAt(3, -1.1))).toEqual(['wall'])
  })

  it('bench over a plant centre conflicts, and a plant in a bench conflicts', () => {
    const b = benchAt(0, 2, 'i1')
    const p = plantAt(0.2, 2, 'p1')
    const d = withObjects([], [b, p])
    const e = deriveEdges(d)
    expect(conflicts(d, e, b, 'i1')).toEqual(['plant'])
    expect(conflicts(d, e, p, 'p1')).toEqual(['item'])
    // the same for a candidate that is not yet in the design
    expect(conflicts(withObjects([], [p]), e, b)).toEqual(['plant'])
    expect(conflicts(withObjects([], [b]), e, p)).toEqual(['item'])
  })

  it('two benches overlapping conflict', () => {
    const d = withObjects([], [benchAt(0, 2, 'i1')])
    expect(conflicts(d, deriveEdges(d), benchAt(0.5, 2, 'i2'))).toEqual(['item'])
  })

  it('ignoreId lets an object move onto its own old spot', () => {
    const b = benchAt(0, 2, 'i1')
    const d = withObjects([], [b])
    const e = deriveEdges(d)
    const moved = { ...b, id: 'i2' }
    expect(conflicts(d, e, moved)).toEqual(['item'])
    expect(conflicts(d, e, moved, 'i1')).toEqual([])
  })
})

describe('overlappedItemType', () => {
  it('names the type of the item a spot overlaps, ignoring the moved object', () => {
    const b = benchAt(0, 2, 'i1')
    const d = withObjects([], [b])
    expect(overlappedItemType(d, plantAt(0.2, 2, 'p1'))).toBe('bench')
    expect(overlappedItemType(d, benchAt(0.5, 2, 'i2'))).toBe('bench')
    expect(overlappedItemType(d, { ...b, id: 'i2' }, 'i1')).toBeUndefined()
    expect(overlappedItemType(d, plantAt(3, 2, 'p1'))).toBeUndefined()
  })
})

describe('noWorse', () => {
  it('accepts a subset and refuses a new conflict', () => {
    expect(noWorse(['wall'], ['wall'])).toBe(true)
    expect(noWorse(['wall'], [])).toBe(true)
    expect(noWorse(['wall'], ['wall', 'item'])).toBe(false)
  })
})

describe('objectsInTheWay / objectsOutside', () => {
  it('lists ids that sit on a wall or flight only', () => {
    const d = withObjects([patio([FLIGHT])], [plantAt(2, -1.1, 'onwall'), plantAt(2, 2, 'free'), benchAt(0, -1.1, 'onflight')])
    expect(objectsInTheWay(d, deriveEdges(d)).sort()).toEqual(['onflight', 'onwall'])
  })

  it('objectsOutside applies the outside-plot rule only', () => {
    const plant = plantAt(6, 0, 'out')
    const bench = benchAt(4.5, 0, 'edge')
    const inside = plantAt(0, 0, 'in')
    const out = objectsOutside(rectangle(10, 8), [plant, bench, inside])
    expect(out.map((o) => o.id)).toEqual(['out', 'edge'])
  })
})

describe('conflictMessage', () => {
  it('has copy for every conflict', () => {
    for (const c of ['outside-plot', 'wall', 'flight', 'plant'] as const) expect(conflictMessage(c).length).toBeGreaterThan(0)
    expect(conflictMessage('item', 'table').length).toBeGreaterThan(0)
  })

  it('an item conflict needs the item type', () => {
    // @ts-expect-error the overlapped item's type is required for an item conflict
    conflictMessage('item')
  })
})

describe('duplicateSpot', () => {
  it('offsets by max(snap, 0.5) and searches outwards when blocked', () => {
    const p = plantAt(0, 2, 'p1')
    const d = withObjects([], [p])
    const e = deriveEdges(d)
    expect(duplicateSpot(d, e, p, 0.1)).toEqual({ x: 0.5, z: 2.5 })
    expect(duplicateSpot(d, e, p, 1)).toEqual({ x: 1, z: 3 })
    // block the first candidate with a bench; a different spot is found
    const blocker = benchAt(0.5, 2.5, 'i2')
    const d2 = withObjects([], [p, blocker])
    const spot = duplicateSpot(d2, e, p, 0.1)
    expect(spot).not.toBeNull()
    expect(spot).not.toEqual({ x: 0.5, z: 2.5 })
    expect(conflicts(d2, e, { ...p, position: spot! }, 'p1')).toEqual([])
  })

  it('returns null when nothing within 5 m is free', () => {
    const d = withObjects([], [])
    const huge: Item = { ...benchAt(0, 0), width: 30 }
    expect(duplicateSpot(d, deriveEdges(d), huge, 0.5)).toBeNull()
  })

  it('a bench copy does not overlap the original', () => {
    const b = benchAt(0, 2, 'i1')
    const d = withObjects([], [b])
    const spot = duplicateSpot(d, deriveEdges(d), b, 0.1)
    expect(spot).not.toBeNull()
    expect(polygonsOverlap(itemCorners({ ...b, position: spot! }), itemCorners(b))).toBe(false)
  })

  it('takes the nearest free candidate by straight-line distance when (d, d) is blocked', () => {
    const p = plantAt(0, 2, 'p1')
    const blocker = benchAt(0.5, 2.5, 'i2') // covers (0.5, 2.5) and (0, 2.5) but not (-0.5, 2) or (0.5, 2)
    const d = withObjects([], [p, blocker])
    // nearest ring (distance d) is tried in grid order: (-1,0) first
    expect(duplicateSpot(d, deriveEdges(d), p, 0.1)).toEqual({ x: -0.5, z: 2 })
  })
})

describe('edge cases', () => {
  it('a bench flush against the boundary is valid', () => {
    const d = fixtureDesign([])
    expect(conflicts(d, deriveEdges(d), benchAt(4.25, 0))).toEqual([])
  })

  it('a plant exactly on the boundary is outside-plot', () => {
    const d = fixtureDesign([])
    expect(conflicts(d, deriveEdges(d), plantAt(5, 0))).toEqual(['outside-plot'])
  })

  it('a bench touching a wall front line along an edge is not a wall conflict (polygonsOverlap ignores touching)', () => {
    const d = fixtureDesign([patio()])
    // wall front line is z = -1; bench footprint spans z -1 .. -0.4... on the lawn side
    expect(conflicts(d, deriveEdges(d), benchAt(2, -0.7))).toEqual([])
  })
})

describe('conflictMessage copy', () => {
  it('uses the exact strings', () => {
    expect(conflictMessage('outside-plot')).toBe('That spot is outside the plot.')
    expect(conflictMessage('wall')).toBe('That spot is on a retaining wall.')
    expect(conflictMessage('flight')).toBe('That spot is on a flight of steps.')
    expect(conflictMessage('item', 'bench')).toBe('That spot overlaps a bench.')
    expect(conflictMessage('plant')).toBe('That spot is on a plant.')
  })
})

describe('objectsInTheWay at stress load', () => {
  it('checks 2,300 objects against walls and steps in well under a frame budget', () => {
    // Two terraces with steps among the stress objects, so every object is really tested.
    const terraces = [
      terrace('t1', box(-19, -14, -1, -2), 0.6, [{ id: 'f1', edgeIndex: 2, offset: 4, width: 1.2 }]),
      terrace('t2', box(1, 2, 19, 14), -0.6, [{ id: 'f2', edgeIndex: 0, offset: 6, width: 1.2 }])
    ]
    const d = { ...stressDesign(), terraces }
    const edges = deriveEdges(d)
    objectsInTheWay(d, edges) // warm up the JIT
    const t0 = performance.now()
    const ids = objectsInTheWay(d, edges)
    const ms = performance.now() - t0
    console.log(`objectsInTheWay(stressDesign()): ${ms.toFixed(1)} ms`)
    expect(ids.length).toBeGreaterThan(0)
    expect(ms).toBeLessThan(50)
  })

  it('matches the per-object conflicts on a terraced design', () => {
    const objects: GardenObject[] = []
    for (let x = -4.5; x <= 4.5; x += 0.5) {
      for (let z = -3.5; z <= 3.5; z += 0.5) objects.push(plantAt(x, z, `p${objects.length}`))
    }
    objects.push(benchAt(2, -1.1, 'i1'), benchAt(-3, 2, 'i2', 45))
    const d = withObjects([patio([FLIGHT])], objects)
    const edges = deriveEdges(d)
    const expected = d.objects
      .filter((o) => {
        const c = conflicts(d, edges, o, o.id)
        return c.includes('wall') || c.includes('flight')
      })
      .map((o) => o.id)
    expect(expected.length).toBeGreaterThan(0)
    expect(objectsInTheWay(d, edges)).toEqual(expected)
  })
})

describe('every item type', () => {
  const check = (placed: GardenObject[], o: GardenObject) => {
    const d = withObjects([], placed)
    return conflicts(d, deriveEdges(d), o)
  }
  /** A 3 x 3 m pergola centred at (x, 1): at x = 0 its outline is x -1.5..1.5, z -0.5..2.5, posts in the corners. */
  const pergola = (id = 'g1', x = 0) => itemAt('pergola', x, 1, id)

  it('chair under a table is allowed', () => {
    const table = itemAt('table', 0, 2, 't1')
    const chair = itemAt('chair', 0, 2.3, 'c1')
    expect(check([table], chair)).toEqual([])
    expect(check([chair], table)).toEqual([])
    expect(itemsClash(chair, table)).toBe(false)
    expect(itemsClash(table, chair)).toBe(false)
  })

  it('parasol pole inside a table is allowed', () => {
    const table = itemAt('table', 0, 2, 't1')
    const parasol = itemAt('parasol', 0, 2, 'u1')
    expect(check([table], parasol)).toEqual([])
    expect(check([parasol], table)).toEqual([])
    expect(itemsClash(parasol, table)).toBe(false)
  })

  it('two tables overlapping clash', () => {
    expect(check([itemAt('table', 0, 2, 't1')], itemAt('table', 0.5, 2, 't2'))).toEqual(['item'])
    expect(itemsClash(itemAt('table', 0, 2, 't1'), itemAt('table', 0.5, 2, 't2'))).toBe(true)
  })

  it('a chair still clashes with a bench, and two parasol poles clash', () => {
    expect(check([benchAt(0, 2)], itemAt('chair', 0, 2, 'c1'))).toEqual(['item'])
    expect(check([itemAt('parasol', 0, 2, 'u1')], itemAt('parasol', 0.1, 2, 'u2'))).toEqual(['item'])
    // canopies may overlap when the poles stand apart
    expect(check([itemAt('parasol', 0, 2, 'u1')], itemAt('parasol', 1, 2, 'u2'))).toEqual([])
  })

  it('bench under a pergola between its posts is allowed', () => {
    const bench = benchAt(0, 1, 'b1')
    expect(check([pergola()], bench)).toEqual([])
    expect(check([bench], pergola())).toEqual([])
    expect(itemsClash(bench, pergola())).toBe(false)
  })

  it('bench on a pergola post clashes', () => {
    // the post in the (+x, +z) corner is centred at (1.44, 2.44)
    const bench = benchAt(1.44, 2.44, 'b1')
    expect(check([pergola()], bench)).toEqual(['item'])
    expect(check([bench], pergola())).toEqual(['item'])
  })

  it("shed overlapping a pergola's outline clashes", () => {
    // shed x 1.3..3.7, z 0.1..1.9: inside the outline's edge, clear of every post
    const shed = itemAt('shed', 2.5, 1, 's1')
    expect(check([pergola()], shed)).toEqual(['item'])
    expect(check([shed], pergola())).toEqual(['item'])
    expect(itemsClash(shed, pergola())).toBe(true)
    // a shed beside the outline is fine
    expect(check([pergola()], itemAt('shed', 2.75, 1, 's1'))).toEqual([])
  })

  it('two pergolas overlapping clash', () => {
    // the posts stand apart, but the outlines overlap
    expect(check([pergola('g1')], pergola('g2', 2))).toEqual(['item'])
    expect(check([pergola('g1')], pergola('g2', 3))).toEqual([])
  })

  it('parasol canopy past the boundary is outside-plot', () => {
    // pole at x 3.85..4.15, canopy out to x 5.35, past the boundary at x 5
    expect(check([], itemAt('parasol', 4, 0, 'u1'))).toEqual(['outside-plot'])
    expect(check([], itemAt('parasol', 3.6, 0, 'u1'))).toEqual([])
  })

  it('plant under a pergola is allowed; plant on a shed is refused', () => {
    expect(check([pergola()], plantAt(0, 1))).toEqual([])
    expect(check([plantAt(0, 1)], pergola())).toEqual([])
    const shed = itemAt('shed', 3, 1, 's1')
    expect(check([shed], plantAt(3, 1))).toEqual(['item'])
    expect(check([plantAt(3, 1)], shed)).toEqual(['plant'])
    // a plant under a parasol canopy, away from its pole, is allowed
    expect(check([itemAt('parasol', 0, 2, 'u1')], plantAt(0.8, 2))).toEqual([])
  })

  it('wall between pergola posts is not in the way', () => {
    // pergola z -2.6..0.4; the patio wall at z -1.2..-1 passes between its posts
    const d = withObjects([patio()], [itemAt('pergola', 0, -1.1, 'g1')])
    const e = deriveEdges(d)
    expect(objectsInTheWay(d, e)).toEqual([])
    expect(conflicts(d, e, d.objects[0], 'g1')).toEqual([])
  })

  it('wall under a pergola post is in the way', () => {
    // the near posts stand at z -1.16..-1.04, on the wall
    const d = withObjects([patio()], [itemAt('pergola', 0, 0.34, 'g1')])
    const e = deriveEdges(d)
    expect(objectsInTheWay(d, e)).toEqual(['g1'])
    expect(conflicts(d, e, d.objects[0], 'g1')).toEqual(['wall'])
  })

  it("conflictMessage('item', 'shed') names the shed", () => {
    expect(conflictMessage('item', 'shed')).toBe('That spot overlaps a shed.')
  })

  it('overlappedItemType names the shed', () => {
    // shed x 1.3..3.7, over the pergola outline's edge
    const d = withObjects([], [itemAt('shed', 2.5, 1, 's1')])
    expect(overlappedItemType(d, plantAt(3, 1))).toBe('shed')
    expect(overlappedItemType(d, pergola())).toBe('shed')
    expect(overlappedItemType(d, benchAt(0, 3))).toBeUndefined()
    // a chair under a table names nothing, as it is allowed there
    expect(overlappedItemType(withObjects([], [itemAt('table', 0, 2, 't1')]), itemAt('chair', 0, 2, 'c1'))).toBeUndefined()
  })
})
