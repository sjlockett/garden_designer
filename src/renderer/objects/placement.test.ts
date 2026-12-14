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
  noWorse,
  objectsInTheWay,
  objectsOutside,
  overlappedItemType
} from './placement'
import type { GardenObject, Item, Plant } from './types'
import { stressDesign } from './stress'

const plantAt = (x: number, z: number, id = 'p1'): Plant => newPlant(id, 1, { x, z })
const benchAt = (x: number, z: number, id = 'i1', rotation = 0): Item => ({ ...newItem('bench', id, 1, { x, z }), rotation })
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
    for (const c of ['outside-plot', 'wall', 'flight', 'item', 'plant'] as const) expect(conflictMessage(c).length).toBeGreaterThan(0)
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
