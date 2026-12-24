import { describe, expect, it } from 'vitest'
import { deriveEdges } from '../terrain/edges'
import { existingHeightAt } from '../terrain/height'
import { box, FLIGHT, fixtureDesign, patio, terrace } from '../walk/fixtures'
import { newArea } from './areas'
import { areaBase, areaTop, platformsFor } from './heights'
import type { AreaType } from './types'

const baseOf = (design = fixtureDesign([]), outline = box(0, 0, 2, 2)) => areaBase(design, deriveEdges(design), outline)
const area = (type: AreaType, outline = box(0, 0, 2, 2)) => newArea(type, 'a1', 1, outline)

describe('area heights', () => {
  it('an area on the slope is based on its highest corner and follows the ground', () => {
    const design = fixtureDesign([])
    const base = baseOf(design)
    expect(base.flagged).toBe(false)
    expect(base.highest).toBeCloseTo(existingHeightAt(design, { x: 0, z: 0 }), 9)
    expect(base.groundAt({ x: 1, z: 2 })).toBeCloseTo(existingHeightAt(design, { x: 1, z: 2 }), 9)
    expect(base.groundAt({ x: 1, z: 2 })).toBeLessThan(base.highest)
  })

  it('soil is 5 cm below the rim, a deck is 10 cm up, and flat areas have no top', () => {
    const base = baseOf()
    expect(areaTop(base, area('raised-bed'))).toBeCloseTo(base.highest + 0.35, 9)
    expect(areaTop(base, area('decking'))).toBeCloseTo(base.highest + 0.1, 9)
    for (const t of ['border', 'path', 'gravel'] as const) expect(areaTop(base, area(t))).toBeNull()
  })

  it('an area against a shared edge keeps its own terrace height, not the higher neighbour', () => {
    const low = terrace('low', box(-4, 0, 0, 3), -0.5)
    const high = terrace('high', box(0, 0, 4, 3), 0.5)
    const base = baseOf(fixtureDesign([low, high]), box(-2, 0, 0, 2))
    expect(base).toMatchObject({ flagged: false, highest: -0.5 })
    expect(base.groundAt({ x: 0, z: 1 })).toBe(-0.5)
  })

  it('an area crossing a terrace edge is flagged and drawn level at the highest ground under it', () => {
    const base = baseOf(fixtureDesign([patio()]), box(-1, -2, 1, 1))
    expect(base.flagged).toBe(true)
    expect(base.highest).toBeCloseTo(-0.15, 9)
    expect(base.groundAt({ x: 0, z: 1 })).toBeCloseTo(-0.15, 9)
  })

  it('an area round a whole terrace counts the terrace height', () => {
    const base = baseOf(fixtureDesign([terrace('t', box(-1, 0, 1, 1), 2)]), box(-3, -1, 3, 3))
    expect(base).toMatchObject({ flagged: true, highest: 2 })
  })

  it('an area on steps is flagged above their treads', () => {
    const design = fixtureDesign([patio([FLIGHT])])
    const edges = deriveEdges(design)
    const top = Math.max(...edges.flights[0].treads.map((t) => t.height))
    const base = areaBase(design, edges, box(-1, -1, 1, 1))
    expect(base.flagged).toBe(true)
    expect(base.highest).toBeGreaterThanOrEqual(top)
  })

  it('platforms list only beds and decks, and are reused for the same areas', () => {
    const design = { ...fixtureDesign([]), areas: [area('path'), area('raised-bed'), area('decking'), area('border')] }
    const edges = deriveEdges(design)
    const first = platformsFor(design, edges)
    expect(first).toHaveLength(2)
    expect(platformsFor({ ...design }, edges)).toBe(first)
    expect(platformsFor({ ...design, areas: [] }, edges)).toHaveLength(0)
    expect(platformsFor({ ...design, existing: { atHouse: 1, fall: 0 } }, edges)[0].top).toBeCloseTo(1.35, 9)
  })
})
