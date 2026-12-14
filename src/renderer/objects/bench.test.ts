import { describe, expect, it } from 'vitest'
import { benchAlong, benchCorners, benchLegPoints, newBench } from './bench'

describe('bench', () => {
  it('benchAlong at 90° points along −z', () => {
    const a = benchAlong({ ...newBench('b1', 1, { x: 0, z: 0 }), rotation: 90 })
    expect(a.x).toBeCloseTo(0)
    expect(a.z).toBeCloseTo(-1)
  })
  it('benchCorners spans length × 0.6 around the centre', () => {
    const c = benchCorners({ ...newBench('b1', 1, { x: 2, z: 3 }), length: 2 })
    expect(c.map((p) => p.x).sort()).toEqual([1, 1, 3, 3])
    expect(Math.min(...c.map((p) => p.z))).toBeCloseTo(2.7)
  })
  it('benchLegPoints are inset 0.1 along and 0.05 across', () => {
    const legs = benchLegPoints(newBench('b1', 1, { x: 0, z: 0 }))
    expect(Math.max(...legs.map((p) => p.x))).toBeCloseTo(0.65)
    expect(Math.max(...legs.map((p) => p.z))).toBeCloseTo(0.25)
  })
})
