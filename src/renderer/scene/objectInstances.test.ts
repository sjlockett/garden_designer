import { describe, expect, it } from 'vitest'
import { growCapacity, instancesToRewrite, lightnessVariation, plantInstanceTransform } from './objectInstances'

const plant = { id: 'p1', name: 'Plant 1', kind: 'plant' as const, form: 'shrub' as const, position: { x: 2, z: -3 }, height: 2, spread: 1.2 }

describe('plantInstanceTransform', () => {
  it('scales the crown to spread x 0.75 height x spread, centred at 0.625 height', () => {
    const { crown, stem } = plantInstanceTransform(plant, 1)
    expect(crown.scale).toEqual({ x: 1.2, y: 1.5, z: 1.2 })
    expect(crown.position).toEqual({ x: 2, y: 1 + 1.25, z: -3 })
    expect(stem.position.y).toBeCloseTo(1.5)
    expect(stem.scale.y).toBeCloseTo(1)
  })
  it('keeps the stem inside the crown footprint for tiny and huge plants', () => {
    expect(plantInstanceTransform({ ...plant, spread: 0.05 }, 0).stem.scale.x).toBeCloseTo(0.04)
    expect(plantInstanceTransform({ ...plant, spread: 20 }, 0).stem.scale.x).toBeCloseTo(0.6)
  })
})

describe('lightnessVariation', () => {
  it('is deterministic and within +-8%', () => {
    expect(lightnessVariation('p7')).toBe(lightnessVariation('p7'))
    for (let i = 0; i < 200; i++) expect(Math.abs(lightnessVariation(`p${i}`))).toBeLessThanOrEqual(0.08)
  })
  it('varies between ids', () => {
    const set = new Set(Array.from({ length: 20 }, (_, i) => lightnessVariation(`p${i}`)))
    expect(set.size).toBeGreaterThan(10)
  })
})

describe('growCapacity', () => {
  it('doubles until it fits', () => {
    expect(growCapacity(0, 10)).toBe(64)
    expect(growCapacity(64, 65)).toBe(128)
    expect(growCapacity(64, 2000)).toBe(2048)
    expect(growCapacity(256, 10)).toBe(256)
  })
})

describe('instancesToRewrite', () => {
  const indexOf = new Map([['p1', 0], ['p2', 1], ['p3', 2]])

  it('rewrites everything when anything but the drag override changed', () => {
    expect(instancesToRewrite(false, indexOf, null, 'p2')).toBe('all')
    expect(instancesToRewrite(false, indexOf, 'p2', 'p2')).toBe('all')
  })

  it('rewrites only the dragged object while only the override changes', () => {
    expect(instancesToRewrite(true, indexOf, null, 'p2')).toEqual([1])
    expect(instancesToRewrite(true, indexOf, 'p2', 'p2')).toEqual([1])
  })

  it('also restores the previously overridden object', () => {
    expect(instancesToRewrite(true, indexOf, 'p2', null)).toEqual([1])
    expect(instancesToRewrite(true, indexOf, 'p1', 'p3')).toEqual([0, 2])
  })

  it('skips ids that are not instances (e.g. an item override)', () => {
    expect(instancesToRewrite(true, indexOf, 'i1', 'i2')).toEqual([])
    expect(instancesToRewrite(true, indexOf, null, null)).toEqual([])
  })
})
