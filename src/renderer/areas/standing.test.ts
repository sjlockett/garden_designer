import { describe, expect, it } from 'vitest'
import { itemLayout, plantBaseHeight } from '../objects/ground'
import { newItem } from '../objects/items'
import { conflictMessage, conflicts } from '../objects/placement'
import { newPlant } from '../objects/plant'
import type { GardenObject } from '../objects/types'
import type { Point } from '../plot/geometry'
import { deriveEdges } from '../terrain/edges'
import { existingHeightAt } from '../terrain/height'
import type { Design } from '../terrain/types'
import { box, fixtureDesign } from '../walk/fixtures'
import { walkGroundAt } from '../walk/ground'
import { moveWalker } from '../walk/move'
import { obstacleGrid, walkObstacles } from '../walk/obstacles'
import { walkStart } from '../walk/start'
import { newArea } from './areas'
import type { AreaType } from './types'

const withArea = (type: AreaType, outline: Point[], extra: Partial<Design> = {}): Design => ({
  ...fixtureDesign([]),
  areas: [newArea(type, 'a1', 1, outline)],
  ...extra
})
const B = box(0, 0, 2, 2)
const MID = { x: 1, z: 1 }
/** The fixture's slope at the high edge (z = 0) of B. */
const HIGH = existingHeightAt(fixtureDesign([]), { x: 0, z: 0 })
const groundIn = (d: Design, p: Point = MID) => walkGroundAt(d, deriveEdges(d), p)

describe('finished ground', () => {
  it('is soil in a raised bed, boards on a deck and plain ground on flat areas', () => {
    expect(groundIn(withArea('raised-bed', B))).toBeCloseTo(HIGH + 0.35, 9)
    expect(groundIn(withArea('decking', B))).toBeCloseTo(HIGH + 0.1, 9)
    for (const t of ['path', 'gravel', 'border'] as const) expect(groundIn(withArea(t, B))).toBeCloseTo(existingHeightAt(fixtureDesign([]), MID), 9)
    expect(groundIn(withArea('raised-bed', B), { x: 3, z: 1 })).toBeCloseTo(existingHeightAt(fixtureDesign([]), { x: 3, z: 1 }), 9)
  })

  it('plants and furniture stand on it, and drop when the area goes', () => {
    const plant = newPlant('p1', 1, MID, 'shrub')
    const bed = withArea('raised-bed', B)
    expect(plantBaseHeight(bed, deriveEdges(bed), plant)).toBeCloseTo(HIGH + 0.35, 9)
    const none = { ...bed, areas: [] }
    expect(plantBaseHeight(none, deriveEdges(none), plant)).toBeCloseTo(existingHeightAt(none, MID), 9)
    const deck = withArea('decking', B)
    expect(itemLayout(deck, deriveEdges(deck), newItem('chair', 'i1', 1, MID)).baseY).toBeCloseTo(HIGH + 0.1, 9)
  })
})

describe('placing on areas', () => {
  const found = (type: AreaType, o: GardenObject) => {
    const d = withArea(type, B)
    return conflicts(d, deriveEdges(d), o)
  }
  it('refuses furniture in a raised bed only', () => {
    const bench = newItem('bench', 'i1', 1, MID)
    expect(found('raised-bed', bench)).toEqual(['bed'])
    for (const t of ['border', 'path', 'gravel', 'decking'] as const) expect(found(t, bench)).toEqual([])
    expect(found('raised-bed', newPlant('p1', 1, MID, 'shrub'))).toEqual([])
    expect(conflictMessage('bed')).toBe('That spot is in a raised bed.')
  })
})

describe('walking', () => {
  const walk = (d: Design, from: Point, by: Point) => moveWalker(from, by, obstacleGrid(walkObstacles(d, deriveEdges(d))))
  /** Falls 4 m over the 8 m plot: 0.5 m per metre. */
  const steep = { existing: { atHouse: 0, fall: 4 } }

  it('a raised bed blocks and flat areas do not', () => {
    expect(walk(withArea('raised-bed', B), { x: 1, z: -1 }, { x: 0, z: 2 }).z).toBeCloseTo(-0.25, 3)
    for (const t of ['border', 'path', 'gravel'] as const) expect(walk(withArea(t, B), { x: 1, z: -1 }, { x: 0, z: 2 }).z).toBeCloseTo(1, 6)
  })

  it('a deck on gentle ground can be crossed', () => {
    const d = withArea('decking', B, { existing: { atHouse: 0, fall: 0.2 } })
    expect(walk(d, { x: 1, z: -1 }, { x: 0, z: 4 }).z).toBeCloseTo(3, 6)
  })

  it('a deck on a steep slope is entered at its high edge and blocks at its low edge', () => {
    const d = withArea('decking', B, steep)
    const on = walk(d, { x: 1, z: -1 }, { x: 0, z: 2 })
    expect(on.z).toBeCloseTo(1, 6)
    expect(walk(d, on, { x: 0, z: 3 }).z).toBeCloseTo(1.75, 3)
    expect(walk(d, { x: 1, z: 3 }, { x: 0, z: -2 }).z).toBeCloseTo(2.25, 3)
  })

  it('a deck edge does not block where another deck carries on at the same height', () => {
    const d = { ...withArea('decking', B, { existing: { atHouse: 0, fall: 0 } }) }
    d.areas = [...d.areas, newArea('decking', 'a2', 2, box(2, 0, 4, 2))]
    expect(walk(d, { x: 1, z: 1 }, { x: 2, z: 0 }).x).toBeCloseTo(3, 6)
  })

  it('starts outside a raised bed at the back door', () => {
    const d = withArea('raised-bed', box(-1.5, -4, 1.5, -2))
    const { position } = walkStart(d, obstacleGrid(walkObstacles(d, deriveEdges(d))))
    expect(position.z > -2 || Math.abs(position.x) > 1.5).toBe(true)
  })
})
