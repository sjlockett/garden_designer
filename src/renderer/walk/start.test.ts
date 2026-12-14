import { describe, expect, it } from 'vitest'
import { pointInPolygon, type Point } from '../plot/geometry'
import { deriveEdges } from '../terrain/edges'
import type { Design } from '../terrain/types'
import { box, FLIGHT, fixtureDesign, patio, terrace } from './fixtures'
import { itemCorners, newItem } from '../objects/items'
import { obstacleGrid, overlaps, walkObstacles } from './obstacles'
import { walkStart } from './start'

const startOf = (d: Design) => {
  const obstacles = obstacleGrid(walkObstacles(d, deriveEdges(d)))
  return { start: walkStart(d, obstacles), obstacles }
}

/** A raised strip 0.6 m deep along the house: its wall runs 0.4 m from the door, at z −3.6 … −3.4. */
const raisedStrip = () => terrace('strip', box(-5, -4, 5, -3.4), 0.3)

const L_SHAPE: Point[] = [
  { x: -5, z: -4 },
  { x: 5, z: -4 },
  { x: 5, z: 0 },
  { x: 0, z: 0 },
  { x: 0, z: 4 },
  { x: -5, z: 4 }
]

describe('walkStart', () => {
  it('starts 0.5 m outside the door facing the garden', () => {
    const { start } = startOf(fixtureDesign([]))
    expect(start.position.x).toBeCloseTo(0, 6)
    expect(start.position.z).toBeCloseTo(-3.5, 6)
    expect(start.facing.x).toBeCloseTo(0, 9)
    expect(start.facing.z).toBeCloseTo(1, 9)
  })

  it('steps further out when a wall is near the door', () => {
    const { start } = startOf(fixtureDesign([raisedStrip()]))
    expect(start.position.x).toBeCloseTo(0, 6)
    expect(start.position.z).toBeCloseTo(-3.1, 6)
  })

  it('starts on a patio outside the door', () => {
    expect(startOf(fixtureDesign([patio()])).start.position.z).toBeCloseTo(-3.5, 6)
  })

  it('never starts in a wall or outside the plot', () => {
    const designs = [
      fixtureDesign([]),
      fixtureDesign([patio()]),
      fixtureDesign([patio([FLIGHT])]),
      fixtureDesign([raisedStrip()]),
      fixtureDesign([], L_SHAPE)
    ]
    for (const d of designs) {
      const { start, obstacles } = startOf(d)
      expect(overlaps(start.position, obstacles)).toBe(false)
      expect(pointInPolygon(start.position, d.boundary)).toBe('inside')
    }
  })

  it('falls back to the nearest free spot when the line out of the door is walled off', () => {
    // A raised 0.4 m wide strip straight out from the door: its walls fill the whole line out to 3.1 m.
    const blocking = terrace('block', box(-0.2, -3.8, 0.2, -0.9), 1)
    const d = fixtureDesign([blocking])
    const { start, obstacles } = startOf(d)
    expect(overlaps(start.position, obstacles)).toBe(false)
    expect(pointInPolygon(start.position, d.boundary)).toBe('inside')
    expect(Math.hypot(start.position.x, start.position.z + 4)).toBeLessThan(1.5)
  })

  it('avoids a bench placed at the default start spot', () => {
    const d = {
      ...fixtureDesign([]),
      objects: [newItem('bench', 'i1', 1, { x: 0, z: -3.5 })]
    }
    const { start, obstacles } = startOf(d)
    expect(overlaps(start.position, obstacles)).toBe(false)
    expect(start.position.z).toBeGreaterThan(-3.5)
  })

  it('start point inside a shed is blocked', () => {
    // A 4 x 4.8 m shed covering the whole line out of the door (z -3.9 .. 0.9): its inside touches no segment.
    const shed = { ...newItem('shed', 's1', 1, { x: 0, z: -1.5 }), width: 4, depth: 4.8 }
    const d = { ...fixtureDesign([]), objects: [shed] }
    const { start, obstacles } = startOf(d)
    expect(pointInPolygon(start.position, itemCorners(shed))).toBe('outside')
    expect(overlaps(start.position, obstacles)).toBe(false)
  })
})
