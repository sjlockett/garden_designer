import { describe, expect, it } from 'vitest'
import { growCapacity, lightnessVariation, plantInstanceTransform } from './objectInstances'

const plant = { id: 'p1', name: 'Plant 1', kind: 'plant' as const, position: { x: 2, z: -3 }, height: 2, spread: 1.2 }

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

import { benchPartTransforms } from './objectInstances'

describe('benchPartTransforms', () => {
  const bench = { id: 'b1', name: 'Bench 1', kind: 'bench' as const, position: { x: 5, z: 5 }, rotation: 0, length: 2 }
  const legsAt = (g: number[]) => g.map((groundY, i) => ({ p: { x: 5 + i, z: 5 }, groundY }))
  it('puts the seat top at seatY', () => {
    const t = benchPartTransforms(bench, 1, legsAt([0.5, 0.5, 0.5, 0.5]))
    for (const s of t.slats) expect(s.position.y + s.scale.y / 2).toBeCloseTo(1)
  })
  it('makes legs over lower ground longer and reaching it', () => {
    const t = benchPartTransforms(bench, 1, legsAt([0.5, 0.2, 0.5, 0.5]))
    expect(t.legs[1].scale.y).toBeGreaterThan(t.legs[0].scale.y)
    expect(t.legs[1].position.y - t.legs[1].scale.y / 2).toBeCloseTo(0.2)
  })
  it('at 90 degrees runs the length along -z and spreads slats along x', () => {
    const t = benchPartTransforms({ ...bench, rotation: 90 }, 1, legsAt([0, 0, 0, 0]))
    const s = t.slats[0]
    expect(s.rotationY).toBeCloseTo(Math.PI / 2)
    // box local +x (length axis) maps to world (cos, -sin) = (0, -1)
    expect(Math.cos(s.rotationY)).toBeCloseTo(0)
    expect(-Math.sin(s.rotationY)).toBeCloseTo(-1)
    expect(s.position.z).toBeCloseTo(5)
    expect(Math.abs(s.position.x - 5)).toBeGreaterThan(0.1)
  })
})
