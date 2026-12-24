import { describe, expect, it } from 'vitest'
import { rectangle } from '../plot/geometry'
import { existingHeightAt, heightAt, terraceAt } from './height'
import type { Design, Terrace } from './types'

function terrace(id: string, x0: number, x1: number, height: number): Terrace {
  return {
    id,
    name: id,
    outline: [
      { x: x0, z: -4 },
      { x: x1, z: -4 },
      { x: x1, z: 0 },
      { x: x0, z: 0 }
    ],
    height,
    surface: 'paving',
    flights: []
  }
}

function design(overrides: Partial<Design> = {}): Design {
  return {
    boundary: rectangle(10, 8),
    groundType: 'lawn',
    existing: { atHouse: -0.15, fall: 0.6 },
    terraces: [],
    house: { edgeIndex: 0, offset: 0, width: 10, depth: 8, height: 5.5, openings: [] },
    areas: [],
    ponds: [],
    lines: [],
    objects: [],
    ...overrides
  }
}

describe('existingHeightAt', () => {
  it('falls linearly away from the house edge', () => {
    const d = design()
    expect(existingHeightAt(d, { x: 0, z: -4 })).toBeCloseTo(-0.15)
    expect(existingHeightAt(d, { x: 0, z: 0 })).toBeCloseTo(-0.45)
    expect(existingHeightAt(d, { x: 0, z: 4 })).toBeCloseTo(-0.75)
  })

  it('rises for a negative fall', () => {
    const d = design({ existing: { atHouse: -0.15, fall: -0.3 } })
    expect(existingHeightAt(d, { x: 0, z: 4 })).toBeCloseTo(0.15)
  })

  it('measures from the chosen house edge', () => {
    const d = design({ house: { edgeIndex: 1, offset: 0, width: 8, depth: 8, height: 5.5, openings: [] } })
    expect(existingHeightAt(d, { x: 5, z: 0 })).toBeCloseTo(-0.15)
    expect(existingHeightAt(d, { x: -5, z: 0 })).toBeCloseTo(-0.75)
  })

  it('extends as a plane outside the plot', () => {
    expect(existingHeightAt(design(), { x: 0, z: 8 })).toBeCloseTo(-1.05)
  })
})

describe('heightAt', () => {
  const d = design({ terraces: [terrace('a', -5, 0, -0.15)] })

  it('uses the terrace height inside a terrace', () => {
    expect(heightAt(d, { x: -2, z: -2 })).toBe(-0.15)
    expect(terraceAt(d, { x: -2, z: -2 })?.id).toBe('a')
  })

  it('uses the existing height outside terraces', () => {
    expect(heightAt(d, { x: 2, z: 0 })).toBeCloseTo(-0.45)
    expect(terraceAt(d, { x: 2, z: 0 })).toBeNull()
  })

  it('ignores the excluded terrace', () => {
    expect(heightAt(d, { x: -2, z: -2 }, 'a')).toBeCloseTo(-0.15 - 0.6 * (2 / 8))
  })

  it('takes the highest terrace on a shared edge', () => {
    const shared = design({ terraces: [terrace('hi', -5, 0, -0.15), terrace('lo', 0, 5, -0.6)] })
    expect(heightAt(shared, { x: 0, z: -2 })).toBe(-0.15)
    expect(terraceAt(shared, { x: 0, z: -2 })?.id).toBe('hi')
  })
})
